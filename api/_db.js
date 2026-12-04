// Database adapter: Postgres through Neon's serverless driver (set DATABASE_URL by adding Neon under the
// project's Storage tab in Vercel). Tests and local runs inject their own adapter via globalThis.__LR_DB.
import { neon } from '@neondatabase/serverless';

let sql = null;
export function getDb() {
  if (globalThis.__LR_DB) return globalThis.__LR_DB;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING;
  if (!url) { const e = new Error('Database not connected yet'); e.code = 'no_db'; throw e; }
  sql = sql || neon(url);
  return { q: async (text, params) => { const r = await sql.query(text, params || []); return Array.isArray(r) ? r : (r.rows || []); } };
}
