# Home Next Copilot: Data Tables, Architecture and ER Diagram

Companion to `Home-Next-Copilot-PRD.md`. Mermaid blocks render in GitHub, VS Code (Markdown preview with a Mermaid extension), Antigravity's preview, and https://mermaid.live.

Two levels are described:

- **Part A: Prototype (what is built now).** Single page, no backend, state in browser local storage, AI through the host's `sample` call, voice through `dictation`.
- **Part B: Production-style schema.** The relational version of the same model, for when this moves to a real backend.

Both use the same entities, so the prototype can be migrated without redesign.

**Version 1.2.** Matches the published prototype and the PRD v1.2. The prototype stores everything in the browser (Part A). Part B is the production-style design of the same model. Items marked "(designed, not built)" are in Part B only.

Key changes since v1.0: inference-first profile (no long form), one-tap appliance pills in the Passport, in-season one-tap questions, "all fine" baselines, ownership learned from taps, trigger types, per-track caps, a salon track from the customer's own bookings, a holdout switch, appliance coverage (including refrigerator and microwave), and no day counts in customer-facing text.

---

## Part A. Prototype architecture

### A1. System architecture (prototype)

```mermaid
flowchart TB
  subgraph Browser["Browser (single HTML page)"]
    UI["UI: Home, Search, Bookings, Passport (with appliance pills), My home, Improve my reminders, reviewer panel"]
    STATE["State store S<br/>(browser storage key homenext_proto_v7)"]
    HIST["History builder<br/>passports, all-fine baselines, guesses, unknown-date priors,<br/>salon gaps, life events, follow-ons"]
    ENGINE["Deterministic engine<br/>eligibility, season, cadence, trigger assignment"]
    ASK["One-tap questions<br/>in-season Yes/No, quick tap, Passport pills, sofa care"]
    GUARD["Guardrails<br/>schema, grounding, trigger, season, blocklist,<br/>per-track caps, quiet, muted, no day counts, copy filter"]
    TOOLS["Agent tools (read-only)<br/>get_service_history, get_home_profile,<br/>get_cadence_and_adjacency_rules,<br/>get_seasonal_context, get_nudge_ledger"]
    FALLBACK["Template fallbacks<br/>rule-based Passport and nudge copy"]
    HOLD["Holdout switch<br/>logs would-have-sent"]
    DATA["Static data<br/>CADENCE, ADJACENCY, STD checklists, ITEMS, SEASONS"]
  end

  subgraph Host["Host capabilities"]
    SAMPLE["sample()<br/>quick-tier model, tool use"]
    DICT["dictation()<br/>speech to text"]
  end

  UI <--> STATE
  UI --> ASK
  ASK --> STATE
  STATE --> HIST
  HIST --> ENGINE
  ENGINE --> DATA
  UI -->|"Create Passport"| SAMPLE
  UI -->|"Run agent"| SAMPLE
  SAMPLE -->|"tool calls"| TOOLS
  TOOLS --> HIST
  TOOLS --> STATE
  SAMPLE -->|"draft JSON"| GUARD
  ENGINE -->|"trigger"| GUARD
  GUARD -->|"pass"| HOLD
  HOLD -->|"treatment: show card"| STATE
  HOLD -->|"holdout: log only"| STATE
  GUARD -->|"fail twice or AI error"| FALLBACK
  FALLBACK --> STATE
  UI -->|"mic tap"| DICT
  DICT -->|"partial and final text"| UI
  STATE --> UI
```

### A2. Passport creation (sequence)

```mermaid
sequenceDiagram
  actor C as Customer
  participant UI as UI
  participant D as Dictation
  participant AI as sample() model
  participant G as Grounding and wording gates
  participant S as State store

  C->>UI: Bookings: pick service, paste receipt line
  opt voice note
    C->>UI: tap mic
    UI->>D: start()
    D-->>UI: partial text, then final text
    UI->>S: save note (max 200 chars)
  end
  C->>UI: Generate Home Passport
  UI->>AI: prompt (receipt, note, checklist)
  alt AI returns valid JSON
    AI-->>UI: covered, watch, not included
    UI->>G: grounded in receipt, note or checklist? no price words? no day counts?
    G-->>UI: pass
    UI->>S: save Passport (source: AI)
  else AI error or any gate fails
    UI->>S: save template Passport (source: template)
  end
  UI-->>C: Passport with appliance pills at the bottom
  opt customer taps a pill
    C->>UI: tap + Washing Machine
    UI->>S: items[washer]=true, owned since today
    UI->>UI: run agent
  end
```

### A3. Agent run (sequence)

```mermaid
sequenceDiagram
  participant T as Trigger (time moves, season, Passport, pill or question answered, manual)
  participant UI as UI
  participant AI as sample() with tools
  participant TL as Tools
  participant E as Engine
  participant G as Guardrails
  participant S as State store
  participant I as Inspector

  T->>UI: event
  UI->>AI: agent prompt and tool list
  loop until decision
    AI->>TL: call tool
    TL-->>AI: JSON result
    TL-->>I: log call
  end
  AI-->>UI: decision JSON (nudge or hold)
  UI->>E: assign track and trigger (season, overdue, life_event, follow_on, interval, reminder)
  UI->>G: run all checks
  alt copy check fails (price word or day count)
    UI->>AI: regenerate once with the reason
    AI-->>G: second draft
    alt still fails
      G-->>S: rule-based template decision
    end
  else another check fails
    G-->>S: hold with the failing reason
  end
  alt holdout customer
    G-->>S: log would-have-sent, show nothing, cap not used
  else treatment customer
    G-->>S: save decision, add to ledger
  end
  S-->>UI: Home card, hold message (next item and month)
  S-->>I: checks and source
```

### A4. Guardrail pipeline (flow)

```mermaid
flowchart LR
  A["Draft nudge"] --> B{"Valid schema and length?"}
  B -- no --> X["Template or hold"]
  B -- yes --> C{"Grounded in history?"}
  C -- no --> N["Hold"]
  C -- yes --> D{"Real trigger?"}
  D -- no --> N
  D -- yes --> E{"Season fits or real event?"}
  E -- no --> N
  E -- yes --> F{"Reactive service?"}
  F -- yes --> N
  F -- no --> G{"Under cap for this track and total?"}
  G -- no --> N
  G -- yes --> H{"Quiet period over, not muted?"}
  H -- no --> N
  H -- yes --> I{"Price or offer words, or day counts?"}
  I -- yes --> R["Regenerate once"]
  R --> I2{"Clean now?"}
  I2 -- no --> X
  I2 -- yes --> J
  I -- no --> J{"Holdout customer?"}
  J -- yes --> W["Log would-have-sent"]
  J -- no --> OK["Show nudge"]
```

### A5. Prototype data tables (browser state)

**Root state**

| Field | Type | Meaning |
|---|---|---|
| days | integer | Simulated time since the first booking. Internal only, never shown to customers |
| season | enum | summer, monsoon, winter, none |
| profile | object | See next table |
| healthy | map item to integer | "Yes, all fine" baselines: the simulated time the customer said the item was healthy |
| passports | array | Passports created or loaded |
| salonDays | array of integer | Customer's own salon bookings |
| ledger | array | Nudges and tap events (see below) |
| suppressed | array of string | Categories marked "Not relevant" |
| firstNudge | map category to integer | When a category was first nudged (for the reminder) |
| quickDone, quickOver | boolean, string | The one-tap "Anything overdue?" state |
| askDay | integer or null | When the last in-season question was answered (limits to one per 2 weeks) |
| holdout, wouldHave | boolean, array | Holdout switch and the logged would-have-sent decisions |
| agent | object | status, decision, trace (tool calls), checks, source |
| receipt, note, genSvc, gen | string/enum | Passport creation form state |
| screen, view, showWhy, remind | misc | UI state |

**profile (inference-first)**

| Field | Type | Meaning |
|---|---|---|
| city | string | Used for season context |
| items | map item to boolean | true = has it, false = does not (No answer or Not relevant), missing = unknown |
| ownedDay | map item to integer | When the customer marked the item as owned (drives the light-check delay) |
| acs | integer | Number of air conditioners |
| last | map item to key | Optional last-serviced guess: not sure, under 3 months, about 6 months, 1+ year, never |
| pets, kids, allergy | boolean | Shorten the sofa and mattress interval |
| careAsked | boolean | The inline sofa care question has been answered |
| deepOverdue | boolean | Customer said a deep clean is overdue |
| move, moveDay | enum, integer | none, in (just moved in), out (lease ends soon), and when it was set |
| saved | boolean | The customer has given at least one answer |

Removed in v1.2 (no longer asked): home type, home size, who handles repairs. The agent receives "not asked".

**Passport**

| Field | Type | Meaning |
|---|---|---|
| id, item, name | string | Category and the appliance it belongs to |
| jobDay | integer | When the service was done (simulated) |
| done, watch, no | array of string | Covered, watch for in the first week, not included |
| src | enum | ai, template, sample |
| receipt, note | string | Customer's own inputs |

**ledger entry**

| Field | Type | Meaning |
|---|---|---|
| type | enum | nudge, ok ("Yes, all fine"), dismiss ("Not relevant") |
| day | integer | Simulated time |
| cat | string | Category |
| track | enum | home, salon |
| trigger | enum | season, overdue, life_event, follow_on, interval, reminder (nudges only) |

**history entry (computed, not stored)**

| Field | Meaning |
|---|---|
| category, source | What and where we know it from: passport (order receipt), customer said all fine, customer said approximate, customer said never serviced, customer said they own it with the date unknown (prior), customer said overdue, your own salon bookings, life event, follow-on after deep cleaning |
| days_since_service, due_in_days | Internal timing (never shown to customers) |
| usual_gap_days | Salon only |
| prior | true when ownership is known but the last service date is not |
| trigger | season, overdue, life_event, follow_on, interval |

**Static reference tables (in code)**

| Table | Columns |
|---|---|
| CADENCE | category, type (periodic or reactive), typical_days, interval wording, season_hint, item, short_cycle, track (salon only), basis (source note) |
| ADJACENCY | after_category, suggest[], within_days |
| STD (per service) | steps (package checklist), not (not included), watch, sample receipt line |
| ITEMS | AC, geyser, water purifier, kitchen chimney, washing machine, refrigerator, microwave, sofa or mattress, bathrooms |
| PILLS | AC, RO Purifier, Geyser, Chimney, Washing Machine, Refrigerator, Microwave |
| SEASONS | key, label, simulated month |
| CAP | home 3, salon 2, total 4 (rolling 90 days; proposals) |
| TRIG | trigger to customer label (Season window, Overdue, Life event, Follow-on service, Regular interval, Reminder) |

---

## Part B. Production-style schema

### B1. ER diagram

```mermaid
erDiagram
  CUSTOMER ||--o| HOME_PROFILE : has
  HOME_PROFILE ||--o{ HOME_ITEM : lists
  SERVICE_CATEGORY ||--o{ HOME_ITEM : "relates to"
  CUSTOMER ||--o{ BOOKING : makes
  SERVICE_CATEGORY ||--o{ BOOKING : "is booked as"
  BOOKING ||--o| BOOKING_NOTE : "may have"
  BOOKING ||--o| RECEIPT : has
  BOOKING ||--o| PASSPORT : produces
  SERVICE_CATEGORY ||--o{ PACKAGE_CHECKLIST_ITEM : defines
  PASSPORT ||--o{ PASSPORT_ITEM : contains
  SERVICE_CATEGORY ||--|| CADENCE_RULE : "follows"
  SERVICE_CATEGORY ||--o{ ADJACENCY_RULE : "triggers"
  CUSTOMER ||--o{ AGENT_RUN : "is evaluated by"
  AGENT_RUN ||--o{ TOOL_CALL : logs
  AGENT_RUN ||--o{ GUARDRAIL_CHECK : records
  AGENT_RUN ||--o| NUDGE : "may create"
  SERVICE_CATEGORY ||--o{ NUDGE : "is suggested in"
  NUDGE ||--o{ NUDGE_FEEDBACK : receives
  CUSTOMER ||--o{ SUPPRESSION : sets
  SERVICE_CATEGORY ||--o{ SUPPRESSION : "is muted by"
  SEASON_CONTEXT ||--o{ CADENCE_RULE : "adjusts"
  CUSTOMER ||--o{ PROFILE_PROMPT : "is asked"
  CUSTOMER ||--o{ LIFE_EVENT : "has"
  CUSTOMER ||--o| EXPERIMENT_ASSIGNMENT : "is assigned"
  AGENT_RUN ||--o| WOULD_HAVE_SENT : "logs for holdout"

  CUSTOMER {
    uuid customer_id PK
    string city
    int age_band
    string segment
    timestamp anchor_booking_at
    timestamp created_at
  }
  HOME_PROFILE {
    uuid profile_id PK
    uuid customer_id FK
    string home_type
    int bhk
    int num_acs
    boolean repair_ready
    boolean pets
    boolean children
    boolean allergies
    int num_bathrooms
    string water_type
    date move_in_date
    date lease_end_date
    timestamp updated_at
  }
  HOME_ITEM {
    uuid home_item_id PK
    uuid profile_id FK
    int category_id FK
    string last_service_guess
    int last_service_days
    date last_service_date
    string age_band
    string ownership
    date owned_since
    date healthy_since
  }
  SERVICE_CATEGORY {
    int category_id PK
    string name
    string kind
    boolean is_home_item
    string track
  }
  BOOKING {
    uuid booking_id PK
    uuid customer_id FK
    int category_id FK
    timestamp completed_at
    string package_name
  }
  RECEIPT {
    uuid receipt_id PK
    uuid booking_id FK
    string line_text
  }
  BOOKING_NOTE {
    uuid note_id PK
    uuid booking_id FK
    string text
    string input_mode
    timestamp created_at
  }
  PACKAGE_CHECKLIST_ITEM {
    uuid checklist_id PK
    int category_id FK
    string package_name
    string kind
    string text
    int sort_order
  }
  PASSPORT {
    uuid passport_id PK
    uuid booking_id FK
    string next_due_text
    string source
    string model_version
    timestamp created_at
  }
  PASSPORT_ITEM {
    uuid item_id PK
    uuid passport_id FK
    string section
    string text
    string grounded_in
  }
  CADENCE_RULE {
    int category_id PK
    int typical_days
    string interval_text
    string season_hint
    string basis
    boolean short_cycle
    boolean uses_customer_history
  }
  ADJACENCY_RULE {
    uuid rule_id PK
    int after_category_id FK
    int suggest_category_id FK
    int within_days
  }
  SEASON_CONTEXT {
    string season PK
    int start_month
    int end_month
    string city_region
  }
  AGENT_RUN {
    uuid run_id PK
    uuid customer_id FK
    string trigger
    string status
    string decision
    string source
    timestamp started_at
    int duration_ms
  }
  TOOL_CALL {
    uuid call_id PK
    uuid run_id FK
    string tool_name
    json arguments
    json result
    int seq
  }
  GUARDRAIL_CHECK {
    uuid check_id PK
    uuid run_id FK
    string check_name
    boolean passed
    string detail
  }
  NUDGE {
    uuid nudge_id PK
    uuid run_id FK
    uuid customer_id FK
    int category_id FK
    string window_text
    string title
    string body
    string cta
    string copy_source
    string track
    string trigger_type
    string trigger_reason
    timestamp sent_at
  }
  NUDGE_FEEDBACK {
    uuid feedback_id PK
    uuid nudge_id FK
    string value
    timestamp created_at
  }
  SUPPRESSION {
    uuid suppression_id PK
    uuid customer_id FK
    int category_id FK
    string reason
    timestamp quiet_until
  }
  PROFILE_PROMPT {
    uuid prompt_id PK
    uuid customer_id FK
    string field_name
    string outcome
    timestamp asked_at
  }
  LIFE_EVENT {
    uuid event_id PK
    uuid customer_id FK
    string event_type
    date event_date
    string source
  }
  EXPERIMENT_ASSIGNMENT {
    uuid assignment_id PK
    uuid customer_id FK
    string experiment
    string arm
    timestamp assigned_at
  }
  WOULD_HAVE_SENT {
    uuid log_id PK
    uuid run_id FK
    int category_id FK
    string trigger_type
    timestamp logged_at
  }
```

### B2. Table definitions

**customer**

| Column | Type | Constraints | Notes |
|---|---|---|---|
| customer_id | uuid | PK | |
| city | text | not null | |
| age_band | int | | For segment analysis, not for targeting copy |
| segment | text | | working_professional, student, other |
| anchor_booking_at | timestamptz | | First booking that starts the 90-day window |
| created_at | timestamptz | default now() | |

**home_profile** (one per customer)

| Column | Type | Constraints |
|---|---|---|
| profile_id | uuid | PK |
| customer_id | uuid | FK to customer, unique |
| home_type | text | check in (rented, owned) |
| bhk | int | |
| num_acs | int | default 0 |
| repair_ready | boolean | default false |
| updated_at | timestamptz | |

**service_category** (reference)

| Column | Type | Notes |
|---|---|---|
| category_id | int PK | |
| name | text unique | For example AC service, Pest control |
| kind | text | periodic or reactive |
| is_home_item | boolean | False for salon and similar |

**home_item**

| Column | Type | Notes |
|---|---|---|
| home_item_id | uuid PK | |
| profile_id | uuid FK | |
| category_id | int FK | Unique with profile_id |
| last_service_guess | text | none, lt3, m6, gt12, never |
| last_service_days | int | Derived: 60, 180, 400, or null |

**booking**

| Column | Type | Notes |
|---|---|---|
| booking_id | uuid PK | |
| customer_id | uuid FK | |
| category_id | int FK | |
| completed_at | timestamptz | Only completed bookings count |
| package_name | text | Selects the checklist |

**receipt**: receipt_id PK, booking_id FK unique, line_text (the customer's receipt line, used for grounding).

**booking_note**: note_id PK, booking_id FK unique, text (max 200), input_mode (typed or voice), created_at. No audio is stored.

**package_checklist_item**: checklist_id PK, category_id FK, package_name, kind (steps, not_included, watch), text, sort_order.

**passport**: passport_id PK, booking_id FK unique, next_due_text, source (ai, template), model_version (null for template), created_at.

**passport_item**: item_id PK, passport_id FK, section (covered, watch, not_included), text, grounded_in (receipt, note, checklist). A covered item with no grounded_in is not allowed.

**cadence_rule**: category_id PK and FK, typical_days, interval_text, season_hint, basis (source note, for example "sourced" or "estimate"), short_cycle.

**adjacency_rule**: rule_id PK, after_category_id FK, suggest_category_id FK, within_days.

**season_context**: season PK, start_month, end_month, city_region.

**agent_run**: run_id PK, customer_id FK, trigger (days, season, passport, manual), status, decision (nudge or none), source (ai, ai_regenerated, template), started_at, duration_ms.

**tool_call**: call_id PK, run_id FK, tool_name, arguments (json), result (json), seq.

**guardrail_check**: check_id PK, run_id FK, check_name, passed, detail. Check names: schema, reactive_blocklist, suppression, quiet_period, cap_90d, eligibility, copy_filter, grounding.

**nudge**: nudge_id PK, run_id FK, customer_id FK, category_id FK, window_text, title, body, cta, copy_source, sent_at.

**nudge_feedback**: feedback_id PK, nudge_id FK, value (fine, not_relevant, booked, dismissed), created_at.

**suppression**: suppression_id PK, customer_id FK, category_id FK, reason, quiet_until (null means muted until changed). Unique on (customer_id, category_id).

### B2b. v1.1 additions

**Changes to existing tables**

| Table | Change |
|---|---|
| home_profile | Add pets, children, allergies (boolean), move_in_date, lease_end_date (nullable). num_bathrooms and water_type are designed, not built. home_type and bhk are no longer asked and can be dropped |
| home_item | Add ownership (yes, no, unknown), owned_since (date, drives the light-check delay), healthy_since (date, set by "Yes, all fine", resets the baseline), last_service_date (nullable, approximate) and age_band (designed, not built) |
| service_category | Add track (home or salon). Salon has is_home_item = false |
| cadence_rule | Add uses_customer_history (boolean). True for salon, meaning timing comes from the customer's own booking gaps and typical_days is null |
| nudge | Add track, trigger_type (season, overdue, life_event, follow_on, interval, reminder) and trigger_reason (the one-line reason that matches the trigger) |
| suppression | Unchanged, but applies per category across tracks |

**New tables**

| Table | Columns | Purpose |
|---|---|---|
| profile_prompt | prompt_id PK, customer_id FK, field_name, outcome (answered, skipped, dismissed), asked_at | Limits asking to 2 questions per sitting and one sitting per week, and measures completion |
| life_event | event_id PK, customer_id FK, event_type (move_in, lease_end, festival_cleaning), event_date, source (user, inferred) | Drives the life-event trigger |
| experiment_assignment | assignment_id PK, customer_id FK, experiment, arm (treatment, holdout), assigned_at | Randomisation at customer level |
| would_have_sent | log_id PK, run_id FK, category_id FK, trigger_type, logged_at | For holdout customers: decisions the agent would have sent, for analysis only |

**Cap configuration (proposals, tune with data)**

| Track | Max nudges | Window |
|---|---|---|
| home | 3 (the 45 to 60 day reminder counts here) | rolling 90 days |
| salon | 2 | rolling 90 days |
| total | 4 | rolling 90 days |

### B3. Key queries

Nudge cap per track (used by the guardrail; home 3, salon 2, total 4 are proposals):

```sql
SELECT
  count(*) FILTER (WHERE track = 'home')  < 3 AS home_under_cap,
  count(*) FILTER (WHERE track = 'salon') < 2 AS salon_under_cap,
  count(*)                                < 4 AS total_under_cap
FROM nudge
WHERE customer_id = :customer_id
  AND sent_at > now() - interval '90 days';
```

Quiet period or suppression:

```sql
SELECT NOT EXISTS (
  SELECT 1 FROM suppression
  WHERE customer_id = :customer_id
    AND category_id = :category_id
    AND (quiet_until IS NULL OR quiet_until > now())
) AS allowed;
```

Last service per category (used by the history tool):

```sql
SELECT category_id, max(completed_at) AS last_done
FROM booking
WHERE customer_id = :customer_id
GROUP BY category_id;
```

Primary metric, 90-day repeat:

```sql
SELECT
  avg((EXISTS (
    SELECT 1 FROM booking b2
    WHERE b2.customer_id = c.customer_id
      AND b2.completed_at > c.anchor_booking_at
      AND b2.completed_at <= c.anchor_booking_at + interval '90 days'
  ))::int) AS repeat_rate_90d
FROM customer c;
```

Salon timing from the customer's own history (needs at least 2 bookings):

```sql
WITH s AS (
  SELECT b.completed_at,
         b.completed_at - lag(b.completed_at) OVER (ORDER BY b.completed_at) AS gap
  FROM booking b
  JOIN service_category c USING (category_id)
  WHERE b.customer_id = :customer_id AND c.track = 'salon'
)
SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY gap) AS median_gap,
       count(*) FILTER (WHERE gap IS NOT NULL) AS gaps_available
FROM s;
-- Nudge only if gaps_available >= 1 (that is, at least 2 salon bookings).
```

Primary metric by experiment arm (intention-to-treat), with the eligible split:

```sql
SELECT e.arm,
       avg((EXISTS (
         SELECT 1 FROM booking b2
         WHERE b2.customer_id = c.customer_id
           AND b2.completed_at > c.anchor_booking_at
           AND b2.completed_at <= c.anchor_booking_at + interval '90 days'
       ))::int) AS repeat_rate_90d,
       count(*) AS customers
FROM customer c
JOIN experiment_assignment e USING (customer_id)
WHERE e.experiment = 'home_next_v1_1'
GROUP BY e.arm;
-- Repeat with a filter on customers who had a due or overdue item at anchor time
-- (from the holdout's would_have_sent log for the holdout arm).
```

### B4. Production architecture

```mermaid
flowchart TB
  subgraph Client["Mobile app or web"]
    APP["Home Next UI<br/>card, Passport, profile, note with mic"]
    STT["On-device or browser speech to text"]
  end

  subgraph Backend["Backend services"]
    API["API gateway"]
    PS["Passport service"]
    AG["Agent service"]
    GR["Guardrail service (pure code, no AI)<br/>per-track caps, trigger check, holdout check"]
    SCH["Scheduler and trigger engine<br/>season, overdue, life event, follow-on, 45 to 60 day reminder"]
    PP["Profile prompt service<br/>quick profile, 2 questions per sitting"]
    EXP["Experiment service<br/>treatment and holdout assignment"]
    NS["Notification service<br/>in-app card, optional push"]
  end

  subgraph AIlayer["AI layer"]
    LLM["LLM API<br/>Passport writer and agent"]
  end

  subgraph Stores["Data stores"]
    DB[("Postgres<br/>tables in B2")]
    EV[("Event log<br/>nudges, feedback, runs")]
    CFG[("Config<br/>cadence, checklists, rules")]
  end

  APP --> API
  STT --> APP
  API --> PS
  API --> PP
  API --> AG
  EXP --> GR
  PP --> DB
  SCH --> AG
  PS --> LLM
  AG --> LLM
  LLM -->|"tool calls"| AG
  AG -->|"read-only tools"| DB
  AG --> CFG
  PS --> GR
  AG --> GR
  GR --> DB
  GR --> NS
  NS --> APP
  AG --> EV
  PS --> EV
```

Rules for the production version:

1. The agent's tools are read-only. Only the guardrail service writes nudges.
2. The LLM never decides the cap, quiet period or blocklist. The guardrail service does.
3. Every run stores its tool calls and checks (tables `tool_call`, `guardrail_check`) so any nudge can be explained later.
4. Cadence rules and checklists live in config so they can be corrected without a code release.

## Part C. Migration notes from prototype to production

| Prototype | Production |
|---|---|
| Local storage `homenext_proto_v4` | Postgres tables in B2 |
| `S.profile` | `home_profile` and `home_item` |
| `S.passports` | `passport` and `passport_item` |
| `S.ledger` | `nudge`, `nudge_feedback`, `suppression` |
| `S.agent.trace` and `S.agent.checks` | `tool_call` and `guardrail_check` |
| `CADENCE`, `ADJACENCY`, `STD` in code | `cadence_rule`, `adjacency_rule`, `package_checklist_item` |
| Simulated days and season | Real dates and `season_context` by city region |
| `sample()` host call | LLM API call from the backend |
| (v1.1) Profile guesses and extra fields in local state | `home_profile`, `home_item`, `profile_prompt`, `life_event` |
| items map (true, false, missing), ownedDay, healthy | `home_item.ownership`, `owned_since`, `healthy_since` |
| Passport pills and in-season questions | Rows in `profile_prompt` (outcome answered or skipped) plus `home_item.ownership` |
| Hold message (next item and month) | Computed from `cadence_rule` and `home_item` at read time |
| (v1.1) Ledger track and trigger fields | `nudge.track`, `nudge.trigger_type`, `nudge.trigger_reason` |
| (v1.1) Caps in code | Cap configuration table and the per-track cap query |
| (v1.1) No experiment in prototype | `experiment_assignment` and `would_have_sent` |
| `dictation()` | Device or browser speech to text, text only sent to the backend |
