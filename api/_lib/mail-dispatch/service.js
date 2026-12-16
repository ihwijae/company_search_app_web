const { randomUUID } = require('node:crypto');
const { domainToASCII } = require('node:url');
const addressparser = require('nodemailer/lib/addressparser');
const { sendTrackedMail, cleanupStoredAttachments } = require('../../../src/main/features/mail/smtpService');
const { transact } = require('./store');

const activeAttempts = new Set();
const normalize = (value) => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

function projectKey(project = {}) {
  const owner = normalize(project.owner);
  const number = normalize(project.number);
  const draft = normalize(project.draft);
  if (!owner || (!number && !draft)) throw new Error('발주처와 공고 정보를 확인해 주세요.');
  return JSON.stringify([owner, number ? 'number' : 'draft', number || draft]);
}

function addressKey(value) {
  const address = String(value || '').trim();
  const at = address.lastIndexOf('@');
  const domain = domainToASCII(address.slice(at + 1));
  return at > 0 && domain ? `${address.slice(0, at).toLowerCase()}@${domain.toLowerCase()}` : '';
}

function deliveryTarget(target = {}) {
  const vendor = normalize(target.vendorName);
  const addresses = new Map();
  for (const { address } of addressparser(String(target.to || ''), { flatten: true })) {
    const key = addressKey(address);
    if (key && !addresses.has(key)) addresses.set(key, address);
  }
  return { vendor, addresses };
}

function deliveryStatus(row) {
  if (!row) return 'pending';
  return row.status === 'sending' && !activeAttempts.has(row.attempt) ? 'unknown' : row.status;
}

function describe(target, project, get) {
  const { vendor, addresses } = deliveryTarget(target);
  return Array.from(addresses, ([key, address]) => {
    const row = get(project, vendor, key);
    return { address, status: deliveryStatus(row), attempt: row?.attempt, error: row?.error };
  });
}

async function getDeliveryStatuses(payload) {
  const project = projectKey(payload.project);
  return transact(({ get }) => payload.targets.map((target) => ({
    recipientId: target.recipientId,
    deliveries: describe(target, project, get),
  })));
}

async function resolveDelivery(payload) {
  const project = projectKey(payload.project);
  const { vendor, addresses } = deliveryTarget(payload.target);
  const key = addressKey(payload.address);
  if (!addresses.has(key) || !['completed', 'failed'].includes(payload.status)) {
    throw new Error('확인할 수신 주소와 발송 상태를 다시 확인해 주세요.');
  }
  return transact(({ get, put }) => {
    const row = get(project, vendor, key);
    if (!row || deliveryStatus(row) !== 'unknown' || row.attempt !== payload.attempt) {
      throw new Error('발송 상태가 바뀌었습니다. 새로고침 후 다시 확인해 주세요.');
    }
    put(project, vendor, key, { ...row, status: payload.status, error: null });
    return describe(payload.target, project, get);
  });
}

function failureStatus(error) {
  if (error?.beforeSmtp || error?.syscall === 'connect' || ['EAUTH', 'EDNS'].includes(error?.code)) return 'failed';
  const rejected = error?.responseCode >= 400 && error?.responseCode < 600;
  return rejected && ['DATA', 'MAIL FROM', 'RCPT TO', 'EHLO', 'HELO'].includes(error.command)
    ? 'failed' : 'unknown';
}

async function sendDelivery(payload) {
  const { message, connection } = payload;
  const attempt = randomUUID();
  activeAttempts.add(attempt);
  try {
    const project = projectKey(payload.project);
    const { vendor, addresses } = deliveryTarget(message);
    if (addresses.size === 0) throw new Error('유효한 수신 이메일 주소가 없습니다.');
    const claimed = await transact(({ get, put }) => {
      const keys = [];
      for (const key of addresses.keys()) {
        if (!['pending', 'failed'].includes(deliveryStatus(get(project, vendor, key)))) continue;
        put(project, vendor, key, { status: 'sending', attempt });
        keys.push(key);
      }
      return keys;
    });
    if (!claimed.length) {
      return { deliveries: await transact(({ get }) => describe(message, project, get)), skipped: true };
    }

    let info;
    let sendError;
    try {
      info = await sendTrackedMail(connection, message, claimed.map((key) => addresses.get(key)));
    } catch (error) {
      sendError = error;
    }
    const accepted = new Set((info?.accepted || []).map(addressKey));
    const rejected = new Set((info?.rejected || sendError?.rejected || []).map(addressKey));
    const reasons = new Map((info?.rejectedErrors || sendError?.rejectedErrors || [])
      .map((error) => [addressKey(error.recipient), error.message]));
    return await transact(({ get, put }) => {
      for (const key of claimed) {
        const status = accepted.has(key) ? 'completed'
          : rejected.has(key) ? 'failed'
            : failureStatus(sendError);
        const error = reasons.get(key) || sendError?.message;
        put(project, vendor, key, {
          status, attempt,
          messageId: status === 'completed' ? info?.messageId : null,
          error: status === 'completed' ? null : error?.slice(0, 500),
        });
      }
      return { deliveries: describe(message, project, get), attempt, skipped: false };
    });
  } finally {
    activeAttempts.delete(attempt);
    await cleanupStoredAttachments(message.attachments.map((attachment) => attachment?.pathname)
      .filter((pathname) => typeof pathname === 'string' && /^\d+-[\da-f-]{36}-[^/\\]+$/i.test(pathname)));
  }
}

module.exports = { getDeliveryStatuses, sendDelivery, resolveDelivery };
