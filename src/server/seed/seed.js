const bcrypt = require("bcryptjs");
const { getDb, saveDb, run, queryOne } = require("../db");
const { runMigrations } = require("../migrate");

// Kept in hand-sync with dashboard.html — there's no shared module between a
// static HTML file and this Node server, so if either list changes, update
// the other by hand.
//   Users:        ../../dashboard.html:487  (const USERS)
//   Budget rows:  ../../dashboard.html:498  (const RAW_BUDGET_DATA)
const USERS = [
  { name: "Chhabra Sumit", access: "Full Access", password: "1234" },
  { name: "Gupta Richa", access: "Full Access", password: "1237" },
  { name: "Vedula Sushma", access: "Exclude Actions tab", password: "1238" },
  { name: "Bernal Hector", access: "Exclude Actions tab", password: "1239" },
  { name: "Guest", access: "Full Access", password: "1111" },
  { name: "Guest2", access: "Full Access", password: "2222" },
];

// [cost_centre, period, budget_amount, actual_amount]
const RAW_BUDGET_DATA = [
  ["IT-Operations", "Jan-24", 120000, 118400],
  ["IT-Operations", "Feb-24", 120000, 134200],
  ["IT-Operations", "Mar-24", 120000, 141000],
  ["Marketing", "Jan-24", 80000, 76500],
  ["Marketing", "Feb-24", 80000, 94300],
  ["Marketing", "Mar-24", 80000, 81200],
  ["Finance", "Jan-24", 55000, 54100],
  ["Finance", "Feb-24", 55000, 57800],
  ["Finance", "Mar-24", 55000, 63400],
  ["HR", "Jan-24", 200000, 198200],
  ["HR", "Feb-24", 200000, 201500],
  ["HR", "Mar-24", 200000, 224000],
  ["Legal", "Jan-24", 40000, 28500],
  ["Legal", "Feb-24", 40000, 31200],
  ["Legal", "Mar-24", 40000, 67000],
  ["Travel", "Jan-24", 30000, 29100],
  ["Travel", "Feb-24", 30000, 28300],
  ["Travel", "Mar-24", 30000, 41800],
  ["Admin", "Jan-24", 15000, 14200],
  ["Admin", "Feb-24", 15000, 15600],
  ["Admin", "Mar-24", 15000, 16100],
  ["IT-Infrastructure", "Jan-24", 90000, 88500],
  ["IT-Infrastructure", "Feb-24", 90000, 91200],
  ["IT-Infrastructure", "Mar-24", 90000, 107000],
];

// Idempotent — safe to run more than once. Users are upserted by name
// (password re-hashed each run so `npm run seed` can also be used to reset
// demo credentials); budget rows are inserted only if that cost_centre+period
// doesn't already exist, so re-seeding never clobbers narratives that have
// since been generated/approved against existing rows.
async function seed() {
  const db = await getDb();
  await runMigrations(db);

  for (const u of USERS) {
    const passwordHash = bcrypt.hashSync(u.password, 10);
    const existing = queryOne(db, "SELECT id FROM users WHERE name = ?", [u.name]);
    if (existing) {
      run(db, "UPDATE users SET password_hash = ?, access_level = ? WHERE id = ?", [
        passwordHash,
        u.access,
        existing.id,
      ]);
    } else {
      run(db, "INSERT INTO users (name, password_hash, access_level) VALUES (?, ?, ?)", [
        u.name,
        passwordHash,
        u.access,
      ]);
    }
  }

  for (const [costCentre, period, budget, actual] of RAW_BUDGET_DATA) {
    const existing = queryOne(
      db,
      "SELECT id FROM budget_actuals WHERE cost_centre = ? AND period = ?",
      [costCentre, period]
    );
    if (existing) continue;
    const variancePct = budget !== 0 ? (actual - budget) / budget : 0;
    run(
      db,
      `INSERT INTO budget_actuals (cost_centre, period, budget_amount, actual_amount, variance_pct)
       VALUES (?, ?, ?, ?, ?)`,
      [costCentre, period, budget, actual, variancePct]
    );
  }

  saveDb(db);
  console.log(`Seeded ${USERS.length} users and ${RAW_BUDGET_DATA.length} budget rows (idempotent).`);
}

if (require.main === module) {
  seed().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
}

module.exports = { seed, USERS, RAW_BUDGET_DATA };
