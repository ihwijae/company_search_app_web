import { normalizeRegionName } from '../regionNormalizer.js';
import { extractAmountValue, getBizNo, getCompanyName, getRegionLabel, normalizeBizNo } from './boardCandidateFields.js';
import { REGION_IMPORTED_FLAG } from './placement/regionImport.js';

const normalizeRuleEntry = (entry = {}) => ({
  bizNo: entry.bizNo ? String(entry.bizNo) : '',
  name: entry.name ? String(entry.name) : '',
  note: entry.note ? String(entry.note) : '',
  region: entry.region ? String(entry.region) : '',
  snapshot: entry.snapshot && typeof entry.snapshot === 'object' ? { ...entry.snapshot } : null,
});

const isRegionExplicitlySelected = (candidate) => {
  if (!candidate || typeof candidate !== 'object') return false;
  const flagKeys = ['regionSelected', 'isRegionSelected', '_regionSelected', 'selectedRegion'];
  for (const key of flagKeys) {
    if (candidate[key] === true || candidate[key] === 'Y') return true;
  }
  const textKeys = ['지역선택', '지역지정'];
  for (const key of textKeys) {
    const value = candidate[key];
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '선택' || trimmed === 'Y' || trimmed === '사용') return true;
    }
  }
  return false;
};

const buildEntryUid = (prefix, candidate, index, seen) => {
  const rawId = candidate?.id
    || candidate?.bizNo
    || candidate?.사업자번호
    || candidate?.companyCode
    || candidate?.companyId
    || candidate?.['검색된 회사']
    || candidate?.['업체명']
    || `${prefix}-${index}`;
  const base = `${prefix}-${String(rawId).trim() || index}`;
  const count = seen.get(base) || 0;
  const uid = count === 0 ? base : `${base}-${count + 1}`;
  seen.set(base, count + 1);
  return uid;
};

export function buildDutyRegionSet(dutyRegions) {
  const entries = Array.isArray(dutyRegions) ? dutyRegions : [];
  return new Set(entries.map(normalizeRegionName).filter(Boolean));
}

export function isCompanyInDutyRegion(company, dutyRegionSet) {
  if (!company) return false;
  if (dutyRegionSet.size === 0) return false;
  const region = normalizeRegionName(getRegionLabel(company));
  if (!region) return false;
  if (dutyRegionSet.has(region)) return true;
  for (const entry of dutyRegionSet.values()) {
    if (region.startsWith(entry) || entry.startsWith(region)) return true;
  }
  return false;
}

function buildRegionCandidateKeys(regionCandidates) {
  const bizSet = new Set();
  const nameSet = new Set();
  regionCandidates.forEach((candidate) => {
    const bizNo = normalizeBizNo(getBizNo(candidate));
    if (bizNo) bizSet.add(bizNo);
    const nameKey = String(getCompanyName(candidate) || '').trim().toLowerCase();
    if (nameKey) nameSet.add(nameKey);
  });
  return { bizSet, nameSet };
}

function buildRuleMap(alwaysIncludeItems) {
  const map = new Map();
  alwaysIncludeItems.forEach((entry) => {
    const bizKey = normalizeBizNo(entry.bizNo);
    const nameKey = String(entry.name || '').trim().toLowerCase();
    if (bizKey && !map.has(`biz:${bizKey}`)) map.set(`biz:${bizKey}`, entry);
    if (nameKey && !map.has(`name:${nameKey}`)) map.set(`name:${nameKey}`, entry);
  });
  return map;
}

function buildRepresentativeEntries({ representativeCandidates, pinnedSet, alwaysIncludeItems, isDutyRegionCompany, regionCandidateKeys }) {
  const alwaysIncludeMap = buildRuleMap(alwaysIncludeItems);
  const seen = new Map();
  const matchedRuleBiz = new Set();
  const repEntries = representativeCandidates.map((candidate, index) => {
    const bizNo = normalizeBizNo(getBizNo(candidate));
    const nameKey = String(getCompanyName(candidate) || '').trim().toLowerCase();
    const pinnedEntry = (bizNo && alwaysIncludeMap.get(`biz:${bizNo}`))
      || (nameKey && alwaysIncludeMap.get(`name:${nameKey}`))
      || null;
    const pinnedByRule = !!pinnedEntry;
    if (pinnedByRule && bizNo) matchedRuleBiz.add(bizNo);
    return {
      uid: buildEntryUid('rep', candidate, index, seen),
      candidate,
      type: 'representative',
      pinned: pinnedSet.has(candidate?.id) || pinnedByRule,
      ruleSnapshot: pinnedEntry?.snapshot || null,
    };
  });

  const regionExtras = [];

  let syntheticIndex = representativeCandidates.length;
  alwaysIncludeItems.forEach((item) => {
    const bizNo = normalizeBizNo(item.bizNo);
    const nameKey = String(item.name || '').trim().toLowerCase();
    const alreadyRepresented = (bizNo && (matchedRuleBiz.has(bizNo) || regionCandidateKeys.bizSet.has(bizNo)))
      || repEntries.some((entry) => {
        const entryBiz = normalizeBizNo(getBizNo(entry.candidate));
        const entryName = String(getCompanyName(entry.candidate) || '').trim().toLowerCase();
        if (bizNo && entryBiz === bizNo) return true;
        if (nameKey && entryName === nameKey) return true;
        return false;
      })
      || (nameKey && regionCandidateKeys.nameSet.has(nameKey));
    if (alreadyRepresented) return;

    const snapshot = item.snapshot && typeof item.snapshot === 'object' ? { ...item.snapshot } : null;
    let candidate;
    if (snapshot) {
      candidate = { ...snapshot };
      if (!candidate['검색된 회사'] && item.name) candidate['검색된 회사'] = item.name;
      if (!candidate['사업자번호'] && bizNo) candidate['사업자번호'] = bizNo;
    } else {
      candidate = {
        bizNo: item.bizNo || '',
        사업자번호: item.bizNo || '',
        name: item.name || item.bizNo || '대표사',
        업체명: item.name || item.bizNo || '대표사',
        '검색된 회사': item.name || item.bizNo || '대표사',
        대표지역: item.region || '',
        region: item.region || '',
        note: item.note || '',
      };
    }
    candidate.id = candidate.id || (bizNo ? `rules:${bizNo}` : undefined);
    candidate._synthetic = true;
    const canonicalSipyung = candidate._sipyung ?? extractAmountValue(
      candidate,
      ['_sipyung', 'sipyung', '시평', '시평액', '시평액(원)', '시평금액', '기초금액', '기초금액(원)'],
      [['시평', '심평', 'sipyung', '기초금액', '추정가격', '시평총액']]
    );
    if (canonicalSipyung !== null && canonicalSipyung !== undefined) candidate._sipyung = canonicalSipyung;
    const canonicalPerformance = candidate._performance5y ?? candidate._performance3y ?? extractAmountValue(
      candidate,
      ['_performance5y', 'performance5y', '_performance3y', 'performance3y', '5년 실적', '5년실적', '5년 실적 합계', '최근5년실적', '최근5년실적합계', '5년실적금액', '최근5년시공실적', '3년 실적', '3년실적', '3년 실적 합계', '최근3년실적', '최근3년실적합계', '3년실적금액', '최근3년시공실적'],
      [['5년실적', '최근5년', 'fiveyear', 'performance5', '시공실적'], ['3년실적', '최근3년', 'threeyear', 'performance3', '시공실적']]
    );
    if (canonicalPerformance !== null && canonicalPerformance !== undefined) candidate._performance5y = canonicalPerformance;
    const canonicalScore = candidate._score ?? extractAmountValue(
      candidate,
      ['_score', 'score', 'totalScore', '총점', '평균점수', '적격점수', '종합점수', '평가점수'],
      [['총점', '평균점수', 'score', '점수', '적격점수', '종합점수', '평가점수']]
    );
    if (canonicalScore !== null && canonicalScore !== undefined) candidate._score = canonicalScore;
    const canonicalShare = candidate._share ?? extractAmountValue(
      candidate,
      ['_share', '_pct', 'candidateShare', 'share', '지분', '기본지분'],
      [['지분', 'share', '비율']]
    );
    if (canonicalShare !== null && canonicalShare !== undefined) candidate._share = canonicalShare;

    const candidateIsRegion = isDutyRegionCompany(candidate);

    const entryMeta = {
      candidate,
      pinned: true,
      synthetic: true,
      index: syntheticIndex,
    };

    if (candidateIsRegion) {
      regionExtras.push(entryMeta);
    } else {
      const entry = {
        uid: buildEntryUid('rep-rule', candidate, syntheticIndex, seen),
        candidate,
        type: 'representative',
        pinned: true,
        synthetic: true,
      };
      repEntries.push(entry);
    }

    syntheticIndex += 1;
  });

  return { representativeEntries: repEntries, extraRegionCandidates: regionExtras };
}

function selectRegionCandidates(regionCandidates, pinnedSet) {
  const pinnedMatches = regionCandidates.filter((candidate) => pinnedSet.has(candidate?.id));
  const explicit = regionCandidates.filter((candidate) => isRegionExplicitlySelected(candidate));
  const selected = pinnedMatches.length > 0 ? pinnedMatches : (explicit.length > 0 ? explicit : regionCandidates);
  const selectedSet = new Set(selected);
  return regionCandidates.filter((candidate) => selectedSet.has(candidate) || candidate[REGION_IMPORTED_FLAG]);
}

function buildRegionEntries(selectedRegionCandidates, extraRegionCandidates, pinnedSet) {
  const seen = new Map();
  const base = selectedRegionCandidates.map((candidate, index) => ({
    uid: buildEntryUid('region', candidate, index, seen),
    candidate,
    type: 'region',
    pinned: pinnedSet.has(candidate?.id),
  }));

  let syntheticIndex = selectedRegionCandidates.length;
  const extras = extraRegionCandidates.map((meta) => {
    const entry = meta || {};
    const candidate = entry.candidate;
    const uid = buildEntryUid('region-rule', candidate, syntheticIndex, seen);
    syntheticIndex += 1;
    return {
      uid,
      candidate,
      type: 'region',
      pinned: true,
      synthetic: true,
    };
  });

  return [...base, ...extras];
}

function buildParticipantMap(representativeEntries, regionEntries) {
  const map = new Map();
  representativeEntries.forEach((entry) => {
    let mergedCandidate = entry.candidate;
    if (entry.ruleSnapshot) {
      mergedCandidate = { ...entry.ruleSnapshot, ...mergedCandidate };
    }
    if (mergedCandidate?.snapshot && typeof mergedCandidate.snapshot === 'object') {
      mergedCandidate = { ...mergedCandidate.snapshot, ...mergedCandidate };
    }
    map.set(entry.uid, { ...entry, candidate: mergedCandidate });
  });
  regionEntries.forEach((entry) => {
    let mergedCandidate = entry.candidate;
    if (mergedCandidate?.snapshot && typeof mergedCandidate.snapshot === 'object') {
      mergedCandidate = { ...mergedCandidate.snapshot, ...mergedCandidate };
    }
    map.set(entry.uid, { ...entry, candidate: mergedCandidate });
  });
  return map;
}

// Saved group assignments reference these UIDs. Keep their construction identical for live and saved boards.
export function buildBoardParticipants({ candidates, pinned, excluded, alwaysInclude, dutyRegionSet }) {
  const pinnedSet = new Set(pinned || []);
  const excludedSet = new Set(excluded || []);
  const isDutyRegionCompany = (company) => isCompanyInDutyRegion(company, dutyRegionSet);
  const activeCandidates = (candidates || []).filter((candidate) => candidate && !excludedSet.has(candidate.id));
  const representativeCandidates = activeCandidates.filter((candidate) => !isDutyRegionCompany(candidate));
  const regionCandidates = activeCandidates.filter(isDutyRegionCompany);
  const alwaysIncludeItems = Array.isArray(alwaysInclude)
    ? alwaysInclude.filter((item) => item && (item.bizNo || item.name)).map(normalizeRuleEntry)
    : [];
  const { representativeEntries, extraRegionCandidates } = buildRepresentativeEntries({
    representativeCandidates, pinnedSet, alwaysIncludeItems, isDutyRegionCompany,
    regionCandidateKeys: buildRegionCandidateKeys(regionCandidates),
  });
  const selectedRegionCandidates = selectRegionCandidates(regionCandidates, pinnedSet);
  const regionEntries = buildRegionEntries(selectedRegionCandidates, extraRegionCandidates, pinnedSet);
  return {
    representativeEntries,
    regionEntries,
    participantMap: buildParticipantMap(representativeEntries, regionEntries),
  };
}

export const DEFAULT_GROUP_SIZE = 5;

export function resolveBoardGroupSize(groupSize) {
  const parsed = Number(groupSize);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_GROUP_SIZE;
  return Math.max(1, Math.floor(parsed));
}

export function resolveBoardParticipantLimit(participantLimit, groupSize) {
  const parsed = Number(participantLimit);
  if (!Number.isFinite(parsed) || parsed <= 0) return Math.min(DEFAULT_GROUP_SIZE, groupSize);
  return Math.min(Math.max(Math.floor(parsed), 2), Math.min(5, groupSize));
}

export function isSplitAssignmentSlot(slotIndex, isLhSplitMode, participantLimit) {
  return isLhSplitMode && participantLimit === 5 && Number(slotIndex) === 4;
}
