import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { runProfile } from "../services/profiling.service";
import { ProfileRequest, ProfileResponse } from "../types/lead.types";

const requestSchema = z.object({ domain: z.string().min(1), clientCriteria: z.string().max(10_000).optional() }).strict();

export function normalizeDomain(input: string): string {
  const trimmed = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
  const host = trimmed.split("/")[0] ?? "";
  if (!host || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) throw new Error("domain must be a valid public domain, e.g. example.com");
  return host;
}

export async function profileLead(request: Request<unknown, ProfileResponse, ProfileRequest>, response: Response<ProfileResponse>, next: NextFunction): Promise<void> {
  try {
    const body = requestSchema.parse(request.body);
    const domain = normalizeDomain(body.domain);
    const profile = await runProfile(domain, body.clientCriteria);
    response.status(201).json(profile);
  } catch (error: unknown) { next(error); }
}
