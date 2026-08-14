import { randomUUID } from "crypto";
import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { synthesizeMarket } from "../services/llm.service";
import { getSectorIntel } from "../services/search.service";
import { MarketAnalysisRequest, MarketAnalysisResponse } from "../types/lead.types";

const hsCodeSchema = z.string().regex(/^\d{2}(?:\d{2})?(?:\d{2})?$/, "HS codes must contain 2, 4, or 6 digits.");
const requestSchema = z.object({ country: z.string().min(2).max(100), sector: z.string().min(2).max(150), hsCodes: z.array(hsCodeSchema).max(20).optional().default([]), clientCriteria: z.string().max(10_000).optional() }).strict();

export async function analyzeMarket(request: Request<unknown, MarketAnalysisResponse, MarketAnalysisRequest>, response: Response<MarketAnalysisResponse>, next: NextFunction): Promise<void> {
  try {
    const body = requestSchema.parse(request.body);
    const hsCodes = [...new Set(body.hsCodes)];
    const intelligence = await getSectorIntel(body.country.trim(), body.sector.trim(), hsCodes);
    const synthesis = await synthesizeMarket(body.country.trim(), body.sector.trim(), hsCodes, intelligence, body.clientCriteria);
    response.status(201).json({ analysisId: randomUUID(), country: body.country.trim(), sector: body.sector.trim(), hsCodes, intelligence, synthesis });
  } catch (error: unknown) { next(error); }
}
