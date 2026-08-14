import { randomUUID } from "crypto";
import { getFirmographics } from "./apollo.service";
import { persistProfile } from "./database.service";
import { synthesizeLead } from "./llm.service";
import { notifySlack } from "./notification.service";
import { getMarketIntel } from "./search.service";
import { ProfileResponse } from "../types/lead.types";

export async function runProfile(domain: string, clientCriteria?: string): Promise<ProfileResponse> {
  const [firmographics, intelligence] = await Promise.all([getFirmographics(domain), getMarketIntel(domain)]);
  const synthesis = await synthesizeLead(firmographics, intelligence, clientCriteria);
  const profile: ProfileResponse = { profileId: randomUUID(), domain, firmographics, intelligence, synthesis };
  await Promise.all([persistProfile(profile), notifySlack(domain, synthesis)]);
  return profile;
}
