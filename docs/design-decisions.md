# Design Decisions & Trade-offs

## 1. Browser-only app, no backend or database (biggest trade-off)
This machine has no working Node.js and no functional Python (`python` resolves only to a
non-functional Windows Store stub), so a real backend server was not buildable in the
available time. The entire app — UI, data, and logic — runs client-side in
`dashboard.html`; state (uploaded budget data, narrative drafts, approvals, error logs)
lives in the browser's `localStorage`. This is the largest gap against the assessment's
technical requirements and is a tooling constraint, not a design preference — a
Node/FastAPI + Postgres/SQLite version with the same `budget_actuals` schema
(cost_centre, period, budget/actual amounts, narrative, narrative_approved, approved_by)
was the target design and is the natural next step.

## 2. Auth is a UI gate, not real security
Login checks username/password against a list embedded in `dashboard.html` (`USERS`),
readable by anyone who views page source. This satisfies the "basic login" interaction
but not the "session/JWT" requirement, since there's no server to issue or validate a
session. It should not protect sensitive data as-is, and would move behind a real
backend/auth provider in production.

## 3. Deterministic fallback instead of hard failure
When no Anthropic API key is set, or the live call fails, narrative generation falls back
to a template-driven narrative using the same four fields (headline, drivers, risk,
action), computed from the same numbers. Chosen over a blocked/error-only state so the
workflow always produces a usable result, per reliability-over-cleverness — at the cost
of the fallback being rule-based rather than model-generated. Relatedly, the live Claude
call sends instructions and data as a single `user` message rather than a `system`+`user`
split; see `/prompts/variance-narrative-generator.md` for the recommended split.

## 4. YTD variance drives risk flagging, not the latest single month
Risk/severity thresholds (Critical ≥20%, High ≥10%, Medium ≥5%) are evaluated against
year-to-date variance %, with the 3-month forecast shown for reference only. With just
three months of seed data, a single sharp month (e.g., Legal's Mar-24 jump) would
otherwise dominate and overstate the signal. Trade-off: a real one-month structural break
would be under-weighted for one more reporting cycle before YTD catches up.

## 5. Forecast method: moving average / linear trend, not a fitted model
Budget is forecast as the moving average of historical months; actuals use a simple
least-squares linear trend — chosen for transparency and auditability over a more
sophisticated model, since Finance stakeholders need to be able to explain the number
themselves. With only 3 historical points, this extrapolates aggressively for volatile
cost centres, so it's disclosed in the narrative as a projection, not a commitment.

## What was not built, and why
No backend/DB/migrations, no `/src` separation, no `.env`-driven config, and no prompt
versioning or AI-accuracy/override eval log beyond the existing Narrative Tracking Log —
all a direct consequence of #1. Scope was redirected into making the front-end workflow
(generate → edit → approve → export) fully functional instead, since those extras were
"encouraged, not required" per the brief.
