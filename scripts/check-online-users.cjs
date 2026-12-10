const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'online-users-check-'));
process.env.COMPANY_SEARCH_APP_DATA_ROOT = testRoot;
const auth = require('../api/_lib/auth-store');
const handler = require('../api/auth');

async function request(method, action, sessionId) {
  const req = Readable.from([]);
  req.method = method;
  req.url = `/api/auth?action=${action}`;
  req.headers = { cookie: sessionId ? `${auth.SESSION_COOKIE_NAME}=${sessionId}` : '' };
  const headers = {};
  let result;
  const res = {
    setHeader(key, value) { headers[key] = value; },
    end(body) { result = { status: this.statusCode, headers, body: JSON.parse(body) }; },
  };
  await handler(req, res);
  return result;
}

async function main() {
  const originalNow = Date.now;
  let now = originalNow();
  Date.now = () => now;
  try {
    const admin = auth.createSession({ id: 'test-admin', name: '관리자', role: 'admin' });
    const user = auth.createSession({ id: 'test-user', name: '이용자', role: 'user' });
    const duplicate = auth.createSession({ id: 'test-user', name: '이용자', role: 'user' });
    assert.equal((await request('GET', 'online-users')).status, 401);
    assert.equal((await request('POST', 'heartbeat')).status, 401);
    assert.equal((await request('GET', 'online-users', user.sessionId)).status, 403);
    let response = await request('GET', 'online-users', admin.sessionId);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.equal(response.body.users.length, 2, 'same user in multiple sessions counts once');
    assert.deepEqual(Object.keys(response.body.users[0]).sort(), ['id', 'lastSeenAt', 'loginAt', 'name']);
    assert.ok(!JSON.stringify(response.body).includes(admin.sessionId), 'no session tokens exposed');

    now += 119_999;
    assert.equal((await request('POST', 'heartbeat', admin.sessionId)).status, 200);
    assert.equal((await request('GET', 'online-users', admin.sessionId)).body.users.length, 2);
    now += 1;
    assert.equal((await request('GET', 'online-users', admin.sessionId)).body.users.length, 1, 'timeout removes disconnected users without expiring login');
    assert.equal((await request('GET', 'session', user.sessionId)).body.authenticated, true);
    assert.equal((await request('GET', 'online-users', admin.sessionId)).body.users.length, 1, 'session check alone does not mark presence');
    await request('POST', 'heartbeat', duplicate.sessionId);
    response = await request('GET', 'online-users', admin.sessionId);
    assert.equal(response.body.users.length, 2, 'heartbeat restores presence');
    assert.equal(response.body.users.find((entry) => entry.id === 'test-user').lastSeenAt, now);
    const anotherDevice = auth.createSession({ id: 'test-user', name: '이용자', role: 'user' });
    await request('POST', 'logout', anotherDevice.sessionId);
    assert.equal((await request('GET', 'online-users', admin.sessionId)).body.users.length, 2, 'logout on one device keeps other active devices online');
    await request('POST', 'logout', duplicate.sessionId);
    assert.equal((await request('GET', 'online-users', admin.sessionId)).body.users.length, 1);
    await request('POST', 'heartbeat', user.sessionId);
    await request('POST', 'logout', admin.sessionId);
    assert.equal((await request('GET', 'online-users', admin.sessionId)).status, 401);
    now += auth.SESSION_TTL_MS;
    assert.equal((await request('POST', 'heartbeat', user.sessionId)).status, 401, 'heartbeat cannot extend session lifetime');
    assert.equal((await request('GET', 'session', user.sessionId)).body.authenticated, false);
    console.log('PASS: admin authorization, unauthenticated requests, deduplication, timeout boundary, reconnect, logout, expiry, no token exposure, no cache');
  } finally {
    Date.now = originalNow;
    fs.rmSync(testRoot, { recursive: true, force: true });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
