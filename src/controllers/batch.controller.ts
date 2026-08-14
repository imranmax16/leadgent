import { randomUUID } from "crypto";
import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { normalizeDomain } from "./profile.controller";
import { domainsFromCsv } from "../services/csv.service";
import { enqueueBatch } from "../services/batch.service";
import { getBatch, listBatches } from "../services/database.service";
import { env } from "../config/env";
import { BatchDetails, BatchSummary } from "../types/lead.types";

const batchQuerySchema = z.object({ clientCriteria: z.string().max(10_000).optional() });
const batchParamsSchema = z.object({ batchId: z.string().uuid() });
const listQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) });

export async function createProfileBatch(request: Request<unknown, BatchSummary, string>, response: Response<BatchSummary>, next: NextFunction): Promise<void> {
  try {
    if (typeof request.body !== "string" || request.body.trim() === "") throw new Error("Request body must be a non-empty CSV document.");
    const query = batchQuerySchema.parse(request.query);
    const rawDomains = domainsFromCsv(request.body);
    const uniqueDomains = [...new Set(rawDomains.map(normalizeDomain))];
    if (uniqueDomains.length === 0) throw new Error("CSV contains no usable domains.");
    if (uniqueDomains.length > env.BATCH_MAX_DOMAINS) throw new Error(`CSV contains ${uniqueDomains.length} domains; the limit is ${env.BATCH_MAX_DOMAINS}.`);
    const batchId = randomUUID();
    await enqueueBatch(batchId, uniqueDomains, query.clientCriteria);
    const batch = await getBatch(batchId);
    if (!batch) throw new Error("Batch was created but could not be read.");
    const { items: _items, ...summary } = batch;
    response.status(202).json(summary);
  } catch (error: unknown) { next(error); }
}

export async function getProfileBatch(request: Request<{ batchId: string }, BatchDetails>, response: Response<BatchDetails>, next: NextFunction): Promise<void> {
  try {
    const { batchId } = batchParamsSchema.parse(request.params);
    const batch = await getBatch(batchId);
    if (!batch) { response.status(404).json({ error: "Batch not found." } as unknown as BatchDetails); return; }
    response.json(batch);
  } catch (error: unknown) { next(error); }
}

export async function listProfileBatches(request: Request<unknown, BatchSummary[]>, response: Response<BatchSummary[]>, next: NextFunction): Promise<void> {
  try {
    const { limit } = listQuerySchema.parse(request.query);
    response.json(await listBatches(limit));
  } catch (error: unknown) { next(error); }
}
