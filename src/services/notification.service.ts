import axios from "axios";
import { env } from "../config/env";
import { LeadSynthesis } from "../types/lead.types";

interface SlackText { type: "plain_text" | "mrkdwn"; text: string; }
interface SlackBlock { type: "header" | "section" | "divider"; text?: SlackText; fields?: SlackText[]; }
interface SlackPayload { blocks: SlackBlock[]; }

const bullets = (items: string[]): string => items.map((item) => `• ${item}`).join("\n");

export function createSlackPayload(domain: string, synthesis: LeadSynthesis): SlackPayload {
  return {
    blocks: [
      { type: "header", text: { type: "plain_text", text: `Lead intelligence: ${domain}` } },
      { type: "section", fields: [
        { type: "mrkdwn", text: `*Supplier fit score*\n${synthesis.icp_match_score}/10` },
        { type: "mrkdwn", text: `*Supplier fit rationale*\n${synthesis.icp_score_rationale}` }
      ] },
      { type: "section", text: { type: "mrkdwn", text: `*Company overview*\n${synthesis.company_overview}` } },
      { type: "section", text: { type: "mrkdwn", text: `*Procurement & product signals*\n${bullets(synthesis.detected_pain_points)}` } },
      { type: "section", text: { type: "mrkdwn", text: `*Expansion & buying signals*\n${bullets(synthesis.recent_signals)}` } },
      { type: "divider" },
      { type: "section", text: { type: "mrkdwn", text: `*Suggested supplier hook*\n${synthesis.personalized_sales_hook}` } }
    ]
  };
}

export async function notifySlack(domain: string, synthesis: LeadSynthesis): Promise<void> {
  try { await axios.post(env.SLACK_WEBHOOK_URL, createSlackPayload(domain, synthesis), { timeout: 15_000 }); }
  catch (error: unknown) { throw new Error(`Slack notification failed: ${axios.isAxiosError(error) ? error.message : "unknown error"}`); }
}
