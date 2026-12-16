const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');

const project = { owner: 'LH', number: '2026-001' };
const target = { recipientId: 1, vendorName: '테스트건설', to: 'A <a@example.test>, B <b@example.test>' };
const connection = { host: 'mail.example.test', auth: { user: 'sender@example.test', pass: 'fixture' } };
const message = {
  ...target, from: connection.auth.user, subject: 'fixture',
  attachments: [{ filename: 'fixture.txt', content: 'fixture' }],
};

async function call(action, payload) {
  const handlerPath = require.resolve('../api/mail');
  delete require.cache[handlerPath];
  const handler = require(handlerPath);
  const request = Readable.from([JSON.stringify({ payload })]);
  Object.assign(request, { method: 'POST', url: `/api/mail?action=${action}` });
  let result;
  const response = { setHeader() {}, end(body) { result = JSON.parse(body); } };
  await handler(request, response);
  assert.equal(response.statusCode, 200, result?.message);
  return result;
}

const statuses = (result) => result.deliveries.map(({ status }) => status);

async function verifyRestart() {
  const result = await call('delivery-status', { project, targets: [target] });
  assert.deepEqual(statuses(result.results[0]), ['completed', 'completed']);
  const interrupted = { ...target, vendorName: '서버 중단' };
  const afterCrash = await call('delivery-status', { project, targets: [interrupted] });
  assert.deepEqual(statuses(afterCrash.results[0]), ['unknown', 'pending']);
}

async function main() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'mail-dispatch-'));
  process.env.COMPANY_SEARCH_APP_DATA_ROOT = root;
  const nodemailer = require('nodemailer');
  const calls = [];
  let deliver = (mail) => ({
    accepted: mail.envelope.to.slice(0, 1), rejected: mail.envelope.to.slice(1), messageId: 'first',
  });
  nodemailer.createTransport = () => ({
    async sendMail(mail) {
      calls.push(mail.envelope.to);
      assert.ok(mail.to.startsWith(target.to));
      assert.equal(mail.attachments.length, 1);
      return deliver(mail);
    },
    close() {},
  });

  try {
    const send = (overrides = {}) => call('send-delivery', { project, connection, message, ...overrides });
    const partial = await send();
    assert.deepEqual(statuses(partial), ['completed', 'failed']);
    assert.deepEqual(calls, [['a@example.test', 'b@example.test']]);

    deliver = (mail) => ({ accepted: mail.envelope.to, messageId: 'retry' });
    const retry = await send();
    assert.deepEqual(statuses(retry), ['completed', 'completed']);
    assert.deepEqual(calls[1], ['b@example.test']);
    assert.equal((await send({ message: { ...message, recipientId: 42 } })).skipped, true);
    assert.equal(calls.length, 2);

    const another = { ...message, vendorName: '다른 회사' };
    const failure = await send({ message: { ...another, attachments: [] } });
    assert.deepEqual(statuses(failure), ['failed', 'failed']);
    assert.equal(calls.length, 2);

    let started;
    let release;
    const startedSending = new Promise((resolve) => { started = resolve; });
    const delayedResponse = new Promise((resolve) => { release = resolve; });
    deliver = async (mail) => {
      started();
      await delayedResponse;
      return { accepted: mail.envelope.to, messageId: 'concurrent' };
    };
    const inProgress = send({ message: another });
    await startedSending;
    const concurrent = await send({ message: another });
    assert.equal(concurrent.skipped, true);
    assert.deepEqual(statuses(concurrent), ['sending', 'sending']);
    release();
    assert.deepEqual(statuses(await inProgress), ['completed', 'completed']);
    assert.equal(calls.length, 3);

    const uncertain = { ...message, vendorName: '응답 유실' };
    deliver = () => { throw Object.assign(new Error('lost response'), { code: 'ETIMEDOUT', command: 'CONN' }); };
    const unknown = await send({ message: uncertain });
    assert.deepEqual(statuses(unknown), ['unknown', 'unknown']);
    assert.equal((await send({ message: uncertain })).skipped, true);

    await call('resolve-delivery', {
      project, target: uncertain, address: 'a@example.test',
      attempt: unknown.deliveries[0].attempt, status: 'failed',
    });
    deliver = (mail) => ({ accepted: mail.envelope.to, messageId: 'confirmed retry' });
    const expanded = { ...uncertain, to: `${uncertain.to}, c@example.test` };
    assert.deepEqual(statuses(await send({ message: expanded })), ['completed', 'unknown', 'completed']);
    assert.deepEqual(calls.at(-1), ['a@example.test', 'c@example.test']);

    const { transact } = require('../api/_lib/mail-dispatch/store');
    await transact(({ put }) => put(JSON.stringify(['lh', 'number', '2026-001']), '서버 중단',
      'a@example.test', { status: 'sending', attempt: 'process-stopped' }));
    delete require.cache[require.resolve('../api/_lib/mail-dispatch/service')];
    delete require.cache[require.resolve('../api/_lib/mail-dispatch/store')];
    await verifyRestart();
    console.log('Mail dispatch verified: partial retry, duplicate requests, attachment failure, lost response, restart.');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
