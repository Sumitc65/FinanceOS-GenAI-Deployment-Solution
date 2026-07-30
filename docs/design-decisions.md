# Design Decisions & Trade-offs

## 1. Backend/DB added as a thin proxy, not a second brain — and it's untested
This dev machine has no Node.js/Python, so the prototype ran entirely client-side. A
minimal Node/Express + SQLite backend (`/src/server`) was added afterward, committed
without ever being executed — there's still no local runtime to test it. It uses `sql.js`
(WASM SQLite, zero native compilation) to minimize install risk on an unknown machine, and
`dashboard.html` tries it first but falls back silently to the original client-only
behavior if it's absent — so the already-demoed flow can't be broken by untested code. The
backend does **not** reimplement the client's forecast math: the client already computes
correct numbers from a dataset that isn't fixed (CSV upload replaces it, client-only), so a
server-side copy would risk drifting from what's on screen. The server only proxies the
LLM call and persists narratives/approvals.

## 2. Auth is now backend-issued JWT, with the old client check as fallback
`/src/server` has a real `users` table (bcrypt-hashed passwords) and issues a JWT on
login, using the same 4 demo accounts as before. `dashboard.html` tries this first; if the
backend is down, it falls through to the original plaintext `USERS`-array check — still
genuinely insecure (readable via page source) and now explicitly a fallback, not the
primary auth mechanism.

## 3. Deterministic fallback instead of hard failure; real system+user split, server-side
Narrative generation always resolves to a usable result: backend → live Claude with a
proper `system`+`user` split (in `src/server/routes/narratives.routes.js`, per
`/prompts/variance-narrative-generator.md`) → server-side deterministic fallback →
client-side live Claude → client-side deterministic fallback. Every failure mode (no
key, network error, timeout) resolves to a template narrative rather than an error state,
per reliability-over-cleverness.

## 4. YTD variance drives risk flagging, not the latest single month
Risk thresholds (Critical ≥20%, High ≥10%, Medium ≥5%) are evaluated against
year-to-date variance %, with the 3-month forecast shown for reference only. With just
three months of seed data, a single sharp month (e.g., Legal's Mar-24 jump) would
otherwise dominate and overstate the signal. Trade-off: a real structural break gets
under-weighted for one more cycle before YTD catches up.

## 5. Forecast method: moving average / linear trend, not a fitted model
Budget is forecast as the moving average of historical months; actuals use a simple
least-squares linear trend — chosen for transparency over a more sophisticated model,
since Finance stakeholders need to explain the number themselves. With only 3 historical
points, this extrapolates aggressively for volatile cost centres, so it's disclosed as a
projection, not a commitment.

## What was not built, and why
`GET /api/budget-actuals` and `GET /api/narratives` are real endpoints over the DB but
aren't wired into the UI — the dashboard keeps reading local state, since rewiring would
mean async rendering and a second source of truth for CSV-uploaded data. No CSV-upload
sync to the backend, and no prompt versioning/eval log beyond the existing Narrative
Tracking Log — both deprioritized in favor of a working, demoable core workflow (generate
→ edit → approve → export) within the available time and tooling.
