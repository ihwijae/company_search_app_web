import React from 'react';
import { loadPersisted, savePersisted } from '../../../../shared/persistence.js';
import agreementsRulesClient from '../../../../shared/agreementsRulesClient.js';

const DEFAULT_GROUP_SIZE = 5;
const DEFAULT_OWNER_ID = 'LH';
const DEFAULT_FILE_TYPE = 'eung';
const AGREEMENT_BOARD_DRAFT_KEY = 'agreementBoard:draft';
const AGREEMENT_CANDIDATE_LISTED_FLAG = '_agreementCandidateListed';

const AgreementBoardContext = React.createContext(null);

const initialState = {
  open: false,
  inlineMode: false,
  candidates: [],
  pinned: [],
  excluded: [],
  groupAssignments: [],
  groupShares: [],
  groupShareRawInputs: [],
  groupContractShares: [],
  groupCredibility: [],
  groupTechnicianScores: [],
  groupApprovals: [],
  groupManagementBonus: [],
  groupQualityScores: [],
  technicianEntriesByTarget: {},
  dutyRegions: [],
  groupSize: DEFAULT_GROUP_SIZE,
  title: '협정보드',
  ownerId: DEFAULT_OWNER_ID,
  fileType: DEFAULT_FILE_TYPE,
  rangeId: null,
  alwaysInclude: [],
  bidDeadline: '',
  regionDutyRate: '',
  participantLimit: DEFAULT_GROUP_SIZE,
  noticeNo: '',
  noticeTitle: '',
  industryLabel: '',
  splitIndustryLabel: '',
  splitEntryAmount: '',
  baseAmount: '',
  baseAmountMode: 'auto',
  estimatedAmount: '',
  bidAmount: '',
  bidAmountMode: 'auto',
  ratioBaseAmount: '',
  bidRate: '',
  adjustmentRate: '',
  netCostBonusOverride: '',
  performanceCoefficient: '',
  regionAdjustmentCoefficient: '',
  entryAmount: '',
  entryMode: 'none',
  netCostAmount: '',
  aValue: '',
  memoHtml: '',
  checkedCompanyKeys: [],
  smsStatus: 'pending',
  smsCompletedAt: '',
};

const normalizeRuleEntry = (item = {}) => ({
  bizNo: typeof item.bizNo === 'number' ? String(item.bizNo) : String(item.bizNo || '').trim(),
  name: String(item.name || '').trim(),
  note: String(item.note || '').trim(),
  region: String(item.region || '').trim(),
  snapshot: item.snapshot && typeof item.snapshot === 'object' ? { ...item.snapshot } : null,
});

const normalizeBizNo = (value) => (value ? String(value).replace(/[^0-9]/g, '') : '');

const normalizeFileTypeToken = (value) => {
  if (value === undefined || value === null) return '';
  const token = String(value).trim();
  if (!token) return '';
  const lowered = token.toLowerCase();
  if (lowered === 'eung' || token === '전기' || token === '전기공사') return 'eung';
  if (lowered === 'tongsin' || token === '통신' || token === '통신공사') return 'tongsin';
  if (lowered === 'sobang' || token === '소방' || token === '소방시설') return 'sobang';
  if (lowered === 'all' || token === '전체') return 'all';
  return lowered;
};

const extractAmountValue = (candidate, directKeys = [], keywordGroups = []) => {
  const direct = directKeys.find((key) => {
    const value = candidate[key];
    if (value !== undefined && value !== null && value !== '') {
      candidate[key] = value;
      return true;
    }
    if (candidate.snapshot && candidate.snapshot[key] !== undefined && candidate.snapshot[key] !== null && candidate.snapshot[key] !== '') {
      candidate[key] = candidate.snapshot[key];
      return true;
    }
    return false;
  });
  if (direct) return candidate[direct];
  const sources = [candidate, candidate?.snapshot].filter(Boolean);
  for (const source of sources) {
    for (const keywords of keywordGroups) {
      for (const key of Object.keys(source)) {
        if (typeof key !== 'string') continue;
        const normalized = key.replace(/\s+/g, '').toLowerCase();
        if (!normalized) continue;
        if (keywords.some((keyword) => normalized.includes(keyword))) {
          const value = source[key];
          if (value !== undefined && value !== null && value !== '') return value;
        }
      }
    }
  }
  return null;
};

const buildCandidateFromSearchEntry = (entry) => {
  if (!entry) return null;
  const snapshot = entry.snapshot && typeof entry.snapshot === 'object' ? { ...entry.snapshot } : {};
  const entryType = normalizeFileTypeToken(entry.fileType || entry._file_type || snapshot._file_type);
  if (entryType && entryType !== 'all') {
    snapshot._file_type = entryType;
  }
  const rawBizNo = entry.bizNo
    || snapshot.bizNo
    || snapshot.BizNo
    || snapshot['사업자번호']
    || snapshot['사업자 번호']
    || snapshot['사업자등록번호']
    || snapshot['사업자 등록번호']
    || snapshot['법인등록번호']
    || snapshot['법인 등록번호']
    || snapshot['법인번호']
    || snapshot['법인 번호']
    || '';
  const bizNoNormalized = normalizeBizNo(rawBizNo);
  const resolvedName = (entry.name
    || snapshot['검색된 회사']
    || snapshot['업체명']
    || snapshot['회사명']
    || snapshot.companyName
    || snapshot.name
    || '')
    .toString()
    .trim();
  const forcedCandidateId = String(entry?._force_candidate_id || '').trim();
  const baseId = bizNoNormalized || resolvedName || `search-${Date.now()}`;
  const typePrefix = entryType ? `${entryType}:` : '';
  const candidate = {
    id: forcedCandidateId || `search:${typePrefix}${baseId}`,
    bizNo: bizNoNormalized,
    name: resolvedName || baseId || '대표사',
    snapshot,
    region: snapshot['대표지역'] || snapshot['지역'] || '',
    source: 'search',
    _forceRepresentative: true,
  };
  if (entry._is_temp_company || snapshot._is_temp_company) {
    candidate._is_temp_company = true;
    candidate._temp_company_id = entry._temp_company_id || snapshot._temp_company_id || null;
  }

  if (entry?.[AGREEMENT_CANDIDATE_LISTED_FLAG] === true) {
    candidate[AGREEMENT_CANDIDATE_LISTED_FLAG] = true;
  }

  const sipyungValue = extractAmountValue(
    candidate,
    ['_sipyung', 'sipyung', '시평', '시평액', '시평액(원)', '시평금액', '기초금액', '기초금액(원)'],
    [['시평', '심평', 'sipyung', '기초금액', '추정가격', '시평총액']]
  );
  if (sipyungValue !== null && sipyungValue !== undefined && sipyungValue !== '') candidate._sipyung = sipyungValue;

  const perfValue = extractAmountValue(
    candidate,
    ['_performance5y', 'performance5y', '5년 실적', '5년실적', '5년 실적 합계', '최근5년실적', '최근5년실적합계', '5년실적금액', '최근5년시공실적'],
    [['5년실적', '최근5년', 'fiveyear', 'performance5', '시공실적']]
  );
  if (perfValue !== null && perfValue !== undefined && perfValue !== '') candidate._performance5y = perfValue;

  const scoreValue = extractAmountValue(
    candidate,
    ['_score', 'score', 'totalScore', '총점', '평균점수', '적격점수', '종합점수', '평가점수'],
    [['총점', '평균점수', 'score', '점수', '적격점수', '종합점수', '평가점수']]
  );
  if (scoreValue !== null && scoreValue !== undefined && scoreValue !== '') candidate._score = scoreValue;

  return candidate;
};

const stripCandidateComputedFields = (candidate) => {
  if (!candidate || typeof candidate !== 'object') return candidate;
  const clone = { ...candidate };
  delete clone._agreementManagementScore;
  delete clone._agreementManagementScoreVersion;
  delete clone._agreementPerformanceScore;
  delete clone._agreementPerformanceMax;
  delete clone._agreementPerformanceCapVersion;
  return clone;
};

const sanitizeCandidatesList = (list) => (
  Array.isArray(list)
    ? list.map((item) => (item && typeof item === 'object' ? stripCandidateComputedFields(item) : item))
    : list
);

const getCandidateBizNo = (candidate = {}) => normalizeBizNo(
  candidate?.bizNo
  || candidate?.biz_no
  || candidate?.bizno
  || candidate?.businessNumber
  || candidate?.['사업자번호']
  || candidate?.['사업자 번호']
  || candidate?.['사업자등록번호']
  || candidate?.snapshot?.bizNo
  || candidate?.snapshot?.BizNo
  || candidate?.snapshot?.businessNumber
  || candidate?.snapshot?.['사업자번호']
  || candidate?.snapshot?.['사업자 번호']
  || candidate?.snapshot?.['사업자등록번호']
  || ''
);

const buildCandidateIdentityKey = (candidate = {}) => {
  const bizNo = getCandidateBizNo(candidate);
  if (bizNo) return `biz:${bizNo}`;
  const id = String(candidate?.id || '').trim();
  if (id) return `id:${id}`;
  const name = String(
    candidate?.name
    || candidate?.['검색된 회사']
    || candidate?.['업체명']
    || candidate?.snapshot?.['검색된 회사']
    || candidate?.snapshot?.['업체명']
    || ''
  ).trim().toLowerCase();
  return name ? `name:${name}` : '';
};

const ensureUniqueCandidateId = (candidate, existingIds, fallbackIndex) => {
  if (!candidate || typeof candidate !== 'object') return;
  const identityKey = buildCandidateIdentityKey(candidate) || `ad-hoc-${fallbackIndex}`;
  if (!candidate.id) {
    candidate.id = `added:${identityKey}`;
  }
  if (!existingIds.has(candidate.id)) return;
  const existingBizNo = getCandidateBizNo(candidate);
  if (!existingBizNo) return;

  let nextId = `added:biz:${existingBizNo}`;
  let count = 2;
  while (existingIds.has(nextId)) {
    nextId = `added:biz:${existingBizNo}-${count}`;
    count += 1;
  }
  candidate.id = nextId;
};

const buildPersistedBoardState = (state) => ({
  ...initialState,
  ...state,
  open: false,
  inlineMode: false,
  candidates: sanitizeCandidatesList(state?.candidates || []),
  pinned: Array.isArray(state?.pinned) ? state.pinned : [],
  excluded: Array.isArray(state?.excluded) ? state.excluded : [],
  groupAssignments: Array.isArray(state?.groupAssignments) ? state.groupAssignments : [],
  groupShares: Array.isArray(state?.groupShares) ? state.groupShares : [],
  groupShareRawInputs: Array.isArray(state?.groupShareRawInputs) ? state.groupShareRawInputs : [],
  groupContractShares: Array.isArray(state?.groupContractShares) ? state.groupContractShares : [],
  groupCredibility: Array.isArray(state?.groupCredibility) ? state.groupCredibility : [],
  groupTechnicianScores: Array.isArray(state?.groupTechnicianScores) ? state.groupTechnicianScores : [],
  groupApprovals: Array.isArray(state?.groupApprovals) ? state.groupApprovals : [],
  groupManagementBonus: Array.isArray(state?.groupManagementBonus) ? state.groupManagementBonus : [],
  groupQualityScores: Array.isArray(state?.groupQualityScores) ? state.groupQualityScores : [],
  technicianEntriesByTarget: state?.technicianEntriesByTarget && typeof state.technicianEntriesByTarget === 'object'
    ? state.technicianEntriesByTarget
    : {},
  dutyRegions: Array.isArray(state?.dutyRegions) ? state.dutyRegions : [],
  alwaysInclude: Array.isArray(state?.alwaysInclude) ? state.alwaysInclude : [],
  checkedCompanyKeys: Array.isArray(state?.checkedCompanyKeys) ? state.checkedCompanyKeys : [],
});

const equalRuleLists = (a, b) => {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const ai = normalizeRuleEntry(a[i]);
    const bi = normalizeRuleEntry(b[i]);
    if (ai.bizNo !== bi.bizNo || ai.name !== bi.name || ai.note !== bi.note || ai.region !== bi.region) {
      return false;
    }
    const snapshotA = ai.snapshot ? JSON.stringify(ai.snapshot) : null;
    const snapshotB = bi.snapshot ? JSON.stringify(bi.snapshot) : null;
    if (snapshotA !== snapshotB) return false;
  }
  return true;
};

export function AgreementBoardProvider({ children }) {
  const draftRef = React.useRef(null);
  if (draftRef.current === null) {
    draftRef.current = loadPersisted(AGREEMENT_BOARD_DRAFT_KEY, null);
  }
  const initialBoardState = React.useMemo(() => {
    if (!draftRef.current || typeof draftRef.current !== 'object') return initialState;
    return buildPersistedBoardState(draftRef.current);
  }, []);
  const [boardState, setBoardState] = React.useState(initialBoardState);
  const persistTimerRef = React.useRef(null);
  const persistReadyRef = React.useRef(false);

  const openBoardTab = React.useCallback(() => {
    if (typeof window === 'undefined') return false;
    const targetUrl = `${window.location.pathname}${window.location.search}#/agreement-board`;
    const opened = window.open(targetUrl, '_blank', 'noopener,noreferrer');
    if (opened) {
      opened.focus?.();
      return true;
    }
    return false;
  }, []);

  const fetchAlwaysInclude = React.useCallback(async (
    ownerId = DEFAULT_OWNER_ID,
    rangeId = null,
    fileType = DEFAULT_FILE_TYPE,
    regionNames = [],
  ) => {
    try {
      const response = await agreementsRulesClient.load();
      if (!response?.success || !response.data) return [];
      const doc = response.data;
      const normalizedType = String(fileType || DEFAULT_FILE_TYPE).toLowerCase();
      const normalizeRegionKey = (value) => String(value || '').replace(/\s+/g, '').trim().toLowerCase();
      const regionTargets = (Array.isArray(regionNames) ? regionNames : [])
        .map((entry) => normalizeRegionKey(entry))
        .filter(Boolean);

      const pickKindRules = (kinds = []) => {
        const match = kinds.find((k) => (k?.id || '').toLowerCase() === normalizedType)
          || kinds.find((k) => (k?.id || '').toLowerCase() === DEFAULT_FILE_TYPE)
          || kinds[0];
        return match?.rules?.alwaysInclude || [];
      };

      const globalKinds = Array.isArray(doc.globalRules?.kinds) ? doc.globalRules.kinds : [];
      const globalList = pickKindRules(globalKinds);

      const owners = Array.isArray(doc.owners) ? doc.owners : [];
      const owner = owners.find((o) => (o?.id || '').toUpperCase() === String(ownerId || DEFAULT_OWNER_ID).toUpperCase())
        || owners.find((o) => (o?.id || '').toUpperCase() === DEFAULT_OWNER_ID);

      let rangeList = [];
      if (owner && Array.isArray(owner.ranges)) {
        let range = null;
        if (rangeId) {
          range = owner.ranges.find((r) => r?.id === rangeId) || null;
        }
        if (!range) {
          range = owner.ranges.find((r) => r?.id) || null;
        }
        if (range && Array.isArray(range.kinds)) {
          rangeList = pickKindRules(range.kinds);
        }
      }

      let regionLists = [];
      if (regionTargets.length > 0 && Array.isArray(doc.regions)) {
        regionLists = doc.regions
          .filter((region) => {
            const key = normalizeRegionKey(region?.id || region?.label || region?.region);
            return key && regionTargets.includes(key);
          })
          .map((region) => pickKindRules(region?.kinds || []));
      }

      const merged = [globalList, rangeList, ...regionLists]
        .filter((list) => Array.isArray(list))
        .flat()
        .map((item) => normalizeRuleEntry(item))
        .filter((item) => item.bizNo || item.name);

      const unique = new Map();
      merged.forEach((item) => {
        const key = item.bizNo || item.name;
        if (!key) return;
        if (!unique.has(key)) {
          unique.set(key, item);
        } else {
          const existing = unique.get(key);
          if (!existing.snapshot && item.snapshot) unique.set(key, item);
        }
      });

      return Array.from(unique.values()).sort((a, b) => {
        const aKey = `${a.bizNo || ''}-${a.name || ''}`.trim();
        const bKey = `${b.bizNo || ''}-${b.name || ''}`.trim();
        return aKey.localeCompare(bKey, 'ko-KR');
      });
    } catch (err) {
      console.warn('[AgreementBoard] rules load failed:', err?.message || err);
      return [];
    }
  }, []);

  const openBoard = React.useCallback((payload = {}) => {
    const owner = String(payload.ownerId || boardState.ownerId || DEFAULT_OWNER_ID).toUpperCase();
    const fileType = payload.fileType || boardState.fileType || DEFAULT_FILE_TYPE;
    const range = payload.rangeId || boardState.rangeId || null;
    const noticeChanged = ['noticeNo', 'noticeTitle'].some(
      (field) => field in payload && payload[field] !== boardState[field],
    );
    const nextState = {
      ...boardState,
      ...(noticeChanged ? { checkedCompanyKeys: [], technicianEntriesByTarget: {} } : {}),
      ...payload,
      candidates: sanitizeCandidatesList(payload.candidates || []),
      ownerId: owner,
      fileType,
      rangeId: range,
      alwaysInclude: [],
      open: Boolean(payload.inlineMode),
      inlineMode: Boolean(payload.inlineMode),
    };
    setBoardState((prev) => ({
      ...prev,
      ...nextState,
    }));
    savePersisted(AGREEMENT_BOARD_DRAFT_KEY, buildPersistedBoardState(nextState));
    if (!payload.inlineMode) {
      openBoardTab();
    }
  }, [boardState, openBoardTab]);

const updateBoard = React.useCallback((payload = {}) => {
    setBoardState((prev) => {
      const updates = typeof payload === 'function' ? payload(prev) : payload;
      const { _skipFileTypeReset, ...nextPayload } = updates || {};
      const nextFileType = nextPayload.fileType || prev.fileType;
      const fileTypeChanged = nextPayload.fileType && nextPayload.fileType !== prev.fileType;
      const next = {
        ...prev,
        ...nextPayload,
        candidates: Array.isArray(nextPayload.candidates)
          ? sanitizeCandidatesList(nextPayload.candidates)
          : (nextPayload.candidates !== undefined ? nextPayload.candidates : prev.candidates),
      };
      if (fileTypeChanged && !_skipFileTypeReset) {
        return {
          ...next,
          candidates: [],
          pinned: [],
          excluded: [],
          groupAssignments: [],
          groupShares: [],
          groupShareRawInputs: [],
          groupContractShares: [],
          groupCredibility: [],
          groupTechnicianScores: [],
          groupApprovals: [],
          groupManagementBonus: [],
          groupQualityScores: [],
          technicianEntriesByTarget: {},
          checkedCompanyKeys: [],
          alwaysInclude: [],
          fileType: nextFileType,
        };
      }
      return next;
    });
  }, []);

  const toggleCompanyCheck = React.useCallback((companyKey) => {
    setBoardState((prev) => ({
      ...prev,
      checkedCompanyKeys: prev.checkedCompanyKeys.includes(companyKey)
        ? prev.checkedCompanyKeys.filter((key) => key !== companyKey)
        : [...prev.checkedCompanyKeys, companyKey],
    }));
  }, []);

  const openBoardWindow = React.useCallback((payload = {}) => {
    if (payload && Object.keys(payload).length > 0) {
      openBoard({ ...payload, inlineMode: false });
      return;
    }
    openBoard({ inlineMode: false });
  }, [openBoard]);

  React.useEffect(() => {
    try {
      window.__openAgreementBoard = openBoardWindow;
      return () => {
        if (window.__openAgreementBoard === openBoardWindow) {
          delete window.__openAgreementBoard;
        }
      };
    } catch (err) {
      return undefined;
    }
  }, [openBoardWindow]);

const appendCandidates = React.useCallback((entries = []) => {
  if (!Array.isArray(entries) || entries.length === 0) return;
  setBoardState((prev) => {
    const existing = Array.isArray(prev.candidates) ? prev.candidates : [];
    const existingIds = new Set(existing.map((item) => item && item.id).filter(Boolean));
    const existingIndex = new Map(existing.map((item, index) => [item && item.id, index]).filter(([id]) => id));
    const existingIdentityIndex = new Map();
    existing.forEach((item, index) => {
      const key = buildCandidateIdentityKey(item);
      if (key && !existingIdentityIndex.has(key)) existingIdentityIndex.set(key, index);
    });
    const normalized = entries
      .map((item) => (item && typeof item === 'object' ? stripCandidateComputedFields({ ...item }) : null))
      .filter((item) => item && (item.id || item.bizNo || item.name));
    if (normalized.length === 0) return prev;
    let next = [...existing];
    let changed = false;
    normalized.forEach((item, index) => {
      if (!item.id) {
        const identityKeyForId = buildCandidateIdentityKey(item) || `ad-hoc-${next.length + index}`;
        item.id = `added:${identityKeyForId}`;
      }
      const identityKey = buildCandidateIdentityKey(item);
      const sameIdIndex = existingIds.has(item.id) ? existingIndex.get(item.id) : undefined;
      let replaceIndex = identityKey && existingIdentityIndex.has(identityKey)
        ? existingIdentityIndex.get(identityKey)
        : undefined;
      if (replaceIndex === undefined && sameIdIndex !== undefined) {
        const sameIdIdentityKey = buildCandidateIdentityKey(next[sameIdIndex]);
        if (!identityKey || identityKey === sameIdIdentityKey) {
          replaceIndex = sameIdIndex;
        }
      }
      if (replaceIndex !== undefined) {
        const prevItem = next[replaceIndex];
        const listedFlag = item[AGREEMENT_CANDIDATE_LISTED_FLAG] ?? prevItem?.[AGREEMENT_CANDIDATE_LISTED_FLAG];
        const merged = {
          ...item,
          id: prevItem?.id || item.id,
          [AGREEMENT_CANDIDATE_LISTED_FLAG]: listedFlag,
          _agreementManagementScore: undefined,
          _agreementManagementScoreVersion: undefined,
          _agreementPerformanceScore: undefined,
          _agreementPerformanceMax: undefined,
          _agreementPerformanceCapVersion: undefined,
        };
        next[replaceIndex] = merged;
        changed = true;
        return;
      }
      ensureUniqueCandidateId(item, existingIds, next.length + index);
      existingIds.add(item.id);
      existingIndex.set(item.id, next.length);
      if (identityKey) existingIdentityIndex.set(identityKey, next.length);
      next.push(item);
      changed = true;
    });
    if (!changed) return prev;
    return { ...prev, candidates: next };
  });
}, []);

  const appendCandidatesFromSearch = React.useCallback((entries = []) => {
    if (!Array.isArray(entries) || entries.length === 0) return;
    const expectedType = normalizeFileTypeToken(boardState.fileType || DEFAULT_FILE_TYPE);
    const normalized = entries
      .filter((entry) => {
        if (entry?._bypass_file_type_filter === true || entry?.snapshot?._bypass_file_type_filter === true) {
          return true;
        }
        const entryType = normalizeFileTypeToken(entry?.fileType || entry?._file_type || entry?.snapshot?._file_type);
        if (!entryType || entryType === 'all') return true;
        return entryType === expectedType;
      })
      .map((entry) => buildCandidateFromSearchEntry(entry))
      .filter(Boolean);
    if (normalized.length === 0) return;
    appendCandidates(normalized);
  }, [appendCandidates, boardState.fileType]);

  const removeCandidate = React.useCallback((candidateId) => {
    if (!candidateId) return;
    setBoardState((prev) => {
      const existing = Array.isArray(prev.candidates) ? prev.candidates : [];
      const nextCandidates = existing.filter((item) => item && item.id !== candidateId);
      if (nextCandidates.length === existing.length) return prev;
      const nextPinned = Array.isArray(prev.pinned)
        ? prev.pinned.filter((id) => id !== candidateId)
        : prev.pinned;
      const nextExcluded = Array.isArray(prev.excluded)
        ? prev.excluded.filter((id) => id !== candidateId)
        : prev.excluded;
      return {
        ...prev,
        candidates: nextCandidates,
        pinned: nextPinned,
        excluded: nextExcluded,
      };
    });
  }, []);

  const closeBoard = React.useCallback(() => {
    setBoardState((prev) => ({ ...prev, open: false, inlineMode: false }));
  }, []);

  React.useEffect(() => {
    if (!persistReadyRef.current) {
      persistReadyRef.current = true;
      return;
    }
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
    }
    const payload = buildPersistedBoardState(boardState);
    persistTimerRef.current = setTimeout(() => {
      savePersisted(AGREEMENT_BOARD_DRAFT_KEY, payload);
    }, 400);
    return () => {
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
      }
    };
  }, [boardState]);

  React.useEffect(() => {
    if (!boardState.open) return;
    const owner = String(boardState.ownerId || DEFAULT_OWNER_ID).toUpperCase();
    const fileType = boardState.fileType || DEFAULT_FILE_TYPE;
    const rangeId = boardState.rangeId || null;
    const dutyRegions = Array.isArray(boardState.dutyRegions) ? boardState.dutyRegions : [];
    let canceled = false;
    (async () => {
      const list = await fetchAlwaysInclude(owner, rangeId, fileType, dutyRegions);
      if (canceled) return;
      setBoardState((prev) => {
        if (!prev.open) return prev;
        if ((prev.ownerId || DEFAULT_OWNER_ID) !== owner || (prev.fileType || DEFAULT_FILE_TYPE) !== fileType || (prev.rangeId || null) !== rangeId) {
          return prev;
        }
        if (equalRuleLists(prev.alwaysInclude, list)) return prev;
        return { ...prev, alwaysInclude: list };
      });
    })();
    return () => { canceled = true; };
  }, [boardState.open, boardState.ownerId, boardState.rangeId, boardState.fileType, boardState.dutyRegions, fetchAlwaysInclude]);

  const value = React.useMemo(() => ({
    boardState,
    openBoard,
    updateBoard,
    toggleCompanyCheck,
    appendCandidates,
    appendCandidatesFromSearch,
    removeCandidate,
    closeBoard,
  }), [
    boardState,
    openBoard,
    updateBoard,
    toggleCompanyCheck,
    appendCandidates,
    appendCandidatesFromSearch,
    removeCandidate,
    closeBoard,
  ]);

  return (
    <AgreementBoardContext.Provider value={value}>
      {children}
    </AgreementBoardContext.Provider>
  );
}

export function useAgreementBoard() {
  const context = React.useContext(AgreementBoardContext);
  if (!context) {
    throw new Error('useAgreementBoard must be used within AgreementBoardProvider');
  }
  return context;
}
