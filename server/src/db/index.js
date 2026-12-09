import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMigrations } from './migrate.js';
import { createInitialState } from '../engine/state.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_FALLBACK_FILE = path.join(__dirname, '../../.local-state.json');
const LOCAL_CACHE_FILE = path.join(__dirname, '../../.local-cache.json');
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

let pool = null;
let dbMode = 'local_fallback';
let dbError = null;
let categoryMap = {};
let cacheTableEnsured = false;
let lastCleanupAt = 0;
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000; // Run 7-day expiry cleanup at most once every 10 minutes
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidSessionId(id) {
  return typeof id === 'string' && UUID_REGEX.test(id.trim());
}

async function cleanupExpiredSessions() {
  const now = Date.now();
  if (now - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
  lastCleanupAt = now;

  if (pool && dbMode === 'neon_postgres') {
    try {
      await pool.query(`DELETE FROM prototype_session WHERE updated_at < now() - interval '7 days'`);
      await pool.query(`DELETE FROM customer WHERE created_at < now() - interval '7 days' AND external_key NOT IN (SELECT session_key FROM prototype_session)`);
      await pool.query(`DELETE FROM agent_copy_cache WHERE expires_at < now()`);
    } catch (err) {
      console.error('[DB] Session cleanup failed:', err.message);
    }
    return;
  }

  const store = readLocalStore();
  let changed = false;
  for (const [k, v] of Object.entries(store)) {
    const ts = v?.__updatedAt ? Number(v.__updatedAt) : 0;
    if (ts && now - ts > SESSION_TTL_MS) {
      delete store[k];
      changed = true;
    }
  }
  if (changed) writeLocalStore(store);
}

export async function initDatabase() {
  if (pool && dbMode === 'neon_postgres') {
    return { mode: dbMode, error: null };
  }
  const url = (process.env.DATABASE_URL || '').trim();
  if (!url) {
    dbMode = 'local_fallback';
    dbError = 'DATABASE_URL not set';
    return { mode: dbMode, error: dbError };
  }

  try {
    pool = new Pool({
      connectionString: url,
      ssl: { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 6000
    });
    // Fast cold-start check: only run full migrations if schema is not yet initialized
    try {
      await pool.query('SELECT 1 FROM prototype_session LIMIT 1');
    } catch {
      categoryMap = await runMigrations(pool);
    }
    dbMode = 'neon_postgres';
    dbError = null;
    console.log('[DB] Connected to Neon PostgreSQL (pooled).');
    return { mode: dbMode, error: null };
  } catch (err) {
    console.error('[DB] Neon connection failed, falling back to local JSON store:', err.message);
    dbMode = 'local_fallback';
    dbError = err.message;
    pool = null;
    return { mode: dbMode, error: dbError };
  }
}

export function getDbStatus() {
  return {
    mode: dbMode,
    connected: dbMode === 'neon_postgres',
    provider: dbMode === 'neon_postgres' ? 'Neon PostgreSQL' : 'Local JSON Fallback (Neon ready)',
    error: dbError
  };
}

function readLocalStore() {
  try {
    if (fs.existsSync(LOCAL_FALLBACK_FILE)) {
      return JSON.parse(fs.readFileSync(LOCAL_FALLBACK_FILE, 'utf8'));
    }
  } catch {
    // ignore corrupt local file
  }
  return {};
}

function writeLocalStore(store) {
  try {
    fs.writeFileSync(LOCAL_FALLBACK_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // ignore write errors
  }
}

export async function loadSessionState(sessionId) {
  if (!isValidSessionId(sessionId)) {
    throw new Error('Invalid session_id');
  }
  if (pool && dbMode === 'neon_postgres') {
    try {
      const res = await pool.query(
        'SELECT state_json FROM prototype_session WHERE session_key = $1',
        [sessionId]
      );
      if (res.rows.length > 0 && res.rows[0].state_json) {
        return res.rows[0].state_json;
      }
      const initial = createInitialState();
      await saveSessionState(sessionId, initial);
      return initial;
    } catch (err) {
      console.error('[DB] Failed to load session from Neon:', err.message);
    }
  }

  const store = readLocalStore();
  if (!store[sessionId]) {
    store[sessionId] = { ...createInitialState(), __updatedAt: Date.now() };
    writeLocalStore(store);
  }
  const { __updatedAt, ...clean } = store[sessionId];
  return clean;
}

export async function saveSessionState(sessionId, state) {
  if (!isValidSessionId(sessionId)) {
    throw new Error('Invalid session_id');
  }
  // Fire-and-forget throttled 7-day cleanup
  cleanupExpiredSessions().catch(() => {});

  if (pool && dbMode === 'neon_postgres') {
    try {
      // Ensure customer exists for this session_id
      const custRes = await pool.query(
        `INSERT INTO customer (external_key, name, city, segment)
         VALUES ($1, 'Aarav', $2, 'working_professional')
         ON CONFLICT (external_key) DO UPDATE SET city = EXCLUDED.city
         RETURNING customer_id`,
        [sessionId, state.profile?.city || 'Pune']
      );
      const customerId = custRes.rows[0].customer_id;

      // Sync home_profile
      await pool.query(
        `INSERT INTO home_profile (customer_id, num_acs, pets, children, allergies, deep_overdue, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, now())
         ON CONFLICT (customer_id) DO UPDATE SET
           num_acs = EXCLUDED.num_acs,
           pets = EXCLUDED.pets,
           children = EXCLUDED.children,
           allergies = EXCLUDED.allergies,
           deep_overdue = EXCLUDED.deep_overdue,
           updated_at = now()`,
        [
          customerId,
          Number(state.profile?.acs || 1),
          Boolean(state.profile?.pets),
          Boolean(state.profile?.kids),
          Boolean(state.profile?.allergy),
          Boolean(state.profile?.deepOverdue)
        ]
      );

      // Sync experiment_assignment (holdout switch)
      await pool.query(
        `INSERT INTO experiment_assignment (customer_id, experiment, arm)
         VALUES ($1, 'home_next_v1_2', $2)
         ON CONFLICT (customer_id) DO UPDATE SET arm = EXCLUDED.arm`,
        [customerId, state.holdout ? 'holdout' : 'treatment']
      );

      // Save full session state snapshot keyed by session_id
      await pool.query(
        `INSERT INTO prototype_session (session_key, customer_id, state_json, updated_at)
         VALUES ($1, $2, $3::jsonb, now())
         ON CONFLICT (session_key) DO UPDATE SET
           customer_id = EXCLUDED.customer_id,
           state_json = EXCLUDED.state_json,
           updated_at = now()`,
        [sessionId, customerId, JSON.stringify(state)]
      );
      return;
    } catch (err) {
      console.error('[DB] Failed to save session to Neon:', err.message);
    }
  }

  const store = readLocalStore();
  store[sessionId] = { ...state, __updatedAt: Date.now() };
  writeLocalStore(store);
}

export async function recordPassportInPostgres(sessionKey, passportObj) {
  if (!pool || dbMode !== 'neon_postgres') return;
  try {
    const cust = await pool.query('SELECT customer_id FROM customer WHERE external_key = $1', [sessionKey]);
    if (!cust.rows.length) return;
    const customerId = cust.rows[0].customer_id;

    const cat = await pool.query('SELECT category_id FROM service_category WHERE name = $1', [passportObj.name]);
    if (!cat.rows.length) return;
    const categoryId = cat.rows[0].category_id;

    const bRes = await pool.query(
      `INSERT INTO booking (customer_id, category_id, package_name) VALUES ($1, $2, 'Standard') RETURNING booking_id`,
      [customerId, categoryId]
    );
    const bookingId = bRes.rows[0].booking_id;

    if (passportObj.receipt) {
      await pool.query(
        `INSERT INTO receipt (booking_id, line_text) VALUES ($1, $2) ON CONFLICT (booking_id) DO NOTHING`,
        [bookingId, passportObj.receipt]
      );
    }
    if (passportObj.note) {
      await pool.query(
        `INSERT INTO booking_note (booking_id, text, input_mode) VALUES ($1, $2, $3) ON CONFLICT (booking_id) DO NOTHING`,
        [bookingId, passportObj.note.slice(0, 200), passportObj.inputMode || 'typed']
      );
    }

    const dbPassportSrc = passportObj.src === 'gemini' || passportObj.src === 'ai'
      ? 'ai'
      : passportObj.src === 'sample'
        ? 'sample'
        : 'template';

    const pRes = await pool.query(
      `INSERT INTO passport (booking_id, next_due_text, source, model_version)
       VALUES ($1, $2, $3, $4) RETURNING passport_id`,
      [bookingId, passportObj.nextDueText || 'Around next season', dbPassportSrc, passportObj.modelVersion || null]
    );
    const passportId = pRes.rows[0].passport_id;

    for (const item of passportObj.done || []) {
      await pool.query(
        `INSERT INTO passport_item (passport_id, section, text, grounded_in) VALUES ($1, 'covered', $2, 'checklist')`,
        [passportId, item.slice(0, 90)]
      );
    }
    for (const item of passportObj.watch || []) {
      await pool.query(
        `INSERT INTO passport_item (passport_id, section, text, grounded_in) VALUES ($1, 'watch', $2, 'checklist')`,
        [passportId, item.slice(0, 90)]
      );
    }
    for (const item of passportObj.no || []) {
      await pool.query(
        `INSERT INTO passport_item (passport_id, section, text, grounded_in) VALUES ($1, 'not_included', $2, 'checklist')`,
        [passportId, item.slice(0, 90)]
      );
    }
  } catch (err) {
    console.error('[DB] Failed to record relational passport in Neon:', err.message);
  }
}

function readLocalCache() {
  try {
    if (fs.existsSync(LOCAL_CACHE_FILE)) {
      return JSON.parse(fs.readFileSync(LOCAL_CACHE_FILE, 'utf8'));
    }
  } catch {
    // ignore
  }
  return {};
}

function writeLocalCache(cache) {
  try {
    fs.writeFileSync(LOCAL_CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

async function ensureCacheTable() {
  if (cacheTableEnsured || !pool || dbMode !== 'neon_postgres') return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS agent_copy_cache (
        cache_key TEXT PRIMARY KEY,
        session_key TEXT NOT NULL,
        result_json JSONB NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_agent_copy_cache_session ON agent_copy_cache (session_key);
    `);
    cacheTableEnsured = true;
  } catch {
    // ignore
  }
}

export async function getCachedAgentResult(cacheKey) {
  if (pool && dbMode === 'neon_postgres') {
    try {
      await ensureCacheTable();
      const res = await pool.query(
        'SELECT result_json FROM agent_copy_cache WHERE cache_key = $1 AND expires_at > now()',
        [cacheKey]
      );
      if (res.rows.length > 0 && res.rows[0].result_json) {
        return res.rows[0].result_json;
      }
      return null;
    } catch (err) {
      console.error('[DB] Cache read failed:', err.message);
    }
  }

  const cache = readLocalCache();
  const entry = cache[cacheKey];
  if (entry && entry.expiresAt > Date.now()) {
    return entry.result;
  }
  return null;
}

export async function setCachedAgentResult(cacheKey, sessionId, result) {
  if (pool && dbMode === 'neon_postgres') {
    try {
      await ensureCacheTable();
      await pool.query(
        `INSERT INTO agent_copy_cache (cache_key, session_key, result_json, expires_at)
         VALUES ($1, $2, $3::jsonb, now() + interval '24 hours')
         ON CONFLICT (cache_key) DO UPDATE SET
           result_json = EXCLUDED.result_json,
           expires_at = EXCLUDED.expires_at`,
        [cacheKey, sessionId, JSON.stringify(result)]
      );
      return;
    } catch (err) {
      console.error('[DB] Cache write failed:', err.message);
    }
  }

  const cache = readLocalCache();
  cache[cacheKey] = {
    sessionId,
    result,
    expiresAt: Date.now() + CACHE_TTL_MS
  };
  writeLocalCache(cache);
}

export async function clearSessionAgentCache(sessionId) {
  if (pool && dbMode === 'neon_postgres') {
    try {
      await ensureCacheTable();
      await pool.query('DELETE FROM agent_copy_cache WHERE session_key = $1', [sessionId]);
      return;
    } catch (err) {
      console.error('[DB] Cache clear failed:', err.message);
    }
  }

  const cache = readLocalCache();
  let changed = false;
  for (const [k, v] of Object.entries(cache)) {
    if (v?.sessionId === sessionId || k.startsWith(`${sessionId}:`)) {
      delete cache[k];
      changed = true;
    }
  }
  if (changed) writeLocalCache(cache);
}

export async function recordAgentRunInPostgres(sessionKey, triggerName, agentResult, durationMs = 0) {
  if (!pool || dbMode !== 'neon_postgres') return;
  try {
    const cust = await pool.query('SELECT customer_id FROM customer WHERE external_key = $1', [sessionKey]);
    if (!cust.rows.length) return;
    const customerId = cust.rows[0].customer_id;

    const decisionAction = agentResult.decision?.action === 'nudge' ? 'nudge' : 'hold';
    const srcMap = {
      gemini: 'ai',
      gemini_regenerated: 'ai_regenerated',
      ai: 'ai',
      ai_regenerated: 'ai_regenerated',
      template: 'template',
      rule: 'rule'
    };
    const src = srcMap[agentResult.src] || 'rule';

    const runRes = await pool.query(
      `INSERT INTO agent_run (customer_id, trigger, status, decision, source, duration_ms)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING run_id`,
      [customerId, triggerName, agentResult.status || 'done', decisionAction, src, durationMs]
    );
    const runId = runRes.rows[0].run_id;

    let seq = 1;
    for (const t of agentResult.trace || []) {
      await pool.query(
        `INSERT INTO tool_call (run_id, tool_name, arguments, result, seq) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)`,
        [runId, t.tool, JSON.stringify(t.args || {}), JSON.stringify(t.result || {}), seq++]
      );
    }

    for (const c of agentResult.checks || []) {
      await pool.query(
        `INSERT INTO guardrail_check (run_id, check_name, passed, detail) VALUES ($1, $2, $3, $4)`,
        [runId, c.name, Boolean(c.passed), c.detail || '']
      );
    }

    if (agentResult.decision?.action === 'nudge' && agentResult.decision?.category) {
      const cat = await pool.query('SELECT category_id FROM service_category WHERE name = $1', [
        agentResult.decision.category
      ]);
      if (cat.rows.length) {
        const categoryId = cat.rows[0].category_id;
        if (agentResult.holdoutLogged) {
          await pool.query(
            `INSERT INTO would_have_sent (run_id, customer_id, category_id, trigger_type) VALUES ($1, $2, $3, $4)`,
            [runId, customerId, categoryId, agentResult.decision.trigger || 'interval']
          );
        } else {
          await pool.query(
            `INSERT INTO nudge (run_id, customer_id, category_id, title, body, copy_source, track, trigger_type, trigger_reason)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              runId,
              customerId,
              categoryId,
              agentResult.decision.title,
              agentResult.decision.body,
              src,
              agentResult.decision.track || 'home',
              agentResult.decision.trigger || 'interval',
              agentResult.decision.reason || ''
            ]
          );
        }
      }
    }
  } catch (err) {
    console.error('[DB] Failed to record relational agent run in Neon:', err.message);
  }
}
