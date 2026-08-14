import { Pool } from "pg";
import { env } from "../config/env";
import { BatchDetails, BatchItemResult, BatchStatus, ProfileResponse } from "../types/lead.types";

const pool = new Pool({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 5, connectionTimeoutMillis: 5_000, query_timeout: 5_000 });
let initialized = false;

interface BatchRow { id: string; status: BatchStatus; total: number; processed: number; succeeded: number; failed: number; created_at: Date; completed_at: Date | null; }
interface ItemRow { id: number; domain: string; status: BatchItemResult["status"]; attempts: number; error: string | null; profile: unknown; }
interface ClaimedItem { id: number; domain: string; attempts: number; }

async function ensureSchema(): Promise<void> {
  if (initialized) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS lead_profiles (
      id UUID PRIMARY KEY, domain TEXT NOT NULL, profile JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS lead_profile_batches (
      id UUID PRIMARY KEY, status TEXT NOT NULL CHECK (status IN ('queued', 'processing', 'completed', 'completed_with_errors')),
      client_criteria TEXT, total INTEGER NOT NULL CHECK (total > 0), processed INTEGER NOT NULL DEFAULT 0,
      succeeded INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), completed_at TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS lead_profile_batch_items (
      id BIGSERIAL PRIMARY KEY, batch_id UUID NOT NULL REFERENCES lead_profile_batches(id) ON DELETE CASCADE,
      domain TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
      attempts INTEGER NOT NULL DEFAULT 0, error TEXT, profile_id UUID REFERENCES lead_profiles(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS lead_profile_batch_items_batch_status_idx ON lead_profile_batch_items(batch_id, status, id);
  `);
  initialized = true;
}

export async function persistProfile(profile: ProfileResponse): Promise<void> {
  await ensureSchema();
  await pool.query("INSERT INTO lead_profiles (id, domain, profile) VALUES ($1, $2, $3::jsonb)", [profile.profileId, profile.domain, JSON.stringify(profile)]);
}

export async function createBatch(batchId: string, domains: string[], clientCriteria?: string): Promise<void> {
  await ensureSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO lead_profile_batches (id, status, client_criteria, total) VALUES ($1, 'queued', $2, $3)", [batchId, clientCriteria ?? null, domains.length]);
    for (const domain of domains) await client.query("INSERT INTO lead_profile_batch_items (batch_id, domain, status) VALUES ($1, $2, 'queued')", [batchId, domain]);
    await client.query("COMMIT");
  } catch (error: unknown) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function claimBatchItem(batchId: string): Promise<ClaimedItem | null> {
  await ensureSchema();
  const result = await pool.query<ClaimedItem>(`
    WITH next_item AS (
      SELECT id FROM lead_profile_batch_items WHERE batch_id = $1 AND status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE lead_profile_batch_items AS item SET status = 'processing', attempts = attempts + 1, updated_at = NOW()
    FROM next_item WHERE item.id = next_item.id RETURNING item.id, item.domain, item.attempts
  `, [batchId]);
  return result.rows[0] ?? null;
}

export async function getBatchCriteria(batchId: string): Promise<string | undefined> {
  await ensureSchema();
  const result = await pool.query<{ client_criteria: string | null }>("SELECT client_criteria FROM lead_profile_batches WHERE id = $1", [batchId]);
  const row = result.rows[0];
  if (!row) throw new Error("Batch not found.");
  return row.client_criteria ?? undefined;
}

export async function completeBatchItem(batchId: string, itemId: number, profileId: string): Promise<void> {
  await ensureSchema();
  await pool.query("UPDATE lead_profile_batch_items SET status = 'completed', profile_id = $1, error = NULL, updated_at = NOW() WHERE id = $2", [profileId, itemId]);
  await pool.query("UPDATE lead_profile_batches SET processed = processed + 1, succeeded = succeeded + 1 WHERE id = $1", [batchId]);
}

export async function failBatchItem(batchId: string, itemId: number, attempts: number, message: string): Promise<void> {
  await ensureSchema();
  if (attempts < 3) {
    await pool.query("UPDATE lead_profile_batch_items SET status = 'queued', error = $1, updated_at = NOW() WHERE id = $2", [message.slice(0, 2_000), itemId]);
    return;
  }
  await pool.query("UPDATE lead_profile_batch_items SET status = 'failed', error = $1, updated_at = NOW() WHERE id = $2", [message.slice(0, 2_000), itemId]);
  await pool.query("UPDATE lead_profile_batches SET processed = processed + 1, failed = failed + 1 WHERE id = $1", [batchId]);
}

export async function finalizeBatch(batchId: string): Promise<void> {
  await ensureSchema();
  await pool.query(`UPDATE lead_profile_batches SET status = CASE WHEN failed > 0 THEN 'completed_with_errors' ELSE 'completed' END, completed_at = NOW() WHERE id = $1 AND processed = total`, [batchId]);
}

function toBatchSummary(row: BatchRow) {
  return { batchId: row.id, status: row.status, total: row.total, processed: row.processed, succeeded: row.succeeded, failed: row.failed, createdAt: row.created_at.toISOString(), completedAt: row.completed_at?.toISOString() ?? null };
}

function asProfile(value: unknown): ProfileResponse | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Partial<ProfileResponse>;
  return typeof candidate.profileId === "string" && typeof candidate.domain === "string" && candidate.synthesis !== undefined ? candidate as ProfileResponse : null;
}

export async function getBatch(batchId: string): Promise<BatchDetails | null> {
  await ensureSchema();
  const batchResult = await pool.query<BatchRow>("SELECT id, status, total, processed, succeeded, failed, created_at, completed_at FROM lead_profile_batches WHERE id = $1", [batchId]);
  const batch = batchResult.rows[0];
  if (!batch) return null;
  const itemsResult = await pool.query<ItemRow>(`SELECT item.id, item.domain, item.status, item.attempts, item.error, profile.profile FROM lead_profile_batch_items item LEFT JOIN lead_profiles profile ON profile.id = item.profile_id WHERE item.batch_id = $1 ORDER BY item.id`, [batchId]);
  return { ...toBatchSummary(batch), items: itemsResult.rows.map((item) => ({ id: item.id, domain: item.domain, status: item.status, attempts: item.attempts, error: item.error, profile: asProfile(item.profile) })) };
}

export async function listBatches(limit: number): Promise<ReturnType<typeof toBatchSummary>[]> {
  await ensureSchema();
  const result = await pool.query<BatchRow>("SELECT id, status, total, processed, succeeded, failed, created_at, completed_at FROM lead_profile_batches ORDER BY created_at DESC LIMIT $1", [limit]);
  return result.rows.map(toBatchSummary);
}
