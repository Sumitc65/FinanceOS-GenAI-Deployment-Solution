# Prompt — Budget Variance Narrative Generator (Process 2)

Model: `claude-sonnet-5` via `POST https://api.anthropic.com/v1/messages`, `max_tokens: 500`.
Two implementations exist, used in this order — primary when the backend (`/server`) is
running, fallback when it isn't (see [`../docs/design-decisions.md`](../docs/design-decisions.md)):

## Primary (implemented) — backend, system + user split

`callAnthropic()` in [`../src/server/routes/narratives.routes.js`](../src/server/routes/narratives.routes.js).
The instruction/role-setting block is a real `system` parameter; only the per-request data
is the `user` message:

**system:**
```
You are a corporate FP&A analyst writing an executive budget-variance narrative. Use only the numbers provided in the user message — do not speculate or invent figures. Tone: calm, executive, factual, not alarming.

Focus rule: only treat a cost centre as a concern if its YTD variance % exceeds 10% in absolute value. Anything at or under 10% YTD is not alarming and should be described as broadly in line with plan. With only 3 months of data, a single-month spike can reflect quarter-end budget utilization rather than a real problem — base your assessment on the YTD figure, not on a single month in isolation. Only call out a single month specifically if it is materially larger than the YTD figure would suggest, and frame it as a possible utilization effect rather than an alarm.

Output exactly four sections with these exact headers on their own line: HEADLINE, TOP DRIVERS, RISK FLAG, RECOMMENDED ACTION. Each section is 1-3 sentences.
```

**user:**
```
DATA:
{prompt}
```

`{prompt}` is still computed entirely client-side by `buildNarrativePrompt()` in
`dashboard.html` and sent to the backend as-is — the server never recomputes the
underlying forecast/variance numbers itself (see design-decisions.md for why: it would
risk drifting from whatever the client is actually showing, e.g. after a CSV upload).
It looks like:

```
Scope: <cost centre or "all cost centres">. Historical monthly Budget vs Actual ($):
<Month>: Budget $<x>, Actual $<y>, Variance $<z> (<pct>%)
... (one line per historical month)
YTD total: Budget $<x>, Actual $<y>, YTD Variance $<z> (<pct>%)
Per cost centre YTD variance %: <CC> <pct>%, ... (only when scope = "All")
3-month forecast (linear trend on actuals, moving-average budget):
<Month> (F): Expected Budget $<x>, Expected Actual $<y>, Forecast Variance $<z> (<pct>%)
... (one line per forecast month)
```

If the Claude call fails for any reason (no `ANTHROPIC_API_KEY`, network error, timeout,
bad response), the server does not retry or error out — it echoes back the
client-supplied `fallback` payload (see below) tagged `source: "server-simulated-fallback"`.

## Fallback (unchanged) — client-only, single message

Used only when the backend is unreachable (`callClaudeNarrative()` in `dashboard.html`).
Sends the same instructions and data concatenated into **one `user`-role message**
(no `system` message) — kept exactly as originally built, since this path only exists as
a safety net and isn't worth changing twice:

```
You are a corporate FP&A analyst writing an executive budget-variance narrative. Use only the numbers provided below — do not speculate or invent figures. Tone: calm, executive, factual, not alarming.

Focus rule: only treat a cost centre as a concern if its YTD variance % exceeds 10% in absolute value. Anything at or under 10% YTD is not alarming and should be described as broadly in line with plan. We only have 3 months of data; the first two months were lower and the third month saw a spend increase, which could reflect quarter-end budget utilization rather than a real problem — so base your assessment on the YTD figure, not on a single month in isolation. Only call out a single month specifically if it is materially larger than the YTD figure would suggest, and frame it as a possible utilization effect rather than an alarm.

Output exactly four sections with these exact headers on their own line: HEADLINE, TOP DRIVERS, RISK FLAG, RECOMMENDED ACTION. Each section is 1-3 sentences.

DATA:
{prompt}
```

If this call also fails (or no browser-side API key is set in AI Settings), the client
falls back further to `simulatedNarrative()` — the same deterministic template used to
build the `fallback` payload sent to the backend above.

## Output parsing

Both implementations parse the response the same way: split on the four literal headers
(`HEADLINE`, `TOP DRIVERS`, `RISK FLAG`, `RECOMMENDED ACTION`) via regex, stored as
structured fields — never rendered as raw/free text. Every failure path (server-side
Claude failure, client-side Claude failure, or no API key anywhere) resolves to a
deterministic template narrative, so the UI never shows a blank or frozen state.
