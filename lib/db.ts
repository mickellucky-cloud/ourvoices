// Optional PostgreSQL persistence (any provider: Vercel Postgres / Neon, Supabase, Railway ...).
// Enabled automatically when POSTGRES_URL or DATABASE_URL is set; otherwise the in-memory store is used.
import { Pool } from "pg";

export const dbUrl = () => process.env.POSTGRES_URL || process.env.DATABASE_URL || "";
export const hasDb = () => dbUrl().length > 0;
export const hasBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS submissions (
  seq BIGSERIAL PRIMARY KEY,
  id TEXT UNIQUE NOT NULL,
  pu_code TEXT NOT NULL,
  tier TEXT NOT NULL,
  user_key TEXT UNIQUE NOT NULL,
  ocr_mismatch BOOLEAN NOT NULL DEFAULT FALSE,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS submissions_pu_tier_idx ON submissions (pu_code, tier);
CREATE TABLE IF NOT EXISTS evidence (
  seq BIGSERIAL PRIMARY KEY,
  submission_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  sha256 TEXT,
  user_id TEXT NOT NULL,
  url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS evidence_sha_idx ON evidence (sha256);
CREATE TABLE IF NOT EXISTS exit_surveys (
  seq BIGSERIAL PRIMARY KEY,
  id TEXT UNIQUE NOT NULL,
  pu_code TEXT NOT NULL,
  tier TEXT NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pulse_events (
  seq BIGSERIAL PRIMARY KEY,
  id TEXT UNIQUE NOT NULL,
  rl_key TEXT UNIQUE NOT NULL,
  pu_code TEXT NOT NULL,
  state_code TEXT NOT NULL,
  tag TEXT NOT NULL,
  user_key TEXT NOT NULL,
  note TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pulse_state_idx ON pulse_events (state_code, tag);
`;

const g = globalThis as unknown as { __pgPool?: Pool; __pgReady?: Promise<void> | null };

export async function db(): Promise<Pool> {
  if (!g.__pgPool) {
    const url = dbUrl();
    const local = /localhost|127\.0\.0\.1|sslmode=disable/.test(url);
    try {
      g.__pgPool = new Pool({ connectionString: url, max: Number(process.env.PG_POOL_MAX) || 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000, ssl: local ? undefined : { rejectUnauthorized: false } });
    } catch {
      console.warn("[AI Studio] DB not connected — mock active");
      g.__pgPool = {
        query: async () => ({ rows: [], rowCount: 0 }),
        connect: async () => ({ query: async () => ({ rows: [], rowCount: 0 }), release: () => {} }),
      } as unknown as Pool;
    }
  }
  const pool = g.__pgPool;
  if (!g.__pgReady) g.__pgReady = pool.query(SCHEMA).then(() => undefined);
  try {
    await g.__pgReady;
  } catch (e) {
    g.__pgReady = null;
    throw e;
  }
  return pool;
}
