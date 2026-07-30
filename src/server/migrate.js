const fs = require("fs");
const path = require("path");
const { getDb, saveDb, queryOne, run } = require("./db");

const MIGRATIONS_DIR = path.join(__dirname, "migrations");

// Applies every migrations/*.sql file that hasn't been recorded in
// schema_migrations yet, in filename order. Repeatable by design (section 6.4
// of the assessment brief: "DB migrations must be repeatable") — running this
// again after all migrations are applied is a no-op.
async function runMigrations(db) {
  run(db, `
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const alreadyApplied = queryOne(
      db,
      "SELECT id FROM schema_migrations WHERE filename = ?",
      [file]
    );
    if (alreadyApplied) continue;

    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    // Run statements one at a time rather than relying on unverified
    // multi-statement-per-call behavior. Safe here since these are simple
    // hand-written DDL files with no semicolons inside string literals.
    const statements = sql
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const statement of statements) {
      run(db, statement);
    }

    run(db, "INSERT INTO schema_migrations (filename) VALUES (?)", [file]);
    console.log(`Applied migration: ${file}`);
  }

  saveDb(db);
}

if (require.main === module) {
  (async () => {
    const db = await getDb();
    await runMigrations(db);
    console.log("Migrations up to date.");
  })().catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
  });
}

module.exports = { runMigrations };
