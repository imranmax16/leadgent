import { env } from "../config/env";
import { claimBatchItem, completeBatchItem, createBatch, failBatchItem, finalizeBatch, getBatchCriteria } from "./database.service";
import { runProfile } from "./profiling.service";

const activeBatches = new Set<string>();

export async function enqueueBatch(batchId: string, domains: string[], clientCriteria?: string): Promise<void> {
  await createBatch(batchId, domains, clientCriteria);
  activeBatches.add(batchId);
  void processBatch(batchId).finally(() => activeBatches.delete(batchId));
}

async function processBatch(batchId: string): Promise<void> {
  const criteria = await getBatchCriteria(batchId);
  const workers = Array.from({ length: env.BATCH_MAX_CONCURRENCY }, () => processWorker(batchId, criteria));
  await Promise.all(workers);
  await finalizeBatch(batchId);
}

async function processWorker(batchId: string, clientCriteria?: string): Promise<void> {
  for (;;) {
    const item = await claimBatchItem(batchId);
    if (!item) return;
    try {
      const profile = await runProfile(item.domain, clientCriteria);
      await completeBatchItem(batchId, item.id, profile.profileId);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Unexpected profiling error.";
      await failBatchItem(batchId, item.id, item.attempts, message);
    }
  }
}

export function isBatchActive(batchId: string): boolean { return activeBatches.has(batchId); }
