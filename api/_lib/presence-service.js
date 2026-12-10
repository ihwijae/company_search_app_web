const { touchSession, listSessions } = require('./auth-store');

const HEARTBEAT_INTERVAL_MS = 30_000;
const ONLINE_TIMEOUT_MS = 120_000;

function recordPresence(sessionId) {
  return touchSession(sessionId);
}

function listOnlineUsers(now = Date.now()) {
  const users = new Map();
  for (const session of listSessions()) {
    if (session.expiresAt <= now || !Number.isFinite(session.lastSeenAt)
      || now - session.lastSeenAt >= ONLINE_TIMEOUT_MS) continue;
    const { id, name } = session.user;
    const previous = users.get(id);
    users.set(id, {
      id,
      name,
      loginAt: Math.min(previous?.loginAt ?? session.createdAt, session.createdAt),
      lastSeenAt: Math.max(previous?.lastSeenAt ?? 0, session.lastSeenAt),
    });
  }
  return {
    users: Array.from(users.values()).sort((a, b) => b.lastSeenAt - a.lastSeenAt || a.id.localeCompare(b.id)),
    updatedAt: now,
    heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
    onlineTimeoutMs: ONLINE_TIMEOUT_MS,
  };
}

module.exports = { recordPresence, listOnlineUsers };
