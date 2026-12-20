// Optional PostgreSQL persistence (any provider: Vercel Postgres / Neon, Supabase, Railway ...).
// Disabled by default because Firebase Firestore is the primary live database.
// Set ENABLE_POSTGRES=1 (or "true") along with POSTGRES_URL or DATABASE_URL to explicitly opt in.
import { Pool } from "pg";

export const postgresEnabled = () =>
  process.env.ENABLE_POSTGRES === "1" || process.env.ENABLE_POSTGRES === "true";
export const dbUrl = () => process.env.POSTGRES_URL || process.env.DATABASE_URL || "";
export const hasDb = () => postgresEnabled() && dbUrl().length > 0;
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

const RETRY_COOLDOWN_MS = 30_000;
const NOOP_POOL = {
  query: async () => ({ rows: [], rowCount: 0 }),
  connect: async () => ({ query: async () => ({ rows: [], rowCount: 0 }), release: () => {} }),
} as unknown as Pool;

const g = globalThis as unknown as {
  __pgPool?: Pool;
  __pgReady?: Promise<void> | null;
  __pgRetryAfter?: number;
};

export async function db(): Promise<Pool> {
  if (!hasDb()) return NOOP_POOL;
  if (g.__pgRetryAfter && Date.now() < g.__pgRetryAfter) {
    throw new Error("PostgreSQL connection temporarily paused after recent failure.");
  }
  if (!g.__pgPool) {
    const url = dbUrl();
    const local = /localhost|127\.0\.0\.1|sslmode=disable/.test(url);
    try {
      g.__pgPool = new Pool({
        connectionString: url,
        max: Number(process.env.PG_POOL_MAX) || 3,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 3_000,
        ssl: local ? undefined : { rejectUnauthorized: false },
      });
    } catch {
      g.__pgRetryAfter = Date.now() + RETRY_COOLDOWN_MS;
      return NOOP_POOL;
    }
  }
  const pool = g.__pgPool;
  if (!g.__pgReady) g.__pgReady = pool.query(SCHEMA).then(() => undefined);
  try {
    await g.__pgReady;
    g.__pgRetryAfter = 0;
  } catch (e) {
    g.__pgReady = null;
    g.__pgRetryAfter = Date.now() + RETRY_COOLDOWN_MS;
    throw e;
  }
  return pool;
}
