import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { normalizeDomain } from "./profile.controller";
import { findQualifiedLeads } from "../services/apollo.service";
import { LeadSearchRequest, LeadSearchResponse } from "../types/lead.types";

const senioritySchema = z.enum(["owner", "founder", "c_suite", "partner", "vp", "head", "director", "manager"]);
const requestSchema = z.object({
  domain: z.string().min(1), titles: z.array(z.string().min(2).max(100)).max(10).optional().default(["CEO", "Founder", "Co-Founder", "Chief", "VP", "Head", "Director"]),
  seniorities: z.array(senioritySchema).max(8).optional().default(["founder", "c_suite", "vp", "head", "director"]), limit: z.number().int().min(1).max(50).optional().default(25)
}).strict();

export async function searchQualifiedLeads(request: Request<unknown, LeadSearchResponse, LeadSearchRequest>, response: Response<LeadSearchResponse>, next: NextFunction): Promise<void> {
  try {
    const body = requestSchema.parse(request.body);
    const domain = normalizeDomain(body.domain);
    const leads = await findQualifiedLeads(domain, body.titles, body.seniorities, body.limit);
    response.json({ domain, leads });
  } catch (error: unknown) { next(error); }
}
