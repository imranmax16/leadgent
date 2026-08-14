import dotenv from "dotenv";
import { resolve } from "path";
import { z } from "zod";

dotenv.config({ path: resolve(process.cwd(), ".env") });

const environmentSchema = z.object({
  APOLLO_API_KEY: z.string().min(1),
  TAVILY_API_KEY: z.string().min(1),
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1).default("gemini-2.5-flash"),
  SLACK_WEBHOOK_URL: z.string().url(),
  DATABASE_URL: z.string().url(),
  PORT: z.coerce.number().int().positive().default(3000),
  BATCH_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(5).default(2),
  BATCH_MAX_DOMAINS: z.coerce.number().int().min(1).max(1_000).default(250)
});

export const env = environmentSchema.parse(process.env);
