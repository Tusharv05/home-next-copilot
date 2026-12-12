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

// In-memory read-through / write-through caches (bounded) to avoid repeated Neon round-trips
const SESSION_MEM_TTL_MS = 5 * 60 * 1000;
const MAX_SESSION_CACHE = 200;
const MAX_AGENT_CACHE = 500;
const sessionStateCache = new Map(); // sessionId -> { state, cachedAt }
const agentCopyMemCache = new Map(); // cacheKey -> { result, expiresAt, sessionId }
const customerIdCache = new Map(); // sessionId -> { customerId, city }
const categoryIdCache = new Map(); // categoryName -> categoryId

function cloneState(obj) {
  return structuredClone(obj);
}

function setBounded(map, key, value, maxSize) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    map.delete(oldestKey);
  }
}

async function getCategoryId(name) {
  if (!name || !pool || dbMode !== 'neon_postgres') return null;
  if (categoryIdCache.has(name)) return categoryIdCache.get(name);
  const res = await pool.query('SELECT category_id FROM service_category WHERE name = $1', [name]);
  if (!res.rows.length) return null;
  const id = res.rows[0].category_id;
  categoryIdCache.set(name, id);
  return id;
}

async function ensureCustomerId(sessionId, city = 'Pune') {
  const cached = customerIdCache.get(sessionId);
  if (cached && cached.city === city) {
    return cached.customerId;
  }
  const custRes = await pool.query(
    `INSERT INTO customer (external_key, name, city, segment)
     VALUES ($1, 'Aarav', $2, 'working_professional')
     ON CONFLICT (external_key) DO UPDATE SET city = EXCLUDED.city
     RETURNING customer_id`,
    [sessionId, city]
  );
  const customerId = custRes.rows[0].customer_id;
  setBounded(customerIdCache, sessionId, { customerId, city }, MAX_SESSION_CACHE);
  return customerId;
}

async function lookupCustomerId(sessionId) {
  const cached = customerIdCache.get(sessionId);
  if (cached) return cached.customerId;
  const cust = await pool.query('SELECT customer_id, city FROM customer WHERE external_key = $1', [sessionId]);
  if (!cust.rows.length) return null;
  const { customer_id: customerId, city } = cust.rows[0];
  setBounded(customerIdCache, sessionId, { customerId, city: city || 'Pune' }, MAX_SESSION_CACHE);
  return customerId;
}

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

  const memHit = sessionStateCache.get(sessionId);
  if (memHit && Date.now() - memHit.cachedAt < SESSION_MEM_TTL_MS) {
    return cloneState(memHit.state);
  }

  if (pool && dbMode === 'neon_postgres') {
    try {
      const res = await pool.query(
        'SELECT state_json, customer_id FROM prototype_session WHERE session_key = $1',
        [sessionId]
      );
      if (res.rows.length > 0 && res.rows[0].state_json) {
        const loaded = res.rows[0].state_json;
        if (res.rows[0].customer_id && !customerIdCache.has(sessionId)) {
          setBounded(
            customerIdCache,
            sessionId,
            { customerId: res.rows[0].customer_id, city: loaded.profile?.city || 'Pune' },
            MAX_SESSION_CACHE
          );
        }
        setBounded(sessionStateCache, sessionId, { state: cloneState(loaded), cachedAt: Date.now() }, MAX_SESSION_CACHE);
        return loaded;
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
  setBounded(sessionStateCache, sessionId, { state: cloneState(clean), cachedAt: Date.now() }, MAX_SESSION_CACHE);
  return clean;
}

export async function saveSessionState(sessionId, state) {
  if (!isValidSessionId(sessionId)) {
    throw new Error('Invalid session_id');
  }
  // Update in-memory session cache immediately (write-through)
  setBounded(sessionStateCache, sessionId, { state: cloneState(state), cachedAt: Date.now() }, MAX_SESSION_CACHE);

  // Fire-and-forget throttled 7-day cleanup
  cleanupExpiredSessions().catch(() => {});

  if (pool && dbMode === 'neon_postgres') {
    try {
      const customerId = await ensureCustomerId(sessionId, state.profile?.city || 'Pune');

      // Run profile, holdout assignment, and session snapshot upserts in parallel (1 round-trip instead of 3)
      await Promise.all([
        pool.query(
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
        ),
        pool.query(
          `INSERT INTO experiment_assignment (customer_id, experiment, arm)
           VALUES ($1, 'home_next_v1_2', $2)
           ON CONFLICT (customer_id) DO UPDATE SET arm = EXCLUDED.arm`,
          [customerId, state.holdout ? 'holdout' : 'treatment']
        ),
        pool.query(
          `INSERT INTO prototype_session (session_key, customer_id, state_json, updated_at)
           VALUES ($1, $2, $3::jsonb, now())
           ON CONFLICT (session_key) DO UPDATE SET
             customer_id = EXCLUDED.customer_id,
             state_json = EXCLUDED.state_json,
             updated_at = now()`,
          [sessionId, customerId, JSON.stringify(state)]
        )
      ]);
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
    const [customerId, categoryId] = await Promise.all([
      ensureCustomerId(sessionKey),
      getCategoryId(passportObj.name)
    ]);
    if (!customerId || !categoryId) return;

    const bRes = await pool.query(
      `INSERT INTO booking (customer_id, category_id, package_name) VALUES ($1, $2, 'Standard') RETURNING booking_id`,
      [customerId, categoryId]
    );
    const bookingId = bRes.rows[0].booking_id;

    const dbPassportSrc = passportObj.src === 'gemini' || passportObj.src === 'ai'
      ? 'ai'
      : passportObj.src === 'sample'
        ? 'sample'
        : 'template';

    const bookingWrites = [
      pool.query(
        `INSERT INTO passport (booking_id, next_due_text, source, model_version)
         VALUES ($1, $2, $3, $4) RETURNING passport_id`,
        [bookingId, passportObj.nextDueText || 'Around next season', dbPassportSrc, passportObj.modelVersion || null]
      )
    ];
    if (passportObj.receipt) {
      bookingWrites.push(
        pool.query(
          `INSERT INTO receipt (booking_id, line_text) VALUES ($1, $2) ON CONFLICT (booking_id) DO NOTHING`,
          [bookingId, passportObj.receipt]
        )
      );
    }
    if (passportObj.note) {
      bookingWrites.push(
        pool.query(
          `INSERT INTO booking_note (booking_id, text, input_mode) VALUES ($1, $2, $3) ON CONFLICT (booking_id) DO NOTHING`,
          [bookingId, passportObj.note.slice(0, 200), passportObj.inputMode || 'typed']
        )
      );
    }

    const [pRes] = await Promise.all(bookingWrites);
    const passportId = pRes.rows[0].passport_id;

    // Batch all passport_item rows into a single INSERT query
    const itemRows = [
      ...(passportObj.done || []).map((text) => ['covered', text.slice(0, 90)]),
      ...(passportObj.watch || []).map((text) => ['watch', text.slice(0, 90)]),
      ...(passportObj.no || []).map((text) => ['not_included', text.slice(0, 90)])
    ];
    if (itemRows.length > 0) {
      const values = [];
      const placeholders = itemRows.map(([section, text], i) => {
        const base = i * 3;
        values.push(passportId, section, text);
        return `($${base + 1}, $${base + 2}, $${base + 3}, 'checklist')`;
      });
      await pool.query(
        `INSERT INTO passport_item (passport_id, section, text, grounded_in) VALUES ${placeholders.join(', ')}`,
        values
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
  const mem = agentCopyMemCache.get(cacheKey);
  if (mem) {
    if (mem.expiresAt > Date.now()) {
      return cloneState(mem.result);
    }
    agentCopyMemCache.delete(cacheKey);
  }

  if (pool && dbMode === 'neon_postgres') {
    try {
      await ensureCacheTable();
      const res = await pool.query(
        'SELECT result_json, session_key FROM agent_copy_cache WHERE cache_key = $1 AND expires_at > now()',
        [cacheKey]
      );
      if (res.rows.length > 0 && res.rows[0].result_json) {
        const result = res.rows[0].result_json;
        setBounded(
          agentCopyMemCache,
          cacheKey,
          { result: cloneState(result), sessionId: res.rows[0].session_key, expiresAt: Date.now() + CACHE_TTL_MS },
          MAX_AGENT_CACHE
        );
        return result;
      }
      return null;
    } catch (err) {
      console.error('[DB] Cache read failed:', err.message);
    }
  }

  const cache = readLocalCache();
  const entry = cache[cacheKey];
  if (entry && entry.expiresAt > Date.now()) {
    setBounded(
      agentCopyMemCache,
      cacheKey,
      { result: cloneState(entry.result), sessionId: entry.sessionId, expiresAt: entry.expiresAt },
      MAX_AGENT_CACHE
    );
    return entry.result;
  }
  return null;
}

export async function setCachedAgentResult(cacheKey, sessionId, result) {
  setBounded(
    agentCopyMemCache,
    cacheKey,
    { result: cloneState(result), sessionId, expiresAt: Date.now() + CACHE_TTL_MS },
    MAX_AGENT_CACHE
  );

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
  for (const [k, v] of agentCopyMemCache.entries()) {
    if (v?.sessionId === sessionId || k.startsWith(`${sessionId}:`)) {
      agentCopyMemCache.delete(k);
    }
  }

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
    const needsCategory = agentResult.decision?.action === 'nudge' && agentResult.decision?.category;
    const [customerId, categoryId] = await Promise.all([
      ensureCustomerId(sessionKey),
      needsCategory ? getCategoryId(agentResult.decision.category) : Promise.resolve(null)
    ]);
    if (!customerId) return;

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

    // Batch tool_call, guardrail_check, and nudge/would_have_sent writes in parallel (1 round-trip instead of ~18)
    const auditWrites = [];

    const traces = agentResult.trace || [];
    if (traces.length > 0) {
      const values = [];
      const placeholders = traces.map((t, i) => {
        const base = i * 5;
        values.push(runId, t.tool, JSON.stringify(t.args || {}), JSON.stringify(t.result || {}), i + 1);
        return `($${base + 1}, $${base + 2}, $${base + 3}::jsonb, $${base + 4}::jsonb, $${base + 5})`;
      });
      auditWrites.push(
        pool.query(
          `INSERT INTO tool_call (run_id, tool_name, arguments, result, seq) VALUES ${placeholders.join(', ')}`,
          values
        )
      );
    }

    const checks = agentResult.checks || [];
    if (checks.length > 0) {
      const values = [];
      const placeholders = checks.map((c, i) => {
        const base = i * 4;
        values.push(runId, c.name, Boolean(c.passed), c.detail || '');
        return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`;
      });
      auditWrites.push(
        pool.query(
          `INSERT INTO guardrail_check (run_id, check_name, passed, detail) VALUES ${placeholders.join(', ')}`,
          values
        )
      );
    }

    if (needsCategory && categoryId) {
      if (agentResult.holdoutLogged) {
        auditWrites.push(
          pool.query(
            `INSERT INTO would_have_sent (run_id, customer_id, category_id, trigger_type) VALUES ($1, $2, $3, $4)`,
            [runId, customerId, categoryId, agentResult.decision.trigger || 'interval']
          )
        );
      } else {
        auditWrites.push(
          pool.query(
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
          )
        );
      }
    }

    if (auditWrites.length > 0) {
      await Promise.all(auditWrites);
    }
  } catch (err) {
    console.error('[DB] Failed to record relational agent run in Neon:', err.message);
  }
}
