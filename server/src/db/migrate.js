import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { CADENCE, ADJACENCY, STD } from '../engine/referenceData.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function runMigrations(pool) {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(sql);

  // Seed service_category, cadence_rule, package_checklist_item
  const categoryIds = {};
  for (const row of CADENCE) {
    const res = await pool.query(
      `INSERT INTO service_category (slug, name, kind, is_home_item, track)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, kind = EXCLUDED.kind, is_home_item = EXCLUDED.is_home_item, track = EXCLUDED.track
       RETURNING category_id`,
      [row.id, row.category, row.type, row.track !== 'salon', row.track || 'home']
    );
    const catId = res.rows[0].category_id;
    categoryIds[row.id] = catId;

    await pool.query(
      `INSERT INTO cadence_rule (category_id, typical_days, interval_text, season_hint, basis, short_cycle, uses_customer_history)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (category_id) DO UPDATE SET
         typical_days = EXCLUDED.typical_days,
         interval_text = EXCLUDED.interval_text,
         season_hint = EXCLUDED.season_hint,
         basis = EXCLUDED.basis,
         short_cycle = EXCLUDED.short_cycle,
         uses_customer_history = EXCLUDED.uses_customer_history`,
      [
        catId,
        row.typical_days ?? null,
        row.interval_text,
        row.season_hint || 'any',
        row.basis,
        Boolean(row.short_cycle),
        Boolean(row.uses_customer_history)
      ]
    );

    const std = STD[row.category];
    if (std) {
      const existing = await pool.query(
        'SELECT count(*)::int AS c FROM package_checklist_item WHERE category_id = $1',
        [catId]
      );
      if (existing.rows[0].c === 0) {
        let idx = 0;
        for (const text of std.steps) {
          await pool.query(
            `INSERT INTO package_checklist_item (category_id, package_name, kind, text, sort_order) VALUES ($1, 'Standard', 'steps', $2, $3)`,
            [catId, text, idx++]
          );
        }
        idx = 0;
        for (const text of std.watch) {
          await pool.query(
            `INSERT INTO package_checklist_item (category_id, package_name, kind, text, sort_order) VALUES ($1, 'Standard', 'watch', $2, $3)`,
            [catId, text, idx++]
          );
        }
        idx = 0;
        for (const text of std.not) {
          await pool.query(
            `INSERT INTO package_checklist_item (category_id, package_name, kind, text, sort_order) VALUES ($1, 'Standard', 'not_included', $2, $3)`,
            [catId, text, idx++]
          );
        }
      }
    }
  }

  for (const adj of ADJACENCY) {
    const afterId = categoryIds[adj.after_id];
    if (!afterId) continue;
    for (const suggestIdKey of adj.suggest_ids) {
      const suggestId = categoryIds[suggestIdKey];
      if (!suggestId) continue;
      await pool.query(
        `INSERT INTO adjacency_rule (after_category_id, suggest_category_id, within_days)
         VALUES ($1, $2, $3)
         ON CONFLICT (after_category_id, suggest_category_id) DO NOTHING`,
        [afterId, suggestId, adj.within_days]
      );
    }
  }

  return categoryIds;
}

if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  if (!process.env.DATABASE_URL) {
    console.error('Missing DATABASE_URL in server/.env. Paste your Neon PostgreSQL connection string and re-run.');
    process.exit(1);
  }
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  runMigrations(pool)
    .then(() => {
      console.log('Neon PostgreSQL schema migrated and seeded successfully.');
      return pool.end();
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
