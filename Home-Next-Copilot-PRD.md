# PRD: Home Next Copilot (AI Home Passport + Home Care Agent)

Version 1.2 | Status: Matches the published prototype (v1.2 = inference-first profile, one-tap appliance pills, seasonal-prior questions, appliance coverage, no day counts in customer text) | Audience: an AI coding agent (for example Google Antigravity) and the human reviewing it

---

## 0. How to use this document with a coding agent

1. Put this file at the root of a new project as `PRD.md`, next to `Home-Next-Copilot-Data-and-Architecture.md`.
2. Ask the agent to read both, then produce an implementation plan following Section 14. Review the plan before it writes code.
3. Build one phase at a time and run that phase's tests from Section 13.
4. Do not add anything outside Section 5. In particular no discounts, coupons, memberships, price changes, or anything written by or managed through service professionals (Section 4).
5. Keep the split: Section 8 is what the AI does, Section 9 is what plain code does.

---

## 1. Summary

Home Next Copilot is a customer-side feature in a home-services app. It does three things:

1. **AI Home Passport.** After a service, it writes a short plain-language record: what was covered, what to watch for, and what was not included. It uses only the customer's own receipt, an optional one-line note (typed or spoken), and a standard checklist for the service package.
2. **Home Care Agent.** It decides whether, when and what to suggest next, and writes one short message. It acts only inside strict rules (caps, quiet periods, blocklists, copy filters).
3. **Low-effort learning.** It learns about the home from bookings and from one-tap answers, never from a long form.

The goal is to raise the share of customers who complete another booking, in any category, within 90 days of their first (anchor) booking.

**Prototype status.** A working prototype implements everything in this document except the items listed in Section 5 under "Designed but not built".

## 2. Problem and goal

**Primary metric:** share of customers who complete another booking in any category within 90 days of the anchor booking.

**Target segment:** young working professionals (23 to 27) in rented homes, plus students.

**Hypotheses addressed (all unvalidated until survey and interview data exist; never present them as proven):**

| ID | Hypothesis | Response |
|---|---|---|
| H1 | The app does not come to mind at the moment a need arises. | A well-timed, relevant nudge based on a real trigger, plus a Home screen card. |
| H2 | The customer does not know what is due next. | The agent names one specific next service and a plain timing (a month or a season), with a reason from the customer's own history. |
| H3 | The customer has no record of the last job. | The Home Passport stores a readable record per service. |

**Goals**
- Raise the share of customers who have something genuinely due inside their 90-day window.
- Make every nudge useful and rare.
- Keep effort for the customer close to zero.

**Non-goals**
- Reducing prices or giving incentives of any kind.
- Anything that depends on professionals writing notes, or on changing how professionals are paid or managed.
- Replacing the existing problem-description or coverage-check flow already in the app.

## 3. Users

- **Primary:** renter, 23 to 27, working, books a few services a year, forgets what was done and when.
- **Secondary:** student in a rented room or shared flat, price-aware, dislikes spammy notifications.

## 4. Hard constraints and product rules

1. **Customer-side only.** No discounts, coupons, memberships, price changes, or changes to professional pay or management.
2. **No professional-authored content.** The Passport uses only the customer's receipt, the customer's note, and a standard package checklist.
3. **No unsupported claims.** Every "covered" item must trace to the receipt, the note or the checklist.
4. **Rarity.** Maximum 3 home nudges, 2 salon nudges and 4 in total per customer per rolling 90 days. These numbers are proposals to tune with data.
5. **Reactive services are never nudged.** Electrician, plumber and carpenter.
6. **Triggers must reflect real need.** Never shorten an interval or invent urgency to fit the metric.
7. **Approximate data stays approximate.** Self-reported or inferred dates are ranges, and copy must never state an exact date it does not know.
8. **No day counts in customer-facing text.** Screens and AI copy use months, weeks or seasons ("around November", "about 2 months"), never "N days". Reviewer tools (inspector, demo controls) may show raw data.
9. **Never gate on a form.** Every question is skippable, and the product works with zero answers.

## 5. Scope

### In scope (built in the prototype)
- **Home screen:** Home Next card (nudge or plain hold message), one-tap questions when needed, service grid.
- **Search screen** with a recent-service shortcut.
- **Bookings screen:** add a past service (receipt line plus optional note, typed or spoken), generate a Passport, log salon bookings.
- **Passport screen:** covered, watch, not included, next-due window as a month, reminder switch, and a row of appliance pills.
- **My home / Improve my reminders:** optional extras only (city, items, number of ACs, optional last-serviced guesses, pets, children, allergies, deep clean overdue, a move or lease change).
- **Agent and guardrails** (Sections 8 and 9), with deterministic fallbacks.
- **Reviewer panel:** demo controls (season, fast-forward by about 1.5 or 2.5 months, load sample history, reset), holdout switch, live agent inspector.
- **Salon track** built only from the customer's own booking history.
- **Appliance coverage:** AC, geyser, water purifier, kitchen chimney, washing machine, refrigerator, microwave, plus sofa or mattress, bathrooms, deep cleaning and pest control.

### Designed but not built
- Appliance age band, water type (hard or soft) and bathroom count as profile fields.
- Real push notifications, real booking, real payments (the prototype hands off with a toast).
- A backend: the prototype stores everything in the browser.
- Calendar file export (blocked in the viewer; an in-app confirmation is used).
- Salon intervals from any external source (none verified; the customer's own gap is used).

### Out of scope
- Smart-home or connected-device data (see Section 18).
- Non-home services other than salon.
- Pixel-identical copy of any existing brand's UI.

## 6. User experience

Phone frame 390 x 844 with a reviewer side panel. Bottom navigation: Home, Services (hands off to the existing app), Bookings, My home.

### Key flows
- **First visit, no history:** Home shows "Home Next: add your last service. No form needed." If a seasonal item is unknown, one Yes/No question appears (for example "Summer is near. Do you have an air conditioner?").
- **Create a Passport:** Bookings, pick a service, paste the receipt line, optionally type or speak a one-line note, tap Generate. On AI failure, show a labelled template Passport.
- **Appliance pills:** at the bottom of every Passport, "Want reminders for your other appliances too? Tap what you have at home" with `+ AC`, `+ RO Purifier`, `+ Geyser`, `+ Chimney`, `+ Washing Machine`, `+ Refrigerator`, `+ Microwave`. Pills for appliances that already have a Passport are hidden. No dates are asked.
- **After the first Passport:** one quick tap on Home, "Anything overdue?" (AC, deep clean, or nothing), skippable.
- **A nudge card** shows its trigger label, title, body, "Book again", "Yes, all fine", "Not relevant", and a "Why am I seeing this?" panel that shows the reason and trigger in plain words. A sofa or mattress nudge also asks inline "Pets, children or allergies at home?" once.
- **Learning from taps (no form):**
  - "Yes, all fine" resets that appliance's baseline to healthy as of today and starts a 60-day quiet period for that track.
  - "Not relevant" records that the customer does not have that appliance, mutes the category, and starts the quiet period.
- **Hold state:** "Nothing is due yet. Next up: AC service, around November." If nothing is upcoming: "Nothing is due right now. We will let you know when something is."

## 7. Functional requirements

### FR-1 Profile (inference-first)
- Ownership of an item is known if the customer tapped it (true), answered No or marked Not relevant (false), or has a Passport for it (inferred). Otherwise it is unknown.
- Fields kept: city, items (true, false or unknown), number of ACs, optional last-serviced guess per item, pets, children, allergies, deep clean overdue, a move or lease change with the date it was set, and the day each item was marked owned and the day each was marked healthy.
- Fields removed from the product: home type, home size, who handles repairs. They are not asked, and the agent receives "not asked".
- Last-serviced guess to approximate age: under 3 months, about 6 months, 1+ year ago, never, not sure.

### FR-2 Service history
A history function merges: Passports (receipt-based), "all fine" baselines, last-serviced guesses, "owned but date unknown" priors, "deep clean overdue", salon (own bookings), life-event and follow-on entries. Each entry carries a trigger type.

### FR-3 Home Passport (AI)
- Model input: category, receipt line, optional note (flagged as possibly spoken text with transcription errors), package checklist, items not included.
- Output: JSON per Section 10.2.
- Grounding gate: every "covered" item must match tokens from the receipt, note or checklist, or the whole result falls back to the template.
- Banned in output: price, offer, discount, membership words and any day count. Violations fall back to the template.

### FR-4 Cadence and eligibility (deterministic)
- Use the cadence table (Section 11). Eligible means: the customer owns the item (tapped or has a Passport), the category is not muted, the due window is open (within about 2 months, or within a week for salon), and the season fits for seasonal categories unless a life event or follow-on is the reason.

### FR-5 Home Care Agent (AI with tools)
- Five read-only tools (Section 8.2). It must read them before deciding. It may decide not to nudge. It sends at most one nudge.

### FR-6 Guardrails (deterministic, always applied to the agent's output)
See Section 9.

### FR-7 Voice note
- A mic button appears next to the note only when dictation is available. It starts from a tap, shows a Listening state and live text, appends the final text (max 200 characters), and stops on a second tap. Permission denial shows a short message and typing still works. With no dictation, no mic is rendered.

### FR-8 Trigger types
Every nudge carries one trigger, shown on the card and in the inspector:
1. **season:** AC before summer, geyser before winter, pest control around monsoon.
2. **overdue:** the customer said it is late or never done, or the interval has passed.
3. **life_event:** moved in (valid about 1 month) or lease ending (about 1.5 months), for deep clean.
4. **follow_on:** pest control or chimney cleaning within about 1 month of a deep clean.
5. **interval:** the normal cadence due window, or a light check on an owned item with no date.
6. **reminder:** a nudge for the same category still unanswered after about 1.5 to 2 months from the first nudge. It replaces the unanswered card (one live nudge), and is skipped after any "Yes, all fine" or "Not relevant".

### FR-9 Owned item, unknown date (seasonal prior and light check)
- **Seasonal item (AC, geyser):** if the season fits, ask a light question, for example "Planning an air conditioner service? Summer is close. Planning to get your air conditioner serviced before it hits?". Never state or imply a date.
- **Non-seasonal item (purifier, chimney, washing machine, refrigerator, microwave and so on):** after a short delay since the customer marked it (about 3 weeks, a design choice), ask "A quick check on your washing machine. Has it been serviced in the last few months? If not, it may be a good time to book."
- "Yes, all fine" on such a card resets the baseline, so the same item is not asked again soon.

### FR-10 One-tap questions (progressive profiling)
- **In-season Yes/No** for a seasonal item with unknown ownership, at most once every 2 weeks. No answers become "not owned" and are never asked again.
- **Quick tap after the first Passport:** "Anything overdue?".
- **Passport pills:** see Section 6.
- **Inline care question** on a sofa or mattress nudge. Yes sets a shorter interval (about 3 to 4 months).
- Never show a question while a live nudge card is showing.

### FR-11 Salon track
- Salon is a personal-care category, not a home item. It has no Passport and is not in the Passport service list.
- The customer logs salon bookings (or they come from booking history). With at least 2 bookings, the usual gap is the median gap between bookings. A salon nudge appears when the next visit is due within about a week or is late.
- No fixed salon interval is used. Copy is neutral and does not assume gender or looks.
- Separate cap (2) and separate quiet period from home.

### FR-12 Holdout
- A switch keeps the card hidden for holdout customers, never consumes the cap, and logs every decision as "would have sent" with its trigger.

### FR-13 Inspector (reviewer only)
- Shows each tool call and its data, each guardrail check, the decision with its trigger, and whether the copy came from the AI, a regenerated AI draft, or the rule-based template. It may show raw day counts.

## 8. AI components

All AI calls go through one helper that asks the host model (in the prototype: a quick-tier model). The first call asks the user for consent. If it is unavailable, errors, or fails a gate, use the deterministic fallback and label it.

### 8.1 Passport writer
Single prompt, JSON output. The prompt states: customer-side inputs only, grounding rule, banned words (price, offers, discounts, memberships and day counts), the note caveat, and the schema.

### 8.2 Home Care Agent
Tool-using. All tools are read-only and implemented in code:
1. `get_service_history` (entries with category, source, trigger, timing, and a prior flag)
2. `get_home_profile` (items known, pets, children, allergies, upcoming change; home type and size are "not asked")
3. `get_cadence_and_adjacency_rules` (including track and the adjusted sofa interval)
4. `get_seasonal_context` (city, simulated date, season)
5. `get_nudge_ledger` (home and salon counts, caps, quiet time left per track, muted categories)

Agent instructions: pick at most one service; explain in one sentence starting with "Because"; use the season or months, never a number of days; for "prior" entries ask lightly and never claim a date; for salon use neutral wording; hold if unsure or if a cap or quiet period applies; never use price or offer words.

### 8.3 What the AI does not do
It does not compute due dates, count nudges, apply caps, set quiet periods, check the blocklist, assign the trigger, or decide holdout. Code does.

## 9. Deterministic guardrails

Applied in this order to every decision. A failed check turns a nudge into a hold with the failing reason, or triggers one regeneration (copy checks) and then the rule-based template.

1. Schema and length (title up to 70 characters, body up to 180, reason starts with "Because").
2. Grounded in history: the category exists in the history.
3. Real trigger: the nudge carries a valid trigger that the data supports.
4. Season fits (or a real life event or follow-on is the reason).
5. Reactive blocklist.
6. Cap per track: home 3, salon 2, total 4 in any rolling 90 days.
7. Quiet period: 60 days after "Yes, all fine" or "Not relevant", per track.
8. Category not muted.
9. No day counts in customer text (title, body, reason).
10. Copy filter: no price, offer, discount, coupon, membership, free, plus words, percent signs or currency signs.
11. Holdout: if the customer is in holdout, log "would have sent" and show nothing.
12. Fallback labelling: any template is labelled as a template.

## 10. Data and schemas

Full tables and the ER diagram are in `Home-Next-Copilot-Data-and-Architecture.md`.

### 10.1 State (prototype, browser storage key `homenext_proto_v7`)
```
{
  days: number,                 // simulated time since the first booking (internal, not shown to customers)
  season: "summer" | "monsoon" | "winter" | "none",
  profile: { city, items: {item: true|false}, acs, last: {item: key}, pets, kids, allergy,
             deepOverdue, move: "none"|"in"|"out", moveDay, careAsked, ownedDay: {item: day}, saved },
  healthy: {item: day},         // "Yes, all fine" baselines
  passports: Passport[],
  salonDays: number[],          // own salon bookings
  ledger: { type, day, cat, track, trigger }[],
  suppressed: string[],
  firstNudge: {category: day},
  quickDone, quickOver, askDay, holdout, wouldHave[],
  agent: { status, decision, trace, checks, src },
  receipt, note, genSvc, gen, view, screen
}
```

### 10.2 Passport JSON
```
{ "covered": string[3..4 short], "watch": string[1..3 short, first week], "notIncluded": string[1..3 short] }
```
Each string up to 90 characters, no banned words, no day counts.

### 10.3 Agent decision JSON
```
{ "action": "nudge" | "hold",
  "title": string (max 8 words), "body": string (max 25 words, a question), "reason": string (starts with "Because"),
  "category": string (exact category from history) }
```
Code adds `trigger` (season, overdue, life_event, follow_on, interval, reminder) and `track` (home or salon).

## 11. Cadence table

The "typical" column is internal. Customer text uses the interval wording or a month.

| Category | Typical (internal) | Customer wording | Season | Basis |
|---|---|---|---|---|
| AC service | about 9 months | 6 to 12 months, before summer | summer | Sourced (brand and provider guidance) |
| Geyser service | 12 months | yearly, before winter | winter | Mostly non-Indian sources |
| Water purifier service | about 6 months | 6 to 12 months | any | Sourced (brand guidance) |
| Kitchen chimney cleaning | about 4 months | 3 to 6 months | any | Sourced (brand guidance) |
| Washing machine service | about 4 months | 3 to 6 months | any | Sourced (brand guidance) |
| Refrigerator service | about 4 months | 3 to 6 months | any | Sourced: a major home-services provider FAQ (about every 3 months, or 6 if short of time) and an appliance brand (deep clean every 3 to 4 months) |
| Microwave service | 12 months | about once a year | any | Lower confidence: one US service-company page suggests a yearly tune-up; cleaning advice is about monthly. Treat as an estimate |
| Sofa or mattress cleaning | about 6 months | 6 to 12 months (3 to 4 with pets, children or allergies) | any | Sourced (cleaning services, home media) |
| Bathroom cleaning | about 2 months | 1 to 3 months | any | Partly sourced; professional-visit interval is an estimate |
| Deep cleaning | about 9 months | 6 to 12 months | before festivals | Estimate, not sourced |
| Pest control | about 4 months | 3 to 6 months | monsoon | Provider guidance |
| Salon | the customer's own median gap | your own usual gap | any | Own history only; no external interval verified |
| Electrician, plumber, carpenter | none | reactive | none | Never nudged |

Adjacency: after deep cleaning, suggest pest control or kitchen chimney cleaning within about 1 month.

Package checklists, "not included" lists and sample receipts per service are placeholders to be confirmed against the real service catalogue. Fans, TVs and other small electricals are not covered yet.

## 12. Non-functional requirements

- Single page, no backend in the prototype. State in browser storage, wrapped in try/catch.
- Every screen works when AI is unavailable.
- Passport target under 6 seconds and agent decision under 10 seconds.
- Accessibility: touch targets of at least 44 px, AA contrast, state conveyed by text and icon, not colour alone.
- Privacy: the typed or spoken note goes only to the AI helper to write the Passport. No audio is stored. A one-line notice sits near the note field.
- No analytics or tracking in the prototype.

## 13. Acceptance criteria and tests

Run headless browser tests with the AI and dictation simulated. A human must separately try a real model and a real microphone.

**Phase 1 shell:** all screens render with no console errors; navigation works.
**Phase 2 engine:** eligibility from history and season; each of caps, quiet period, muted categories, reactive blocklist and the copy filter blocks a nudge in its own test.
**Phase 3 Passport:** valid JSON renders; an item not in receipt, note or checklist is dropped to the template; AI error gives a labelled template; a day count or price word in output gives the template.
**Phase 4 Agent:** all five tools run and appear in the inspector; a draft with price words or a day count is regenerated once, then replaced by the template; "Not relevant" mutes the category and marks it not owned; "Yes, all fine" resets the baseline and the same item is not nudged again soon; the cap and the total cap hold.
**Phase 5 Voice:** mic appears only when available; partial and final text work; the spoken note reaches the Passport prompt with the transcription hint.
**Phase 6 Triggers:** overdue fires only on real data; season fires only in season; life event expires; follow-on fires after a deep clean; reminder fires once for an unanswered nudge and is skipped after feedback.
**Phase 7 Low-effort learning:** a fresh customer sees no form; the in-season question appears once and a No is never asked again; no last-serviced question is asked anywhere in the main flow; Passport pills show all seven appliances and hide those with a Passport; a pill with no date gives the seasonal question (AC, geyser) or the light check after the delay (others); the sofa care question appears once.
**Phase 8 Salon:** one booking gives no nudge; two or more give a nudge from the customer's own gap; salon is not in the Passport service list; salon and home caps are independent and the total cap holds.
**Phase 9 Holdout and wording:** with holdout on, nothing is shown, the cap is not consumed and "would have sent" is logged; no screen the customer can reach shows the word "day" or "days" (a test scans every phone screen); the hold message names the next item and a month.

## 14. Build phases for the coding agent

1. Scaffold, state, navigation, reviewer panel.
2. Reference data: cadence table, checklists, items, seasons.
3. Engine as pure functions with unit tests (history, eligibility, triggers, caps).
4. AI helper with consent and fallback to templates.
5. Passport writer, gates and screen (with appliance pills).
6. Agent with five tools, regeneration and inspector.
7. Voice note.
8. One-tap questions and the "no form" profile; Improve my reminders page.
9. Salon track and per-track caps.
10. Holdout, wording audit (no day counts), polish and README with a demo script.

## 15. Measurement plan

- **Primary:** 90-day repeat rate, treatment versus holdout, among the target segment.
- **Guardrail metrics:** opt-out or mute rate, "Not relevant" rate, complaints, nudges per customer within the caps.
- **Diagnostic metrics:** share of customers who tap at least one appliance pill, question answer rates, Passport creation rate, nudge-to-booking conversion by trigger type, reminder conversion, share of copy that fell back to a template.
- **Design:** randomise by customer, hold out a control that sees nothing, log "would have sent" for the holdout, run at least one full 90-day window after the last enrolment, and pre-register the smallest lift worth shipping.

### 15.1 Expected impact and how we would measure it

**Claim for the submission:** Home Next is designed to raise 90-day repeat bookings for customers who have a service genuinely due or overdue in the window. The effect size is untested. The holdout experiment is how it would be measured.

**Where the effect should come from:** customers with an overdue or never-done item; short-cycle services (bathroom, chimney, washing machine, refrigerator, pest control) and follow-ons after a deep clean; season-timed services (AC before summer); salon repeaters.

**Where it will not help:** a customer who just had a long-interval service and has nothing else due. The agent should send nothing.

**The effect is roughly the product of three unknowns:** the share of customers with something due, the share who see a nudge, and the share who book because of it.

**Form-friction test (new):** compare three arms for profile learning: inference only, one-tap questions and pills (this design), and a full form. Measure completion, nudge opt-outs, and the 90-day repeat rate.

**Known limits:** inferred and self-reported data is rough; several intervals are ranges or estimates (Section 11); no lift has been measured. Do not quote a figure.

## 16. Risks and mitigations

| Risk | Mitigation |
|---|---|
| AI writes an inaccurate Passport | Grounding gate, template fallback, label "AI-written from your receipt and note". |
| Nudges feel spammy | Caps, quiet periods, mute on "Not relevant", hold is a valid answer. |
| Early nudges feel invented | Real trigger required, no shortened intervals, plain wording about what we do not know. |
| Low pill and question response | One tap, no dates, ask in context, never gate. Measure and cut questions that do not change a nudge. |
| Intervals wrong for some homes | Ranges, recorded basis, tune with booking data. |
| Salon crowds out home nudges | Separate caps and quiet periods, total cap. |
| Salon gain is not incremental | Holdout and a separate salon readout. |
| Voice unsupported or inaccurate | Mic only when supported, typing always works, model told the text may contain errors. |
| Privacy of notes | Notice near the field, no audio stored, used only to write the Passport. |
| Hypotheses are false | Treat as unvalidated until survey and interviews are done. |

## 17. Open questions

1. Real service catalogue: exact checklists and "not included" lists.
2. Real intervals from booking data (bathroom, deep cleaning, geyser, microwave, salon).
3. Whether the existing app already sends salon or other messages that must count toward the caps.
4. Where nudges appear in the real app (Home card only, or also push), and the consent design for push.
5. Is about 3 weeks the right delay for a light check on a non-seasonal appliance with no date?
6. Should pill taps be limited per week to avoid accidental taps?
7. How long to keep Passports, and what happens when the customer moves home (a portable Passport is an idea worth testing).

## 18. Later (not in the MVP): smart-home data

Connected-device signals (runtime hours, filter life) would be a strong, form-free way to time reminders. It stays customer-side because it is the customer's own device and consent, but it is deferred: renters aged 23 to 27 seldom own smart appliances, brand integrations differ and are partnerships, and I have not verified which brands expose maintenance data. A realistic path: infer from bookings now, then deliver reminders through an assistant the customer already linked, then opt-in device data for one or two brands if demand appears.

## 19. Prompt starter to paste into the coding agent

> Read PRD.md and Home-Next-Copilot-Data-and-Architecture.md fully. Do not write code yet. Produce a step-by-step implementation plan following Section 14, list the files you will create, and list any assumptions or questions. Respect Section 4 (hard constraints and product rules) and keep the split between AI work (Section 8) and deterministic code (Section 9). After I approve the plan, build Phase 1 only, then run its acceptance tests and report results.
