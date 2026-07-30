# Budget Variance Narrative Generator & Tracking Dashboard

A single self-contained file: **[src/dashboard.html](src/dashboard.html)**. Double-click it (or open it in Chrome/Edge) — no install, no server required. An optional backend (`/src/server`) now also exists — see "Optional backend" below — but the app works completely standalone without it.

## What's in this folder
- `src/dashboard.html` — the entire frontend app (UI, data, logic).
- `src/pptxgen.bundle.js` — the PowerPoint export library (PptxGenJS), used by the "Download as PowerPoint" button on Finance BP Section. **Keep it in the same folder as `dashboard.html`** — it's loaded via a relative `<script src>`, so moving the HTML file alone will break the PPT export (everything else in the app still works fine).
- `src/server/` — optional Node/Express + SQLite backend (REST API, migrations, JWT auth, server-side LLM call). **Untested** — see "Optional backend" below.
- `User Login.xlsx`, `Budget vs Actuals.xlsx` — your source files, kept here for reference. The dashboard does **not** read these live; the data was extracted once and embedded in `dashboard.html` as the starting dataset (and separately seeded into the backend DB by `src/server/seed/seed.js`). Upload a CSV from the Executive Summary tab to replace the client-side copy going forward.
- `docs/architecture.png` / `docs/architecture.pdf` (+ an interactive `docs/architecture-diagram.html` bonus version) — the solution architecture diagram, written to be readable by both developers and non-technical Finance stakeholders.
- `docs/design-decisions.md` — key design decisions and trade-offs, plus what wasn't built and why.
- `prompts/variance-narrative-generator.md` — the exact LLM prompts used (both the primary backend system+user split and the client-only fallback), externalized from the code.
- `.env.example` — copy to `.env` (at the repo root) and fill in to run `/src/server`; documents what each variable does, and how the client-only fallback (an Anthropic API key entered in-app) relates to it.

## How to run it
Open `src/dashboard.html` directly in Chrome or Edge — no build step, no server, no environment variables required to start. Log in with any of the demo accounts embedded in the file (search `USERS` in `dashboard.html`). To use live Claude-generated narratives instead of the offline template fallback, add an Anthropic API key via ⚙ AI Settings (top right) — see `.env.example` for what this key is and isn't used for. This all still works exactly the same whether or not the optional backend below is running.

## Optional backend (`/src/server`)
A minimal REST API + SQLite database exists in `/src/server` — real JWT auth, migrations, a
`budget_actuals` table, and a server-side Claude call using a proper `system`+`user`
message split. **It has not been run or tested** — this dev machine has no Node.js — so
treat it as unverified until you smoke-test it yourself (see `src/server/README.md` for
setup steps and a smoke-test checklist). `dashboard.html` tries it automatically on
`http://localhost:4000` and falls back silently to its original client-only behavior
(described below) if it isn't running or isn't reachable — nothing breaks either way.

## Client-only fallback behavior (when the backend is absent or unreachable)
This machine has no Node.js and no working Python (the `python` command only resolves to a non-functional Windows Store stub), so the original build ran entirely client-side; the optional backend above was added later but is untested. Either way, if it's not running, everything falls back to running client-side in the browser:
- **Login** falls back to checking username/password against a list embedded in the file. This is a UI gate only, **not real security** — anyone who views the page source can read the embedded credential list. With the backend running, login instead goes through a real JWT issued by the server against hashed passwords in the database.
- **Data persistence** (uploaded budget data, narrative logs, error logs, action items) is stored in the browser's `localStorage`, scoped to whoever opens the file on that machine/browser. Use the **Export JSON** buttons on the Tracking tab regularly if you need logs to survive a browser data clear or to consolidate logs from multiple people's machines.
- **"Generate AI based narrative"** works two ways when the backend is down:
  - **No API key set:** produces a deterministic, template-based narrative from the same numbers (headline/drivers/risk/action) — works fully offline, no setup needed.
  - **API key set (⚙ AI Settings, top right):** calls the Anthropic Claude API directly from your browser. The key is stored only in your browser's local storage and is sent straight to Anthropic — it is never written into this file. This "direct from browser" pattern is fine for personal/prototype use, but exposes the key in your browser's network requests, so **don't use a shared production key**, and don't hand this file to others with your key still saved in their `localStorage`. With the backend running, this call is proxied server-side instead (see `/src/server`).

## Assumptions made (please confirm or correct)
- **Admin = "Full Access"**: the login sheet only has two access levels (Full Access / Exclude Actions tab). There's no separate "admin" flag, so "Full Access" users are treated as the admins allowed to delete Tracking logs.
- **Contact emails on Executive Summary** are placeholders in the `firstname.lastname@bcg.com` pattern (`hector.bernal@bcg.com`, `gupta.richa@bcg.com`, `james.j@bcg.com`, `adam.b@bcg.com`) — swap in real aliases directly in `dashboard.html` (search for `TEAM_CONTACTS`).
- **3-month forecast**: Budget is projected as the moving average of historical months; Actuals are projected with a simple linear trend (least-squares) over the historical months, per your instruction to use only moving-average/simple-trend methods. With only 3 historical points, a sharp single-month move (e.g., Legal's Mar-24 jump) extrapolates aggressively — this is disclosed in the AI commentary as a trend projection, not a commitment.
- **CSV upload** validates the header row against the exact 6 columns from your source file (`Cost Centre, Period, Budget ($), Actual ($), Variance ($), Variance %`) and rejects anything else with an on-screen alert, per your "columns will remain static" instruction.

- **PowerPoint export** on Finance BP Section is generated entirely in the browser by the bundled PptxGenJS library — no server, no Anthropic skill call at click-time. It's gated: you must generate and either Accept & Approve or manually Approve a narrative for the *exact* Cost Centre/Month combination currently selected before the button will produce a file; otherwise it shows a prompt telling you to approve one first. The deck follows a plain two-slide structure (Slide 1: exec summary KPIs + the approved four-part narrative; Slide 2: charts + a numbers table), with the selected filters printed on both slides, styled in the BCG palette. This uses the design conventions from `deckster-slide-generator`, not a live run of that skill — a live run isn't possible from a static HTML file with no backend. If you want an actual deck built by that skill (BCG template, more polish), send me the filters/narrative and ask in chat and I'll generate it directly.
- **Leadership Attention (Actions tab) severity** (Critical/High/Medium) is based on actual **YTD** variance %, not the 3-month forecast — thresholds are Critical ≥20%, High ≥10%, Medium ≥5% of YTD variance. The forecast number is still shown on each card labeled "Projected 3mo" for reference only; it never changes which column a cost centre lands in.

## Before using this for real leadership distribution
This was built and reviewed in one working session. Please read through `dashboard.html`'s behavior yourself, test it with a full quarter of real data, and treat the authentication as a soft gate rather than real access control before this goes in front of Senior Leadership.
