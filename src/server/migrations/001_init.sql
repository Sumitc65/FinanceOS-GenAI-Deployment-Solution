CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  access_level TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- variance_pct is stored as a FRACTION (e.g. -0.0133 = -1.33%), matching the
-- convention dashboard.html already uses for NARRATIVE_THRESHOLD and fmtPct().
CREATE TABLE IF NOT EXISTS budget_actuals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cost_centre TEXT NOT NULL,
  period TEXT NOT NULL,
  budget_amount REAL NOT NULL,
  actual_amount REAL NOT NULL,
  variance_pct REAL NOT NULL,
  narrative TEXT,
  narrative_approved INTEGER NOT NULL DEFAULT 0,
  approved_by TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(cost_centre, period)
);

-- cost_centre/period use the literal string 'All' (never SQL NULL) for
-- whole-scope entries, so every lookup is a plain "= ?" comparison.
CREATE TABLE IF NOT EXISTS narrative_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cost_centre TEXT NOT NULL,
  period TEXT NOT NULL,
  headline TEXT,
  drivers TEXT,
  risk TEXT,
  action TEXT,
  final_text TEXT NOT NULL,
  source_tag TEXT NOT NULL,
  user_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
