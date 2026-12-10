const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { spawnSync } = require('node:child_process');

const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-history-check-'));
process.env.COMPANY_SEARCH_APP_DATA_ROOT = testRoot;
process.env.AUTH_USERS_FILE = path.join(testRoot, 'users.json');
const auth = require('../api/_lib/auth-store');
const history = require('../api/_lib/auth-history-service');
const handler = require('../api/auth');

async function request(method, action, sessionId, body = {}) {
  const req = Readable.from([JSON.stringify(body)]);
  req.method = method;
  req.url = `/api/auth?action=${action}`;
  req.headers = { cookie: sessionId ? `${auth.SESSION_COOKIE_NAME}=${sessionId}` : '' };
  const headers = {};
  let result;
  const res = {
    setHeader(key, value) { headers[key] = value; },
    end(raw) { result = { status: this.statusCode, headers, body: JSON.parse(raw) }; },
  };
  await handler(req, res);
  return result;
}

async function main() {
  const realNow = Date.now;
  // Use a non-midnight cutoff to exercise pruning inside the boundary day's file.
  let now = Date.UTC(2026, 11, 10, 12);
  Date.now = () => now;
  try {
    const password = 'history-test-password';
    const salt = Buffer.from('test-salt');
    const hash = crypto.scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
    fs.writeFileSync(process.env.AUTH_USERS_FILE, JSON.stringify({ users: [{
      id: 'history-user', name: '이용자', role: 'user',
      passwordHash: `scrypt$N=16384,r=8,p=1$${salt.toString('base64')}$${hash.toString('base64')}`,
    }] }));
    const admin = auth.createSession({ id: 'history-admin', role: 'admin' });
    const user = auth.createSession({ id: 'history-ordinary', role: 'user' });
    assert.equal((await request('GET', 'history')).status, 401);
    assert.equal((await request('GET', 'history', user.sessionId)).status, 403);
    for (const page of ['0', '-1', '1.5', 'NaN', '1000001']) {
      assert.equal((await request('GET', `history&page=${page}`, admin.sessionId)).status, 400);
    }
    assert.equal((await request('POST', 'login', null, { id: 'history-user', password: 'wrong' })).status, 401);
    assert.equal((await history.getHistory()).total, 0, 'failed login does not produce successful login event');
    const login = await request('POST', 'login', null, { id: 'history-user', password });
    assert.equal(login.status, 200);
    const sessionId = decodeURIComponent(login.headers['Set-Cookie'].split(';')[0].split('=')[1]);
    let response = await request('GET', 'history', admin.sessionId);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.equal(response.body.total, 1);
    assert.equal(response.body.events[0].type, 'login');
    assert.equal(response.body.events[0].occurredAt, now);
    assert.deepEqual(Object.keys(response.body.events[0]).sort(), ['id', 'name', 'occurredAt', 'type', 'userId']);
    assert.ok(!JSON.stringify(response.body).includes(sessionId));
    assert.ok(!JSON.stringify(response.body).includes(password));
    await request('POST', 'heartbeat', sessionId);
    assert.equal((await history.getHistory()).total, 1, 'heartbeat is not an authentication event');
    now += 1000;
    assert.equal((await request('POST', 'logout', sessionId)).status, 200);
    assert.equal((await request('POST', 'logout', sessionId)).status, 200);
    response = await request('GET', 'history', admin.sessionId);
    assert.equal(response.body.total, 2, 'duplicate logout does not duplicate events');
    assert.deepEqual(response.body.events.map((event) => event.type), ['logout', 'login']);
    assert.equal(response.body.events[0].occurredAt, now);
    assert.equal((await history.getHistory({ userId: 'history-user' })).total, 2);
    assert.equal((await history.getHistory({ userId: 'unknown' })).total, 0);

    const dayMs = 24 * 60 * 60 * 1000;
    const cutoff = now - 30 * dayMs;
    const oldUser = { id: 'retention-user', name: '보관검증' };
    await history.recordAuthEvent('login', oldUser, cutoff - dayMs);
    await history.recordAuthEvent('logout', oldUser, cutoff - 1);
    await history.recordAuthEvent('login', oldUser, cutoff);
    await history.recordAuthEvent('logout', oldUser, cutoff + 1);
    const staleTemporary = path.join(testRoot, 'auth-history', '2026-01-01.jsonl.tmp');
    fs.writeFileSync(staleTemporary, 'interrupted rewrite');
    await history.pruneHistory(now);
    assert.ok(!fs.existsSync(staleTemporary), 'interrupted rewrite files are cleaned up');
    assert.equal((await history.getHistory({ userId: oldUser.id }, now)).total, 2, '30-day cutoff is inclusive');
    const root = path.join(testRoot, 'auth-history');
    const contents = fs.readdirSync(root).map((name) => fs.readFileSync(path.join(root, name), 'utf8')).join('');
    const retained = contents.trim().split('\n').map((line) => JSON.parse(line));
    assert.ok(retained.every((event) => event.occurredAt >= cutoff), 'expired entries physically deleted including boundary-day records');
    assert.ok(!fs.existsSync(path.join(root, `${new Date(cutoff - dayMs).toISOString().slice(0, 10)}.jsonl`)));

    await Promise.all(Array.from({ length: 75 }, (_, index) => history.recordAuthEvent('login', { id: 'many', name: '동시저장' }, now - index)));
    const first = await history.getHistory({ userId: 'many', page: 1 }, now);
    const second = await history.getHistory({ userId: 'many', page: 2 }, now);
    assert.equal(first.total, 75);
    assert.equal(first.events.length, 50);
    assert.equal(second.events.length, 25);
    assert.equal(new Set([...first.events, ...second.events].map((event) => event.id)).size, 75);
    assert.ok(first.events[49].occurredAt >= second.events[0].occurredAt);
    const restarted = spawnSync(process.execPath, ['-e',
      `require('./api/_lib/auth-history-service').getHistory({userId:'many'}, ${now}).then(r => {if(r.total !== 75) process.exitCode=1;}).catch(() => {process.exitCode=1;});`,
    ], { cwd: path.resolve(__dirname, '..'), env: process.env, encoding: 'utf8' });
    assert.equal(restarted.status, 0, restarted.stderr || 'records persist in a new Node process');

    // A storage failure must not leave an unreported authenticated session or prevent logout.
    fs.renameSync(root, `${root}-backup`);
    fs.writeFileSync(root, 'unwritable history directory');
    const originalError = console.error;
    console.error = () => {};
    try {
      const failed = await request('POST', 'login', null, { id: 'history-user', password });
      assert.equal(failed.status, 500);
      assert.equal(failed.headers['Set-Cookie'], undefined);
      const logout = await request('POST', 'logout', user.sessionId);
      assert.equal(logout.status, 500);
      assert.equal(logout.body.authenticated, false);
      assert.equal((await request('GET', 'session', user.sessionId)).body.authenticated, false);
      assert.equal((await request('GET', 'history', admin.sessionId)).status, 500);
    } finally {
      console.error = originalError;
    }
    console.log('PASS: login/logout timestamps, admin-only history, invalid queries, deduped logout, no secrets, filtering, concurrent writes, pagination, 30-day physical retention, process restart, storage failures');
  } finally {
    Date.now = realNow;
    fs.rmSync(testRoot, { recursive: true, force: true });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
