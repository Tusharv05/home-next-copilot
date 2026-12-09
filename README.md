# Home Next Copilot (v1.2) — React JS + Neon PostgreSQL + Google Gemini

Prototype implementation of **Home Next Copilot** (AI Home Passport + Home Care Agent) built from:
- `Home-Next-Copilot-PRD.md` (v1.2)
- `Home-Next-Copilot-Data-and-Architecture.md` (Part A prototype + Part B Postgres schema)
- `stitch_home_next_mobile_app/` (design tokens `#6E42E5` / `#EFEAFE` / `#FEF3C7`, Inter typography, Material Symbols Outlined)

## Architecture

- **`client/`** — React JS (Vite + Tailwind CSS) 390×844 mobile app shell + Reviewer Side Panel & Live Agent Inspector.
- **`server/`** — Node.js + Express backend:
  - **PostgreSQL on Neon** (`server/src/db/schema.sql`, `migrate.js`, `index.js`) implementing all 23 relational tables from Part B (`customer`, `home_profile`, `home_item`, `booking`, `receipt`, `booking_note`, `passport`, `passport_item`, `cadence_rule`, `adjacency_rule`, `package_checklist_item`, `season_context`, `agent_run`, `tool_call`, `guardrail_check`, `nudge`, `nudge_feedback`, `suppression`, `profile_prompt`, `life_event`, `experiment_assignment`, `would_have_sent`, `prototype_session`).
  - **Deterministic Engine & 12 Guardrails** (`server/src/engine/`): cadence table, reactive blocklist (Electrician, Plumber, Carpenter), rolling 90-day per-track caps (home 3 / salon 2 / total 4), 60-day quiet periods, grounding gate, copy filter (no price/offer/discount/membership words), and no day counts in customer-facing text.
  - **Google Gemini API** (`server/src/ai/gemini.js`): Passport Writer (strict JSON + grounding gate + template fallback) and Tool-Using Home Care Agent (5 read-only tools + 1x regeneration on copy check failure + deterministic template fallback).

## Setup & Run

1. **Connect Neon PostgreSQL**:
   - Create a free project at https://console.neon.tech and copy your connection string.
   - Paste it into `server/.env`:
     ```env
     DATABASE_URL=postgresql://<user>:<password>@<endpoint>.neon.tech/neondb?sslmode=require
     ```
   - Run the schema migration & reference seed:
     ```bash
     npm run db:migrate
     ```
   *(If `DATABASE_URL` is left empty, the server automatically runs with a local JSON fallback until you add your Neon URL.)*

2. **Start Backend & Frontend**:
   - Terminal 1 (API on `http://localhost:3001`):
     ```bash
     npm run dev:server
     ```
   - Terminal 2 (React UI on `http://localhost:5173`):
     ```bash
     npm run dev:client
     ```

3. **Run Unit Tests**:
   ```bash
   npm test
   ```

## Demo Script (Reviewer Panel)

1. **Fresh customer**: Notice no form is shown. In `Pre-summer`, one Yes/No question appears ("Summer is near. Do you have an air conditioner?").
2. **Create an AI Home Passport**: Go to **Bookings**, pick `AC service`, keep or edit the receipt line, optionally type or speak a note (mic appears if browser supports Web Speech API), and tap **Generate Home Passport**.
3. **One-tap Appliance Pills**: On the Passport screen, tap `+ Washing Machine` or `+ RO Purifier` (notice `AC` is hidden since it already has a Passport).
4. **Fast-forward & Inspect**: In the Reviewer Panel, click **Fast-forward ~1.5 mo (+45d)** or **Load sample history** and inspect the 5 read-only tool calls, all 12 guardrail checks, trigger type, and source (`ai`, `ai_regenerated`, or `template`).
5. **Holdout & Caps**: Toggle **Holdout control arm** to see cards hidden while `would-have-sent` logs are recorded without consuming caps.
