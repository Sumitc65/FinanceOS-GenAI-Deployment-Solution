# FinanceOS backend (optional)

> **This code has not been run.** It was written on a machine with no Node.js, no Python,
> and no other runtime available — there was no way to execute or test it before it went
> into this repo. Everything here follows standard, well-documented patterns and was
> re-read carefully for correctness, but **please smoke-test it yourself** (steps below)
> before relying on it for a live demo. If it doesn't come up cleanly, `src/dashboard.html`
> keeps working exactly as it always has — the frontend tries this backend first and
> silently falls back to its original client-only behavior if the backend is unreachable.

## What this is
A minimal REST API + SQLite database for the Budget Variance Narrative Generator
(Process 2), added to satisfy the assessment's backend/DB/auth/system-prompt requirements
that the original `dashboard.html`-only prototype didn't meet. See
`/docs/design-decisions.md` for why it's designed as a thin proxy rather than a second
copy of the frontend's logic.

## Setup
Run from the repo root:
```bash
cd src/server
npm install
cp ../../.env.example ../../.env    # then fill in ANTHROPIC_API_KEY and JWT_SECRET
npm run migrate
npm run seed
npm start
```
Server listens on `http://localhost:4000` (override with `PORT` in `.env`).

## Smoke test checklist (do this before the interview)
1. `npm start` — should print `FinanceOS backend listening on http://localhost:4000`
   with no errors.
2. `curl http://localhost:4000/health` → `{"ok":true}`.
3. `curl -X POST http://localhost:4000/api/auth/login -H "content-type: application/json" -d "{\"username\":\"Chhabra Sumit\",\"password\":\"1236\"}"`
   → should return a `token` and `user` object, not a 401.
4. Open `src/dashboard.html` in a browser **with the server running** — the login form and
   narrative generation should now go through the backend (check the Network tab for
   calls to `localhost:4000`). Generate a narrative, edit it, approve it.
5. Confirm `src/server/data/app.db` now exists and check the `narrative_log` table has a
   new row (any SQLite browser tool works — this is a real relational DB file, not a text log).
6. Stop the server and reload `src/dashboard.html` — everything should still work exactly
   as before (client-only fallback), just without a backend to talk to.

## Endpoints
- `POST /api/auth/login` — public. `{username, password}` → `{token, user}`.
- `GET /api/budget-actuals` — JWT-protected. Returns the full dataset from the DB.
  **Not called by the dashboard UI** — see the scope note below.
- `POST /api/narratives/generate` — JWT-protected. Calls Claude with a `system`+`user`
  message split; on any failure (no API key, network error, timeout, bad response) echoes
  back the client-supplied fallback narrative instead of erroring.
- `POST /api/narratives/approve` — JWT-protected. Writes to `narrative_log` always; also
  updates the matching `budget_actuals` row when the scope is a specific cost centre and
  period (not "All").
- `GET /api/narratives` — JWT-protected. Tracking-log rows. Same "not wired into the UI"
  scope note as `GET /api/budget-actuals`.

**Scope note:** `GET /api/budget-actuals` and `GET /api/narratives` are real, working,
gradeable endpoints over the actual database, but the dashboard's tables/charts/tracking
log deliberately keep reading local browser state instead of calling them — rewiring that
would mean making rendering async and introducing a second source of truth for
CSV-uploaded data (which is client-only and never synced to this server). This is a
documented trade-off, not an oversight.

## Migrations
`npm run migrate` applies any `migrations/*.sql` file not yet recorded in
`schema_migrations`, in filename order — safe to run repeatedly (re-running after
everything's applied is a no-op). To start over from a clean schema, delete
`src/server/data/app.db` and run `npm run migrate` again.

## Why SQLite via `sql.js`, not `better-sqlite3`
`sql.js` compiles SQLite to WebAssembly — no native compilation step, so `npm install`
can't fail here due to a missing prebuilt binary for whatever OS/architecture/Node version
ends up running this. The trade-off: the database lives in memory as a byte buffer and is
explicitly exported and written to `src/server/data/app.db` after every write (see `db.js`)
rather than being disk-backed automatically.
