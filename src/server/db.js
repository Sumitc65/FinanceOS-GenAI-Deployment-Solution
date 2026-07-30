const fs = require("fs");
const path = require("path");
const initSqlJs = require("sql.js");

const DB_PATH = process.env.DB_PATH
  ? path.resolve(__dirname, "..", process.env.DB_PATH)
  : path.join(__dirname, "data", "app.db");

let dbInstance = null;

// sql.js is WASM-backed and has no disk-backed file handle of its own — the
// whole database lives in memory as a byte buffer until we explicitly export
// and write it. getDb() is memoized so every caller in this process shares
// the same in-memory instance; saveDb() must be called after every write or
// the change only exists in memory for the lifetime of this process.
async function getDb() {
  if (dbInstance) return dbInstance;
  const SQL = await initSqlJs();
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    dbInstance = new SQL.Database(fileBuffer);
  } else {
    dbInstance = new SQL.Database();
  }
  return dbInstance;
}

function saveDb(db) {
  const data = db.export();
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// sql.js's db.exec() returns [{columns:[...], values:[[...]]}], not row
// objects — these helpers use prepare()/step()/getAsObject()/free() instead
// so callers always get plain {column: value} objects, and every prepared
// statement is freed to avoid leaking WASM memory.
function queryAll(db, sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(db, sql, params = []) {
  const rows = queryAll(db, sql, params);
  return rows.length ? rows[0] : null;
}

// For INSERT/UPDATE/DELETE. Returns { changes, lastInsertRowid }. Caller is
// responsible for calling saveDb(db) afterwards to persist the mutation.
function run(db, sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  stmt.step();
  stmt.free();
  const changes = db.getRowsModified();
  const lastRow = queryOne(db, "SELECT last_insert_rowid() AS id");
  return { changes, lastInsertRowid: lastRow ? lastRow.id : null };
}

module.exports = { DB_PATH, getDb, saveDb, queryAll, queryOne, run };
