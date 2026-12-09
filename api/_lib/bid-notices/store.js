const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const { APP_DATA_ROOT } = require('../local-storage');
const { kstTime } = require('./model');

const directory = path.join(APP_DATA_ROOT, 'bid-notices');
const databasePath = path.join(directory, 'notices.sqlite');
let databasePromise;
let writeQueue = Promise.resolve();

async function database() {
  if (!databasePromise) databasePromise = (async () => {
    const SQL = await initSqlJs();
    const bytes = await fs.promises.readFile(databasePath).catch((error) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    const db = new SQL.Database(bytes);
    db.run(`CREATE TABLE IF NOT EXISTS notices (
      id TEXT PRIMARY KEY, number TEXT NOT NULL, published_at TEXT, deadline TEXT,
      title TEXT, agency TEXT, estimated_price REAL, industries TEXT, regions TEXT,
      status TEXT, in_scope INTEGER NOT NULL DEFAULT 1, document TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS notices_published ON notices(published_at);
    CREATE INDEX IF NOT EXISTS notices_number ON notices(number);
    CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, document TEXT NOT NULL);`);
    const columns = query(db, 'PRAGMA table_info(notices)');
    if (!columns.some((column) => column.name === 'duty_regions')) {
      db.run("ALTER TABLE notices ADD COLUMN duty_regions TEXT NOT NULL DEFAULT '[]'");
    }
    return db;
  })();
  return databasePromise;
}

function query(db, sql, params = []) {
  const statement = db.prepare(sql);
  try {
    statement.bind(params);
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally { statement.free(); }
}

function mutate(callback) {
  const task = writeQueue.then(async () => {
    const db = await database();
    db.run('BEGIN');
    try {
      const result = callback(db);
      db.run('COMMIT');
      await fs.promises.mkdir(directory, { recursive: true });
      const temporary = `${databasePath}.tmp`;
      await fs.promises.writeFile(temporary, Buffer.from(db.export()));
      await fs.promises.rename(temporary, databasePath);
      return result;
    } catch (error) {
      try { db.run('ROLLBACK'); } catch { /* Commit may have completed. */ }
      // Reload durable state after a failed save instead of serving unsaved changes.
      databasePromise = undefined;
      db.close();
      throw error;
    }
  });
  writeQueue = task.catch(() => undefined);
  return task;
}

function saveRows(rows, { reconcileSince } = {}) {
  return mutate((db) => {
    if (reconcileSince) db.run('UPDATE notices SET in_scope = 0 WHERE published_at >= ?', [reconcileSince]);
    const statement = db.prepare(`INSERT OR REPLACE INTO notices
      (id, number, published_at, deadline, title, agency, estimated_price, industries, regions, duty_regions, status, in_scope, document)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`);
    try {
      for (const row of rows) statement.run([
        row.id, row.number, row.publishedAt, row.bidDeadline, row.title, row.agency, row.estimatedPrice,
        JSON.stringify(row.industries), JSON.stringify(row.regionTags), JSON.stringify(row.jointDutyRegionTags || []), row.status, JSON.stringify(row),
      ]);
    } finally { statement.free(); }
  });
}

async function getAllRows({ inScopeOnly = false } = {}) {
  await writeQueue;
  return query(await database(), `SELECT document FROM notices${inScopeOnly ? ' WHERE in_scope = 1' : ''}`).map((row) => JSON.parse(row.document));
}

async function getNotice(id) {
  await writeQueue;
  const row = query(await database(), 'SELECT document FROM notices WHERE id = ?', [id])[0];
  return row ? JSON.parse(row.document) : null;
}

async function getMeta(key, fallback = null) {
  await writeQueue;
  const row = query(await database(), 'SELECT document FROM metadata WHERE key = ?', [key])[0];
  return row ? JSON.parse(row.document) : fallback;
}

function setMeta(key, value) {
  return mutate((db) => db.run('INSERT OR REPLACE INTO metadata VALUES (?, ?)', [key, JSON.stringify(value)]));
}

async function listNotices(filters = {}) {
  await writeQueue;
  const db = await database();
  const clauses = ['in_scope = 1'];
  const params = [];
  const add = (sql, value) => { clauses.push(sql); params.push(value); };
  // Only the latest announcement order for each number appears in the list.
  clauses.push('id = (SELECT max(n2.id) FROM notices n2 WHERE n2.number = notices.number)');
  if (filters.industry) add('industries LIKE ?', `%"${filters.industry}"%`);
  if (filters.region) {
    clauses.push('(regions LIKE ? OR duty_regions LIKE ?)');
    params.push(`%"${filters.region}"%`, `%"${filters.region}"%`);
  }
  if (filters.keyword) {
    const value = `%${filters.keyword.replace(/[!%_]/g, '!$&')}%`;
    clauses.push("(title LIKE ? ESCAPE '!' OR number LIKE ? ESCAPE '!' OR agency LIKE ? ESCAPE '!')");
    params.push(value, value, value);
  }
  if (filters.from) add('published_at >= ?', `${filters.from} 00:00:00`);
  if (filters.to) add('published_at <= ?', `${filters.to} 23:59:59`);
  if (filters.minAmount !== undefined) add('estimated_price >= ?', filters.minAmount);
  if (filters.maxAmount !== undefined) add('estimated_price <= ?', filters.maxAmount);
  if (filters.openOnly) {
    add('deadline > ?', kstTime());
    clauses.push("status NOT LIKE '%취소%'");
  }
  const where = clauses.join(' AND ');
  const totalCount = query(db, `SELECT count(*) AS count FROM notices WHERE ${where}`, params)[0].count;
  const pageSize = Math.max(1, Math.min(100, Number(filters.pageSize) || 50));
  const page = Math.max(1, Math.min(Number(filters.page) || 1, Math.max(1, Math.ceil(totalCount / pageSize))));
  const items = query(db, `SELECT document FROM notices WHERE ${where} ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`, [...params, pageSize, (page - 1) * pageSize])
    .map(({ document }) => {
      const { raw, amountRaw, jointDutyRaw, ...summary } = JSON.parse(document);
      return summary;
    });
  return { items, totalCount, page, pageSize };
}

module.exports = { saveRows, getAllRows, getNotice, getMeta, setMeta, listNotices };
