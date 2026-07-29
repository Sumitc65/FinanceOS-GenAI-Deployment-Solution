# Design Decisions & Trade-offs

## 1. Browser-only app, no backend or database (biggest trade-off)
This machine has no working Node.js and no functional Python (`python` resolves only to a
non-functional Windows Store stub), so a real backend server was not buildable in the
available time. The entire app — UI, data, and logic — runs client-side in
`dashboard.html`. There is no REST/GraphQL API and no relational database with migrations;
state (uploaded budget data, narrative drafts, approvals, error logs) lives in the
browser's `localStorage`, scoped to one machine/browser. This is the single largest gap
against the assessment's technical requirements, and it is a tooling constraint, not a
design preference — a Node/FastAPI + Postgres/SQLite version with the same
`budget_actuals` schema (cost_centre, period, budget/actual amounts, narrative,
narrative_approved, approved_by) is the natural next step and was the target design.

## 2. Auth is a UI gate, not real security
Login checks username/password against a list embedded in the file (`USERS` in
`dashboard.html`), which is readable by anyone who views page source. This satisfies the
"basic login" *interaction* but not the "session/JWT" requirement, since there is no
server to issue or validate a session. It should not be relied on to protect sensitive
data, and would move behind a real backend/auth provider in a production version.

## 3. LLM call is a single user message, not system+user
`callClaudeNarrative()` sends one `role:"user"` message containing both the analyst-role
instructions and the data payload, rather than splitting role/context into a `system`
message and the variable data into `user` (see `/prompts/variance-narrative-generator.md`
for the recommended split). Functionally equivalent for a single-shot call, but the split
would separate stable instructions from per-request data and match the intended pattern.

## 4. Deterministic fallback instead of hard failure
When no Anthropic API key is set, or the live call fails (timeout/rate limit/network),
narrative generation falls back to `simulatedNarrative()` — a template-driven narrative
using the same four fields (headline, drivers, risk, action) computed from the same
underlying numbers. This was chosen over a blocked/error-only state so the demo and the
"generate narrative" workflow always produce a usable result, per the reliability-over-
cleverness principle, at the cost of the fallback being rule-based rather than model-
generated.

## 5. YTD variance drives risk flagging, not the latest single month
Risk/severity thresholds (Critical ≥20%, High ≥10%, Medium ≥5%) are evaluated against
year-to-date variance %, with the 3-month forecast shown for reference only. With just
three months of seed data, a single sharp month (e.g., Legal's Mar-24 jump) would
otherwise dominate and overstate the signal. The trade-off: a real one-month structural
break would be under-weighted for one more reporting cycle before YTD catches up.

## 6. Forecast method: moving average / linear trend, not a fitted model
Budget is forecast as the moving average of historical months; actuals use a simple
least-squares linear trend. This was chosen for transparency and auditability over a more
sophisticated model, since Finance stakeholders need to be able to explain the forecast
number themselves. With only 3 historical points, this extrapolates aggressively for
volatile cost centres — disclosed in the narrative as a projection, not a commitment.

## What was not built, and why
- No backend/DB/migrations, no `/src` separation, no `.env`-driven config — all a direct
  consequence of #1 above; scope was redirected into making the front-end workflow
  (generate → edit → approve → export) fully functional instead.
- No prompt versioning or AI-accuracy/override eval log beyond the existing Narrative
  Tracking Log (which does capture AI-accepted vs. manually-edited narratives) — these
  were "encouraged, not required" per the brief and were deprioritized in favor of the
  core Process 2 workflow and the PowerPoint export.
