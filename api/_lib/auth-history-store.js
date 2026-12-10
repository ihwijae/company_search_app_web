const fs = require('fs/promises');
const path = require('path');
const { APP_DATA_ROOT } = require('./local-storage');

const HISTORY_ROOT = path.join(APP_DATA_ROOT, 'auth-history');
const DAY_FILE_PATTERN = /^\d{4}-\d{2}-\d{2}\.jsonl$/;
let pending = Promise.resolve();

// Serialize reads, appends and retention within the single web server process.
function serialize(task) {
  const result = pending.then(task);
  pending = result.catch(() => {});
  return result;
}

async function listFiles() {
  try {
    return (await fs.readdir(HISTORY_ROOT)).filter((name) => DAY_FILE_PATTERN.test(name)).sort();
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function readEvents(name) {
  const raw = await fs.readFile(path.join(HISTORY_ROOT, name), 'utf8');
  return raw.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

function appendEvent(event) {
  return serialize(async () => {
    await fs.mkdir(HISTORY_ROOT, { recursive: true, mode: 0o700 });
    const name = `${new Date(event.occurredAt).toISOString().slice(0, 10)}.jsonl`;
    await fs.appendFile(path.join(HISTORY_ROOT, name), `${JSON.stringify(event)}\n`, { mode: 0o600 });
  });
}

function removeBefore(cutoff) {
  return serialize(async () => {
    // Remove files left by an interrupted atomic rewrite; no rewrite is active in this queue.
    try {
      for (const name of await fs.readdir(HISTORY_ROOT)) {
        if (/^\d{4}-\d{2}-\d{2}\.jsonl\.tmp$/.test(name)) await fs.unlink(path.join(HISTORY_ROOT, name));
      }
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const boundaryName = `${new Date(cutoff).toISOString().slice(0, 10)}.jsonl`;
    for (const name of await listFiles()) {
      const target = path.join(HISTORY_ROOT, name);
      if (name < boundaryName) {
        await fs.unlink(target);
      } else if (name === boundaryName) {
        const events = await readEvents(name);
        const retained = events.filter((event) => event.occurredAt >= cutoff);
        if (!retained.length) await fs.unlink(target);
        else if (retained.length !== events.length) {
          const temporary = `${target}.tmp`;
          await fs.writeFile(temporary, `${retained.map((event) => JSON.stringify(event)).join('\n')}\n`, { mode: 0o600 });
          await fs.rename(temporary, target);
        }
      }
    }
  });
}

function queryEvents({ cutoff, now, userId, page, pageSize }) {
  return serialize(async () => {
    const events = [];
    for (const name of (await listFiles()).reverse()) {
      if (name.slice(0, 10) < new Date(cutoff).toISOString().slice(0, 10)) continue;
      for (const event of (await readEvents(name)).reverse()) {
        if (event.occurredAt < cutoff || event.occurredAt > now) continue;
        if (userId && event.userId !== userId) continue;
        events.push(event);
      }
    }
    events.sort((a, b) => b.occurredAt - a.occurredAt);
    return { events: events.slice((page - 1) * pageSize, page * pageSize), total: events.length };
  });
}

module.exports = { appendEvent, removeBefore, queryEvents };
