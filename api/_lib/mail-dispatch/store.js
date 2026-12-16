const fs = require('node:fs/promises');
const path = require('node:path');
const initSqlJs = require('sql.js');
const { APP_DATA_ROOT } = require('../local-storage');

const directory = path.join(APP_DATA_ROOT, 'mail');
const databasePath = path.join(directory, 'dispatch.sqlite');
let database;
let sqlPromise;
let queue = Promise.resolve();

function transact(callback) {
  const task = queue.then(async () => {
    if (!database) {
      sqlPromise ||= initSqlJs();
      const SQL = await sqlPromise;
      const bytes = await fs.readFile(databasePath).catch((error) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      });
      database = new SQL.Database(bytes);
      database.run(`CREATE TABLE IF NOT EXISTS deliveries (
        project TEXT NOT NULL, vendor TEXT NOT NULL, address TEXT NOT NULL,
        status TEXT NOT NULL, attempt TEXT NOT NULL, updated_at TEXT NOT NULL,
        message_id TEXT, error TEXT, PRIMARY KEY (project, vendor, address)
      )`);
    }

    let changed = false;
    const get = (project, vendor, address) => {
      const statement = database.prepare(`SELECT status, attempt, updated_at AS updatedAt,
        message_id AS messageId, error FROM deliveries WHERE project = ? AND vendor = ? AND address = ?`);
      try {
        statement.bind([project, vendor, address]);
        return statement.step() ? statement.getAsObject() : null;
      } finally {
        statement.free();
      }
    };
    const put = (project, vendor, address, row) => {
      database.run('INSERT OR REPLACE INTO deliveries VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
        project, vendor, address, row.status, row.attempt, new Date().toISOString(),
        row.messageId || null, row.error || null,
      ]);
      changed = true;
    };

    try {
      const result = callback({ get, put });
      if (changed) {
        await fs.mkdir(directory, { recursive: true });
        const temporary = `${databasePath}.tmp`;
        const file = await fs.open(temporary, 'w', 0o600);
        try {
          await file.writeFile(Buffer.from(database.export()));
          await file.sync();
        } finally {
          await file.close();
        }
        await fs.rename(temporary, databasePath);
      }
      return result;
    } catch (error) {
      database.close();
      database = undefined;
      throw error;
    }
  });
  queue = task.catch(() => {});
  return task;
}

module.exports = { transact };
