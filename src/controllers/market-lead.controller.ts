import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { findMarketLeads } from "../services/apollo.service";
import { MarketLeadSearchRequest, MarketLeadSearchResponse } from "../types/lead.types";

const hsCodeSchema = z.string().regex(/^\d{2}(?:\d{2})?(?:\d{2})?$/, "HS codes must contain 2, 4, or 6 digits.");
const requestSchema = z.object({ country: z.string().min(2).max(100), sector: z.string().min(2).max(150), hsCodes: z.array(hsCodeSchema).max(20).optional().default([]), companyLimit: z.number().int().min(1).max(25).optional().default(10), enrichEmails: z.boolean().optional().default(false) }).strict();

export async function searchMarketLeads(request: Request<unknown, MarketLeadSearchResponse, MarketLeadSearchRequest>, response: Response<MarketLeadSearchResponse>, next: NextFunction): Promise<void> {
  try {
    const body = requestSchema.parse(request.body);
    const hsCodes = [...new Set(body.hsCodes)];
    const companies = await findMarketLeads(body.country.trim(), body.sector.trim(), hsCodes, body.companyLimit, body.enrichEmails);
    response.json({ country: body.country.trim(), sector: body.sector.trim(), hsCodes, companies, totalLeads: companies.reduce((count, company) => count + company.leads.length, 0) });
  } catch (error: unknown) { next(error); }
}
