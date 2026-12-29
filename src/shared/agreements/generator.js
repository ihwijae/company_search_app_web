// Agreements text generator and validation (shared, UI-agnostic)
import { needsLeaderBizNo } from './ownerCriteria.js';

const OWNER = {
  MOIS: '행정안전부 조달청',
  LH: '한국토지주택공사',
  KGAS: '한국가스공사',
};

function normalizeShare(v) {
  if (v === null || v === undefined) return NaN;
  const s = String(v).trim();
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function formatBizNo(bizNo) {
  const cleaned = String(bizNo || '').replace(/[^0-9]/g, '');
  if (cleaned.length === 10) {
    return `${cleaned.slice(0, 3)}-${cleaned.slice(3, 5)}-${cleaned.slice(5)}`;
  }
  return cleaned;
}

function hasDuplicateNames(item) {
  const names = [];
  if (item?.leader?.name) names.push(String(item.leader.name).trim());
  (item?.members || []).forEach(m => { if (m?.name) names.push(String(m.name).trim()); });
  const seen = new Set();
  for (const n of names) {
    if (!n) continue;
    if (seen.has(n)) return true;
    seen.add(n);
  }
  return false;
}

export function validateAgreement(item) {
  const errors = [];
  // if (!item?.noticeNo || !String(item.noticeNo).trim()) errors.push('공고번호를 입력하세요'); // 이 라인 제거
  if (!item?.title || !String(item.title).trim()) errors.push('공고명을 입력하세요');
  if (!item?.leader?.name || !String(item.leader.name).trim()) errors.push('대표사를 선택/입력하세요');
  const lShare = normalizeShare(item?.leader?.share);
  if (!Number.isFinite(lShare)) errors.push('대표사 지분(%)를 입력하세요');
  if ((item?.members || []).length > 4) errors.push('구성원은 최대 4명입니다.');

  if (hasDuplicateNames(item)) errors.push('대표사/구성원에 중복 업체가 있습니다.');

  return { ok: errors.length === 0, errors };
}

function isMOIS(owner) {
  const raw = String(owner || '').trim();
  if (!raw) return false;
  const upper = raw.toUpperCase();
  if (upper === 'MOIS') return true;
  return /행정|행안|조달/.test(raw);
}

function isLH(owner) {
  const s = String(owner || '');
  return /주택공사|LH/.test(s);
}

function isExpressway(owner) {
  const s = String(owner || '').trim();
  if (!s) return false;
  return /한국도로공사/.test(s) || /^EX$/i.test(s);
}

function isPPS(owner) {
  const s = String(owner || '');
  return /조달청|PPS/.test(s);
}

function isKGAS(owner) {
  const s = String(owner || '').trim();
  if (!s) return false;
  return /한국가스공사|가스공사/i.test(s) || /^KGAS$/i.test(s);
}

function isKRail(owner) {
  const s = String(owner || '').trim();
  if (!s) return false;
  return /국가철도/i.test(s) || /^KRAIL$/i.test(s);
}

function needsHeader(owner) {
  return !isMOIS(owner) && !isPPS(owner) && !isKRail(owner);
}

function leaderNeedsBizNo(owner) {
  return needsLeaderBizNo(owner);
}

function memberNeedsBizNo(owner) {
  if (isMOIS(owner)) return true; // MOIS: member biz no
  if (isLH(owner)) return false;  // LH: no member biz no
  if (isKGAS(owner)) return false; // KGAS: leader biz no only
  return true; // others: member biz no
}

export function formatSmsShare(share, shareIsPercent = false) {
  if (shareIsPercent) return share;
  const value = Number(share);
  return Number.isFinite(value) && value > 0 && value <= 1
    ? parseFloat((value * 100).toPrecision(12))
    : share;
}

export function generateOne(item, notices = [item]) {
  const lines = [];
  const owner = String(item.owner || '').trim();
  const ownerDisplayName = owner === 'LH'
    ? '한국토지주택공사'
    : (isKGAS(owner) ? '한국가스공사' : (isKRail(owner) ? '국가철도공단' : (isExpressway(owner) ? '한국도로공사' : owner)));
  const noticeLines = notices.map(({ noticeNo, title }) => [
    String(noticeNo || '').trim(), String(title || '').trim(),
  ].filter(Boolean).join(' ')).filter(Boolean);

  if (owner === 'LH' && notices.length === 1) {
    const [notice] = notices;
    lines.push([ownerDisplayName, String(notice.noticeNo || '').trim()].filter(Boolean).join(' '));
    const title = String(notice.title || '').trim();
    if (title) lines.push(title);
  } else {
    if (isKRail(owner) || needsHeader(owner)) lines.push(`[${ownerDisplayName}]`);
    lines.push(...noticeLines);
  }
  lines.push('');

  const leaderName = String(item.leader?.name || '').trim();
  const leaderShareRaw = item.leader?.share;
  if (leaderName && (leaderShareRaw !== null && leaderShareRaw !== undefined && leaderShareRaw !== '')) {
    const leaderShare = formatSmsShare(leaderShareRaw, item.leader.shareIsPercent);
    const leaderBiz = leaderNeedsBizNo(owner) && item.leader?.bizNo ? ` [${formatBizNo(item.leader.bizNo)}]` : '';
    lines.push(`${leaderName} ${leaderShare}%${leaderBiz}`);
  }

  const effectiveMembers = (item.members || [])
    .filter(m => String(m?.name || '').trim() && (m?.share !== null && m?.share !== undefined && m?.share !== ''));
  effectiveMembers.forEach(m => {
    const n = String(m?.name || '').trim();
    const s = formatSmsShare(m.share, m.shareIsPercent);
    const biz = memberNeedsBizNo(owner) && m?.bizNo ? ` [${formatBizNo(m.bizNo)}]` : '';
    lines.push(`${n} ${s}%${biz}`);
  });

  const splitMember = item?.splitMember && typeof item.splitMember === 'object'
    ? item.splitMember
    : null;
  if (splitMember) {
    const splitName = String(splitMember?.name || '').trim();
    const splitShareRaw = splitMember?.share;
    if (splitName && splitShareRaw !== null && splitShareRaw !== undefined && splitShareRaw !== '') {
      const splitShare = formatSmsShare(splitShareRaw, splitMember.shareIsPercent);
      const splitLabelRaw = String(splitMember?.label || '').trim();
      const splitLabel = splitLabelRaw || '분담';
      lines.push('');
      lines.push(`${splitLabel} : ${splitName} ${splitShare}%`);
    }
  }

  lines.push('');
  const leaderShareNum = Number(leaderShareRaw);
  const isSolo = !splitMember && Number.isFinite(leaderShareNum)
    && (leaderShareNum === 100 || (!item.leader?.shareIsPercent && leaderShareNum === 1))
    && effectiveMembers.length === 0;
  const closing = isSolo ? '입찰 참여 부탁드립니다.' : '협정 부탁드립니다.';
  lines.push(notices.length > 1 ? `총 ${notices.length}건, ${closing}` : closing);
  return lines.join('\n');
}

export function joinSmsTexts(texts) {
  return texts.join('\n\n---------------------\n\n');
}

export function generateMany(items) {
  return joinSmsTexts((items || []).map((item) => generateOne(item)));
}

export function helpers() {
  return { hasDuplicateNames };
}
