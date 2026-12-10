const { randomUUID } = require('crypto');
const store = require('./auth-history-store');

const RETENTION_DAYS = 30;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;

function pruneHistory(now = Date.now()) {
  return store.removeBefore(now - RETENTION_MS);
}

async function recordAuthEvent(type, user, now = Date.now()) {
  if (!['login', 'logout'].includes(type)) throw new Error('Unsupported authentication event');
  await store.appendEvent({
    id: randomUUID(),
    type,
    userId: user.id,
    name: user.name || user.id,
    occurredAt: now,
  });
}

async function getHistory({ userId = '', page = 1 } = {}, now = Date.now()) {
  const pageSize = 50;
  await pruneHistory(now);
  const result = await store.queryEvents({ cutoff: now - RETENTION_MS, now, userId, page, pageSize });
  return { ...result, page, pageSize, retentionDays: RETENTION_DAYS };
}

module.exports = { recordAuthEvent, getHistory, pruneHistory };
