const express = require("express");
const { getDb, queryAll, run, saveDb } = require("../db");

const router = express.Router();

const ANTHROPIC_TIMEOUT_MS = 8000;

// The system message establishes role/context once; the user message carries
// only the per-request data. This is the "recommended split" already drafted
// in prompts/variance-narrative-generator.md, now actually implemented here
// (the client's single-message call remains as the fallback-path prompt when
// this backend is unreachable — see that file for both).
const SYSTEM_PROMPT = `You are a corporate FP&A analyst writing an executive budget-variance narrative. Use only the numbers provided in the user message — do not speculate or invent figures. Tone: calm, executive, factual, not alarming.

Focus rule: only treat a cost centre as a concern if its YTD variance % exceeds 10% in absolute value. Anything at or under 10% YTD is not alarming and should be described as broadly in line with plan. With only 3 months of data, a single-month spike can reflect quarter-end budget utilization rather than a real problem — base your assessment on the YTD figure, not on a single month in isolation. Only call out a single month specifically if it is materially larger than the YTD figure would suggest, and frame it as a possible utilization effect rather than an alarm.

Output exactly four sections with these exact headers on their own line: HEADLINE, TOP DRIVERS, RISK FLAG, RECOMMENDED ACTION. Each section is 1-3 sentences.`;

function parseSections(text) {
  const sections = { headline: "", drivers: "", risk: "", action: "" };
  const map = [
    ["HEADLINE", "headline"],
    ["TOP DRIVERS", "drivers"],
    ["RISK FLAG", "risk"],
    ["RECOMMENDED ACTION", "action"],
  ];
  for (let i = 0; i < map.length; i++) {
    const [label, field] = map[i];
    const nextLabel = map[i + 1] ? map[i + 1][0] : null;
    const re = new RegExp(label + "\\s*:?\\s*([\\s\\S]*?)(?=" + (nextLabel || "$") + "|$)");
    const m = text.match(re);
    sections[field] = m ? m[1].trim() : "";
  }
  return sections;
}

async function callAnthropic(userDataPrompt) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("no-api-key");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANTHROPIC_TIMEOUT_MS);
  try {
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-5",
        max_tokens: 500,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: "DATA:\n" + userDataPrompt }],
      }),
    });
    if (!resp.ok) throw new Error("anthropic-http-" + resp.status);
    const json = await resp.json();
    const text = json.content && json.content[0] ? json.content[0].text : "";
    if (!text) throw new Error("anthropic-empty-response");
    return parseSections(text);
  } finally {
    clearTimeout(timer);
  }
}

// Never returns non-2xx for "Claude failed" — that's an expected, handled
// branch (no key, network error, timeout, bad response), not a server error.
// The client always sends its own simulatedNarrative() result as `fallback`,
// so there's no server-side reimplementation of the forecast/narrative logic
// to keep in sync with dashboard.html.
router.post("/generate", async (req, res, next) => {
  try {
    const { prompt, fallback } = req.body || {};
    if (!prompt || !fallback) {
      return res.status(400).json({ error: "prompt and fallback are required" });
    }

    try {
      const sections = await callAnthropic(prompt);
      return res.json({ sections, source: "server-claude" });
    } catch (err) {
      return res.json({ sections: fallback, source: "server-simulated-fallback" });
    }
  } catch (err) {
    next(err);
  }
});

// Always records to narrative_log (the real tracking-log source of truth,
// including "All" scope entries). Additionally mirrors the final state onto
// the matching budget_actuals row — but only when BOTH costCentre and period
// are a specific value, not "All": budget_actuals is keyed one row per
// (cost_centre, period), so an "All cost centres" or YTD ("All" period)
// approval has no single row to attach to.
router.post("/approve", async (req, res, next) => {
  try {
    const { costCentre, period, finalText, sections, sourceTag } = req.body || {};
    if (!costCentre || !period || !finalText || !sourceTag) {
      return res.status(400).json({ error: "costCentre, period, finalText, sourceTag are required" });
    }
    const s = sections || {};
    const userName = req.user.name;

    const db = await getDb();
    const logResult = run(
      db,
      `INSERT INTO narrative_log (cost_centre, period, headline, drivers, risk, action, final_text, source_tag, user_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [costCentre, period, s.headline || "", s.drivers || "", s.risk || "", s.action || "", finalText, sourceTag, userName]
    );

    let budgetActualsUpdated = false;
    if (costCentre !== "All" && period !== "All") {
      const updateResult = run(
        db,
        `UPDATE budget_actuals SET narrative = ?, narrative_approved = 1, approved_by = ?, updated_at = datetime('now')
         WHERE cost_centre = ? AND period = ?`,
        [finalText, userName, costCentre, period]
      );
      budgetActualsUpdated = updateResult.changes > 0;
    }

    saveDb(db);
    res.json({ logId: logResult.lastInsertRowid, budgetActualsUpdated });
  } catch (err) {
    next(err);
  }
});

// Same "exists for API completeness / direct testing, not wired into the UI"
// scope note as GET /api/budget-actuals — the Tracking tab already renders
// from local State.logs.
router.get("/", async (req, res, next) => {
  try {
    const db = await getDb();
    const rows = queryAll(db, "SELECT * FROM narrative_log ORDER BY created_at DESC");
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
