import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { env } from "../config/env";
import { synthesisSystemPrompt } from "../prompts/synthesis.prompt";
import { marketSynthesisSystemPrompt } from "../prompts/market-synthesis.prompt";
import { Firmographics, LeadSynthesis, MarketSynthesis, SearchIntel } from "../types/lead.types";

const synthesisSchema = z.object({
  company_overview: z.string().min(1),
  icp_match_score: z.number().int().min(1).max(10),
  icp_score_rationale: z.string().min(1),
  detected_pain_points: z.array(z.string().min(1)).min(2).max(3),
  recent_signals: z.array(z.string().min(1)),
  personalized_sales_hook: z.string().min(1)
});

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    company_overview: { type: Type.STRING },
    icp_match_score: { type: Type.INTEGER, minimum: 1, maximum: 10 },
    icp_score_rationale: { type: Type.STRING },
    detected_pain_points: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: 2, maxItems: 3 },
    recent_signals: { type: Type.ARRAY, items: { type: Type.STRING } },
    personalized_sales_hook: { type: Type.STRING }
  },
  required: ["company_overview", "icp_match_score", "icp_score_rationale", "detected_pain_points", "recent_signals", "personalized_sales_hook"]
} as const;

const marketSynthesisSchema = z.object({
  market_overview: z.string().min(1),
  opportunity_score: z.number().int().min(1).max(10),
  opportunity_rationale: z.string().min(1),
  market_drivers: z.array(z.string().min(1)).min(2).max(4),
  buyer_pain_points: z.array(z.string().min(1)).min(2).max(4),
  recent_signals: z.array(z.string().min(1)).min(2).max(5),
  recommended_outreach_angle: z.string().min(1)
});

const marketResponseSchema = {
  type: Type.OBJECT,
  properties: {
    market_overview: { type: Type.STRING }, opportunity_score: { type: Type.INTEGER, minimum: 1, maximum: 10 },
    opportunity_rationale: { type: Type.STRING }, market_drivers: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: 2, maxItems: 4 },
    buyer_pain_points: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: 2, maxItems: 4 },
    recent_signals: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: 2, maxItems: 5 }, recommended_outreach_angle: { type: Type.STRING }
  },
  required: ["market_overview", "opportunity_score", "opportunity_rationale", "market_drivers", "buyer_pain_points", "recent_signals", "recommended_outreach_angle"]
} as const;

const client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
const maxGeminiAttempts = 3;

function isTransientGeminiError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  return /\b(?:408|429|500|502|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(message);
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function retryGemini<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 1; attempt <= maxGeminiAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error: unknown) {
      if (!isTransientGeminiError(error) || attempt === maxGeminiAttempts) throw error;
      const delay = 750 * 2 ** (attempt - 1) + Math.floor(Math.random() * 250);
      await wait(delay);
    }
  }
  throw new Error("Gemini retry loop ended unexpectedly.");
}

export async function synthesizeLead(firmographics: Firmographics, intelligence: SearchIntel, clientCriteria?: string): Promise<LeadSynthesis> {
  try {
    const response = await retryGemini(() => client.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: `${synthesisSystemPrompt}\n\nInput data:\n${JSON.stringify({ firmographics, intelligence, clientCriteria: clientCriteria ?? "No client criteria supplied." })}`,
      config: { responseMimeType: "application/json", responseSchema, temperature: 0.2, maxOutputTokens: 1_400, thinkingConfig: { thinkingBudget: 0 } }
    }));
    if (!response.text) throw new Error("Gemini returned an empty response.");
    return synthesisSchema.parse(JSON.parse(response.text));
  } catch (error: unknown) {
    if (error instanceof z.ZodError) throw new Error(`Gemini response did not match the required synthesis schema: ${error.message}`);
    throw error instanceof Error ? new Error(`Lead synthesis failed: ${error.message}`) : new Error("Lead synthesis failed.");
  }
}

export async function synthesizeMarket(country: string, sector: string, hsCodes: string[], intelligence: SearchIntel, clientCriteria?: string): Promise<MarketSynthesis> {
  try {
    const response = await retryGemini(() => client.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: `${marketSynthesisSystemPrompt}\n\nInput data:\n${JSON.stringify({ country, sector, hsCodes, intelligence, clientCriteria: clientCriteria ?? "No client criteria supplied." })}`,
      config: { responseMimeType: "application/json", responseSchema: marketResponseSchema, temperature: 0.2, maxOutputTokens: 1_600, thinkingConfig: { thinkingBudget: 0 } }
    }));
    if (!response.text) throw new Error("Gemini returned an empty response.");
    return marketSynthesisSchema.parse(JSON.parse(response.text));
  } catch (error: unknown) {
    if (error instanceof z.ZodError) throw new Error(`Gemini response did not match the required market schema: ${error.message}`);
    throw error instanceof Error ? new Error(`Market synthesis failed: ${error.message}`) : new Error("Market synthesis failed.");
  }
}
