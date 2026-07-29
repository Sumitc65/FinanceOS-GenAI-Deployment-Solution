const express = require("express");
const { getDb, queryAll } = require("../db");

const router = express.Router();

// Exists as a real, JWT-protected endpoint over the relational DB so it can
// be tested directly (curl/Postman). The dashboard UI intentionally keeps
// reading its own client-side State instead of calling this — see the
// "GET endpoints not wired into the UI" scope note in docs/design-decisions.md
// and server/README.md. Wiring it in would mean making rendering async and
// introducing a second source of truth for CSV-uploaded data (client-only,
// never synced here), a materially bigger change than this demo needs.
router.get("/", async (req, res, next) => {
  try {
    const db = await getDb();
    const rows = queryAll(
      db,
      "SELECT id, cost_centre, period, budget_amount, actual_amount, variance_pct, narrative, narrative_approved, approved_by, updated_at FROM budget_actuals ORDER BY cost_centre, period"
    );
    const data = rows.map((r) => ({
      id: r.id,
      costCentre: r.cost_centre,
      period: r.period,
      budgetAmount: r.budget_amount,
      actualAmount: r.actual_amount,
      variancePct: r.variance_pct,
      narrative: r.narrative,
      narrativeApproved: !!r.narrative_approved,
      approvedBy: r.approved_by,
      updatedAt: r.updated_at,
    }));
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
