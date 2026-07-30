// Anchor dotenv to the repo root explicitly. Bare require("dotenv").config()
// resolves ".env" relative to process.cwd(), which fails SILENTLY (no throw)
// if this isn't started from the repo root — the app would just always take
// the "no API key" path with no visible error.
require("dotenv").config({ path: require("path").join(__dirname, "..", "..", ".env") });

const express = require("express");
const cors = require("cors");

const { getDb } = require("./db");
const { runMigrations } = require("./migrate");
const { requireAuth } = require("./auth");
const authRoutes = require("./routes/auth.routes");
const budgetActualsRoutes = require("./routes/budgetActuals.routes");
const narrativesRoutes = require("./routes/narratives.routes");

const PORT = process.env.PORT || 4000;

async function main() {
  const db = await getDb();
  await runMigrations(db);

  const app = express();

  // dashboard.html is opened via file://, so its fetch() calls carry
  // "Origin: null". Reflecting any origin (rather than a fixed allowlist) is
  // fine for this local-only demo since auth uses a Bearer token, never
  // cookies — Access-Control-Allow-Credentials is never set alongside this.
  // This MUST be mounted before requireAuth: it's what answers the CORS
  // preflight OPTIONS request, which carries no Authorization header and
  // would otherwise get wrongly rejected with 401 before the browser ever
  // sends the real request.
  app.use(cors({ origin: (origin, cb) => cb(null, true) }));
  app.use(express.json());

  // Public — must be reachable without a token, since it's what hands one out.
  app.use("/api/auth", authRoutes);

  // Everything else requires a valid JWT.
  app.use("/api/budget-actuals", requireAuth, budgetActualsRoutes);
  app.use("/api/narratives", requireAuth, narrativesRoutes);

  app.get("/health", (req, res) => res.json({ ok: true }));

  // 4-arg error middleware — must be registered last.
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });

  app.listen(PORT, () => {
    console.log(`FinanceOS backend listening on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
