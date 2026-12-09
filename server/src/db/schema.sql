-- Home Next Copilot v1.2 — Neon PostgreSQL Schema (Part B Production + Prototype Session)
-- Matches Home-Next-Copilot-Data-and-Architecture.md

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Reference tables
CREATE TABLE IF NOT EXISTS service_category (
  category_id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT UNIQUE NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('periodic', 'reactive')),
  is_home_item BOOLEAN NOT NULL DEFAULT TRUE,
  track TEXT NOT NULL DEFAULT 'home' CHECK (track IN ('home', 'salon'))
);

CREATE TABLE IF NOT EXISTS cadence_rule (
  category_id INT PRIMARY KEY REFERENCES service_category(category_id) ON DELETE CASCADE,
  typical_days INT,
  interval_text TEXT NOT NULL,
  season_hint TEXT NOT NULL DEFAULT 'any',
  basis TEXT NOT NULL,
  short_cycle BOOLEAN NOT NULL DEFAULT FALSE,
  uses_customer_history BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS adjacency_rule (
  rule_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  after_category_id INT NOT NULL REFERENCES service_category(category_id) ON DELETE CASCADE,
  suggest_category_id INT NOT NULL REFERENCES service_category(category_id) ON DELETE CASCADE,
  within_days INT NOT NULL DEFAULT 30,
  UNIQUE (after_category_id, suggest_category_id)
);

CREATE TABLE IF NOT EXISTS package_checklist_item (
  checklist_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id INT NOT NULL REFERENCES service_category(category_id) ON DELETE CASCADE,
  package_name TEXT NOT NULL DEFAULT 'Standard',
  kind TEXT NOT NULL CHECK (kind IN ('steps', 'not_included', 'watch')),
  text TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS season_context (
  season TEXT PRIMARY KEY CHECK (season IN ('summer', 'monsoon', 'winter', 'none')),
  start_month INT NOT NULL,
  end_month INT NOT NULL,
  city_region TEXT NOT NULL DEFAULT 'IN'
);

-- 2. Customer & inference-first profile
CREATE TABLE IF NOT EXISTS customer (
  customer_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_key TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL DEFAULT 'Aarav',
  city TEXT NOT NULL DEFAULT 'Pune',
  age_band INT,
  segment TEXT DEFAULT 'working_professional' CHECK (segment IN ('working_professional', 'student', 'other')),
  anchor_booking_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS home_profile (
  profile_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID UNIQUE NOT NULL REFERENCES customer(customer_id) ON DELETE CASCADE,
  num_acs INT NOT NULL DEFAULT 1,
  pets BOOLEAN NOT NULL DEFAULT FALSE,
  children BOOLEAN NOT NULL DEFAULT FALSE,
  allergies BOOLEAN NOT NULL DEFAULT FALSE,
  deep_overdue BOOLEAN NOT NULL DEFAULT FALSE,
  move_in_date DATE,
  lease_end_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS home_item (
  home_item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES home_profile(profile_id) ON DELETE CASCADE,
  category_id INT NOT NULL REFERENCES service_category(category_id) ON DELETE CASCADE,
  ownership TEXT NOT NULL DEFAULT 'unknown' CHECK (ownership IN ('yes', 'no', 'unknown')),
  last_service_guess TEXT DEFAULT 'none' CHECK (last_service_guess IN ('none', 'lt3', 'm6', 'gt12', 'never')),
  last_service_days INT,
  last_service_date DATE,
  owned_since DATE,
  healthy_since DATE,
  UNIQUE (profile_id, category_id)
);

-- 3. Bookings, receipts, notes, and AI Home Passports
CREATE TABLE IF NOT EXISTS booking (
  booking_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customer(customer_id) ON DELETE CASCADE,
  category_id INT NOT NULL REFERENCES service_category(category_id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  package_name TEXT NOT NULL DEFAULT 'Standard'
);

CREATE TABLE IF NOT EXISTS receipt (
  receipt_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID UNIQUE NOT NULL REFERENCES booking(booking_id) ON DELETE CASCADE,
  line_text TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS booking_note (
  note_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID UNIQUE NOT NULL REFERENCES booking(booking_id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(text) <= 200),
  input_mode TEXT NOT NULL DEFAULT 'typed' CHECK (input_mode IN ('typed', 'voice')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS passport (
  passport_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID UNIQUE NOT NULL REFERENCES booking(booking_id) ON DELETE CASCADE,
  next_due_text TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('ai', 'template', 'sample')),
  model_version TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS passport_item (
  item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  passport_id UUID NOT NULL REFERENCES passport(passport_id) ON DELETE CASCADE,
  section TEXT NOT NULL CHECK (section IN ('covered', 'watch', 'not_included')),
  text TEXT NOT NULL CHECK (char_length(text) <= 90),
  grounded_in TEXT NOT NULL CHECK (grounded_in IN ('receipt', 'note', 'checklist'))
);

-- 4. Agent runs, tool calls, guardrails, nudges, feedback & suppressions
CREATE TABLE IF NOT EXISTS agent_run (
  run_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customer(customer_id) ON DELETE CASCADE,
  trigger TEXT NOT NULL,
  status TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('nudge', 'hold', 'none')),
  source TEXT NOT NULL CHECK (source IN ('ai', 'ai_regenerated', 'template', 'rule')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  duration_ms INT DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tool_call (
  call_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES agent_run(run_id) ON DELETE CASCADE,
  tool_name TEXT NOT NULL,
  arguments JSONB NOT NULL DEFAULT '{}'::jsonb,
  result JSONB NOT NULL DEFAULT '{}'::jsonb,
  seq INT NOT NULL
);

CREATE TABLE IF NOT EXISTS guardrail_check (
  check_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES agent_run(run_id) ON DELETE CASCADE,
  check_name TEXT NOT NULL,
  passed BOOLEAN NOT NULL,
  detail TEXT
);

CREATE TABLE IF NOT EXISTS nudge (
  nudge_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID REFERENCES agent_run(run_id) ON DELETE SET NULL,
  customer_id UUID NOT NULL REFERENCES customer(customer_id) ON DELETE CASCADE,
  category_id INT NOT NULL REFERENCES service_category(category_id) ON DELETE CASCADE,
  window_text TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  cta TEXT NOT NULL DEFAULT 'Book again',
  copy_source TEXT NOT NULL,
  track TEXT NOT NULL DEFAULT 'home' CHECK (track IN ('home', 'salon')),
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('season', 'overdue', 'life_event', 'follow_on', 'interval', 'reminder')),
  trigger_reason TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nudge_feedback (
  feedback_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nudge_id UUID NOT NULL REFERENCES nudge(nudge_id) ON DELETE CASCADE,
  value TEXT NOT NULL CHECK (value IN ('fine', 'not_relevant', 'booked', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS suppression (
  suppression_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customer(customer_id) ON DELETE CASCADE,
  category_id INT NOT NULL REFERENCES service_category(category_id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  quiet_until TIMESTAMPTZ,
  UNIQUE (customer_id, category_id)
);

-- 5. Progressive profiling, life events, experiments & holdout logs
CREATE TABLE IF NOT EXISTS profile_prompt (
  prompt_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customer(customer_id) ON DELETE CASCADE,
  field_name TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('answered', 'skipped', 'dismissed')),
  asked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS life_event (
  event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customer(customer_id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('move_in', 'lease_end', 'festival_cleaning')),
  event_date DATE NOT NULL DEFAULT CURRENT_DATE,
  source TEXT NOT NULL DEFAULT 'user' CHECK (source IN ('user', 'inferred'))
);

CREATE TABLE IF NOT EXISTS experiment_assignment (
  assignment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID UNIQUE NOT NULL REFERENCES customer(customer_id) ON DELETE CASCADE,
  experiment TEXT NOT NULL DEFAULT 'home_next_v1_2',
  arm TEXT NOT NULL DEFAULT 'treatment' CHECK (arm IN ('treatment', 'holdout')),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS would_have_sent (
  log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID REFERENCES agent_run(run_id) ON DELETE SET NULL,
  customer_id UUID NOT NULL REFERENCES customer(customer_id) ON DELETE CASCADE,
  category_id INT NOT NULL REFERENCES service_category(category_id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Prototype interactive session state (syncs simulated clock, season, inspector, etc.)
CREATE TABLE IF NOT EXISTS prototype_session (
  session_key TEXT PRIMARY KEY,
  customer_id UUID REFERENCES customer(customer_id) ON DELETE SET NULL,
  state_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prototype_session_updated_at ON prototype_session (updated_at);

-- 7. 24-hour per-session cache for agent reminder copy (avoids repeat Gemini calls on scenario switches)
CREATE TABLE IF NOT EXISTS agent_copy_cache (
  cache_key TEXT PRIMARY KEY,
  session_key TEXT NOT NULL,
  result_json JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_copy_cache_session ON agent_copy_cache (session_key);
CREATE INDEX IF NOT EXISTS idx_agent_copy_cache_expires ON agent_copy_cache (expires_at);

-- Seed reference data
INSERT INTO season_context (season, start_month, end_month, city_region) VALUES
  ('summer', 3, 5, 'IN'),
  ('monsoon', 6, 9, 'IN'),
  ('winter', 11, 2, 'IN'),
  ('none', 10, 10, 'IN')
ON CONFLICT (season) DO NOTHING;
