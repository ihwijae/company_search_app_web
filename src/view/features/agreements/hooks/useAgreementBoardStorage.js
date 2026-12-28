import React from 'react';
import agreementBoardClient from '../../../../shared/agreementBoardClient.js';
import { usesBidAmountLimit } from '../../../../shared/agreements/templateConfigs.web.js';

const DEFAULT_FILTERS = {
  ownerId: '',
  rangeId: '',
  industryLabel: '',
  dutyRegion: '',
  noticeNo: '',
  noticeTitle: '',
  amountMin: '',
  amountMax: '',
  smsStatus: '',
  sortOrder: 'savedAtDesc',
};

const hasNoticeChanged = (previous, next) => previous != null && (
  previous.noticeNo !== (next.noticeNo || '')
  || previous.noticeTitle !== (next.noticeTitle || '')
);

export default function useAgreementBoardStorage({
  ownerId,
  ownerDisplayLabel,
  selectedRangeOption,
  industryLabel,
  splitIndustryLabel,
  splitEntryAmount,
  estimatedAmount,
  noticeDate,
  baseAmount,
  bidAmount,
  bidAmountMode,
  ratioBaseAmount,
  bidRate,
  adjustmentRate,
  entryAmount,
  entryModeResolved,
  noticeNo,
  noticeTitle,
  bidDeadline,
  regionDutyRate,
  participantLimit,
  dutyRegions,
  safeGroupSize,
  fileType,
  netCostAmount,
  netCostBonusOverride,
  aValue,
  memoHtml,
  checkedCompanyKeys,
  smsStatus,
  smsCompletedAt,
  currentUserId,
  currentUserName,
  candidates,
  pinned,
  excluded,
  alwaysInclude,
  groupAssignments,
  groupShares,
  groupShareRawInputs,
  groupCredibility,
  groupTechnicianScores,
  groupApprovals,
  groupManagementBonus,
  groupQualityScores,
  technicianEntriesByTarget,
  setGroupAssignments,
  setGroupShares,
  setGroupShareRawInputs,
  setGroupCredibility,
  setGroupTechnicianScores,
  setGroupApprovals,
  setGroupManagementBonus,
  setGroupQualityScores,
  markSkipAssignmentSync,
  onUpdateBoard,
  showHeaderAlert,
  parseNumeric,
}) {
  const [loadModalOpen, setLoadModalOpen] = React.useState(false);
  const [loadItems, setLoadItems] = React.useState([]);
  const [loadFilters, setLoadFilters] = React.useState({ ...DEFAULT_FILTERS });
  const [loadBusy, setLoadBusy] = React.useState(false);
  const [loadError, setLoadError] = React.useState('');
  const [loadRootPath, setLoadRootPath] = React.useState('');
  const [activeAgreementPath, setActiveAgreementPath] = React.useState('');
  const savedNoticeRef = React.useRef(null);
  const smsUpdatingPathsRef = React.useRef(new Set());

  const buildAgreementSnapshot = React.useCallback(() => {
    const rangeId = selectedRangeOption?.key || '';
    const shouldKeepBidAmount = usesBidAmountLimit(ownerId, rangeId);
    const resetSmsStatus = hasNoticeChanged(savedNoticeRef.current, { noticeNo, noticeTitle });
    const nextSmsStatus = !resetSmsStatus && String(smsStatus || '').trim().toLowerCase() === 'sent' ? 'sent' : 'pending';
    const nextSmsCompletedAt = resetSmsStatus ? '' : (smsCompletedAt || '');
    return {
      meta: {
        ownerId,
        ownerLabel: ownerDisplayLabel,
        rangeId,
        rangeLabel: selectedRangeOption?.label || '',
        industryLabel: industryLabel || '',
        dutyRegions: Array.isArray(dutyRegions) ? dutyRegions.slice() : [],
        estimatedAmount: parseNumeric(estimatedAmount),
        estimatedAmountLabel: estimatedAmount || '',
        noticeDate: noticeDate || '',
        noticeNo: noticeNo || '',
        noticeTitle: noticeTitle || '',
        savedById: currentUserId || '',
        savedByName: currentUserName || currentUserId || '',
        smsStatus: nextSmsStatus,
        smsCompletedAt: nextSmsCompletedAt,
      },
      payload: {
        ownerId,
        rangeId,
        industryLabel: industryLabel || '',
        splitIndustryLabel: splitIndustryLabel || '',
        splitEntryAmount: splitEntryAmount || '',
        estimatedAmount: estimatedAmount || '',
        baseAmount: baseAmount || '',
        bidAmount: shouldKeepBidAmount ? (bidAmount || '') : '',
        bidAmountMode: shouldKeepBidAmount && bidAmountMode === 'manual' ? 'manual' : 'auto',
        ratioBaseAmount: ratioBaseAmount || '',
        bidRate: bidRate || '',
        adjustmentRate: adjustmentRate || '',
        entryAmount: entryAmount || '',
        entryMode: entryModeResolved || '',
        noticeNo: noticeNo || '',
        noticeTitle: noticeTitle || '',
        noticeDate: noticeDate || '',
        savedById: currentUserId || '',
        savedByName: currentUserName || currentUserId || '',
        smsStatus: nextSmsStatus,
        smsCompletedAt: nextSmsCompletedAt,
        bidDeadline: bidDeadline || '',
        regionDutyRate: regionDutyRate || '',
        participantLimit: participantLimit || safeGroupSize,
        dutyRegions: Array.isArray(dutyRegions) ? dutyRegions.slice() : [],
        groupSize: safeGroupSize,
        fileType: fileType || '',
        netCostAmount: netCostAmount || '',
        netCostBonusOverride: netCostBonusOverride ?? '',
        aValue: aValue || '',
        memoHtml: memoHtml || '',
        checkedCompanyKeys: Array.isArray(checkedCompanyKeys) ? checkedCompanyKeys : [],
        candidates: Array.isArray(candidates) ? candidates : [],
        pinned: Array.isArray(pinned) ? pinned : [],
        excluded: Array.isArray(excluded) ? excluded : [],
        alwaysInclude: Array.isArray(alwaysInclude) ? alwaysInclude : [],
        groupAssignments: Array.isArray(groupAssignments) ? groupAssignments : [],
        groupShares: Array.isArray(groupShares) ? groupShares : [],
        groupShareRawInputs: Array.isArray(groupShareRawInputs) ? groupShareRawInputs : [],
        groupCredibility: Array.isArray(groupCredibility) ? groupCredibility : [],
        groupTechnicianScores: Array.isArray(groupTechnicianScores) ? groupTechnicianScores : [],
        groupApprovals: Array.isArray(groupApprovals) ? groupApprovals : [],
        groupManagementBonus: Array.isArray(groupManagementBonus) ? groupManagementBonus : [],
        groupQualityScores: Array.isArray(groupQualityScores) ? groupQualityScores : [],
        technicianEntriesByTarget: technicianEntriesByTarget && typeof technicianEntriesByTarget === 'object'
          ? technicianEntriesByTarget
          : {},
      },
    };
  }, [
    ownerId,
    ownerDisplayLabel,
    selectedRangeOption?.key,
    selectedRangeOption?.label,
    industryLabel,
    splitIndustryLabel,
    splitEntryAmount,
    estimatedAmount,
    noticeDate,
    currentUserId,
    currentUserName,
    smsStatus,
    smsCompletedAt,
    baseAmount,
    bidAmount,
    bidAmountMode,
    ratioBaseAmount,
    bidRate,
    adjustmentRate,
    entryAmount,
    entryModeResolved,
    noticeNo,
    noticeTitle,
    bidDeadline,
    regionDutyRate,
    participantLimit,
    dutyRegions,
    safeGroupSize,
    fileType,
    netCostAmount,
    netCostBonusOverride,
    aValue,
    memoHtml,
    checkedCompanyKeys,
    candidates,
    pinned,
    excluded,
    alwaysInclude,
    groupAssignments,
    groupShares,
    groupShareRawInputs,
    groupCredibility,
    groupTechnicianScores,
    groupApprovals,
    groupManagementBonus,
    groupQualityScores,
    technicianEntriesByTarget,
    parseNumeric,
  ]);

  const handleSaveAgreement = React.useCallback(async () => {
    const payload = buildAgreementSnapshot();
    const resetSmsStatus = hasNoticeChanged(savedNoticeRef.current, payload.payload);
    try {
      const result = await agreementBoardClient.save(payload);
      if (!result?.success) throw new Error(result?.message || '저장 실패');
      savedNoticeRef.current = { noticeNo: payload.payload.noticeNo, noticeTitle: payload.payload.noticeTitle };
      if (resetSmsStatus && typeof onUpdateBoard === 'function') {
        onUpdateBoard({ smsStatus: 'pending', smsCompletedAt: '' });
      }
      if (result?.data?.path) {
        const savedPath = result.data.path;
        const savedMeta = result?.data?.meta || {};
        setActiveAgreementPath(savedPath);
        setLoadItems((prev) => {
          const list = Array.isArray(prev) ? prev.slice() : [];
          const index = list.findIndex((item) => item?.path === savedPath);
          if (index >= 0) {
            list[index] = {
              ...(list[index] || {}),
              path: savedPath,
              meta: {
                ...((list[index] && list[index].meta) || {}),
                ...savedMeta,
              },
            };
            return list;
          }
          return [{ path: savedPath, meta: savedMeta }, ...list];
        });
      }
      showHeaderAlert('협정 저장 완료');
    } catch (err) {
      showHeaderAlert(err?.message || '협정 저장 실패');
    }
  }, [buildAgreementSnapshot, onUpdateBoard, showHeaderAlert]);

  const applySmsStatusResult = React.useCallback((targetPath, nextMeta, resolvedStatus, syncBoard) => {
    if (syncBoard && typeof onUpdateBoard === 'function') {
      onUpdateBoard({
        smsStatus: nextMeta.smsStatus || resolvedStatus,
        smsCompletedAt: nextMeta.smsCompletedAt || '',
      });
    }

    setLoadItems((prev) => (Array.isArray(prev) ? prev.map((item) => {
      if (!item || item.path !== targetPath) return item;
      return {
        ...item,
        meta: {
          ...(item.meta || {}),
          smsStatus: nextMeta.smsStatus || resolvedStatus,
          smsCompletedAt: nextMeta.smsCompletedAt || '',
        },
      };
    }) : prev));
  }, [onUpdateBoard]);

  const persistSmsStatus = React.useCallback(async (targetPath, nextStatus, syncBoard = false) => {
    const resolvedStatus = String(nextStatus || '').trim().toLowerCase() === 'sent' ? 'sent' : 'pending';
    const result = await agreementBoardClient.setSmsStatus(targetPath, resolvedStatus);
    if (!result?.success) throw new Error(result?.message || '상태 변경 실패');
    applySmsStatusResult(targetPath, result?.data?.meta || {}, resolvedStatus, syncBoard);
    return resolvedStatus;
  }, [applySmsStatusResult]);

  const handleSetSmsStatus = React.useCallback(async (nextStatus = 'sent') => {
    try {
      let targetPath = String(activeAgreementPath || '').trim();
      const snapshot = buildAgreementSnapshot();
      if (!targetPath || hasNoticeChanged(savedNoticeRef.current, snapshot.payload)) {
        const saveResult = await agreementBoardClient.save(snapshot);
        if (!saveResult?.success || !saveResult?.data?.path) {
          throw new Error(saveResult?.message || '협정 저장 실패');
        }
        targetPath = saveResult.data.path;
        setActiveAgreementPath(targetPath);
        savedNoticeRef.current = { noticeNo: snapshot.payload.noticeNo, noticeTitle: snapshot.payload.noticeTitle };
        if (typeof onUpdateBoard === 'function') {
          onUpdateBoard({ smsStatus: snapshot.payload.smsStatus, smsCompletedAt: snapshot.payload.smsCompletedAt });
        }
      }

      const resolvedStatus = await persistSmsStatus(targetPath, nextStatus, true);
      showHeaderAlert(resolvedStatus === 'sent' ? '문자전송 완료로 표시했습니다.' : '문자전송 완료 표시를 해제했습니다.');
    } catch (err) {
      showHeaderAlert(err?.message || '문자전송 상태 변경 실패');
    }
  }, [activeAgreementPath, buildAgreementSnapshot, onUpdateBoard, persistSmsStatus, showHeaderAlert]);

  const handleSetLoadItemSmsStatus = React.useCallback(async (path, nextStatus = 'sent') => {
    const targetPath = String(path || '').trim();
    if (!targetPath || smsUpdatingPathsRef.current.has(targetPath)) return;

    smsUpdatingPathsRef.current.add(targetPath);
    try {
      const syncBoard = targetPath === String(activeAgreementPath || '').trim();
      const resolvedStatus = await persistSmsStatus(targetPath, nextStatus, syncBoard);
      showHeaderAlert(resolvedStatus === 'sent' ? '문자전송 완료로 표시했습니다.' : '문자전송 완료 표시를 해제했습니다.');
    } catch (err) {
      showHeaderAlert(err?.message || '문자전송 상태 변경 실패');
    } finally {
      smsUpdatingPathsRef.current.delete(targetPath);
    }
  }, [activeAgreementPath, persistSmsStatus, showHeaderAlert]);

  const refreshLoadList = React.useCallback(async () => {
    setLoadBusy(true);
    setLoadError('');
    try {
      const result = await agreementBoardClient.list();
      if (!result?.success) throw new Error(result?.message || '불러오기 목록 실패');
      setLoadItems(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      setLoadItems([]);
      setLoadError(err?.message || '불러오기 목록 실패');
    } finally {
      setLoadBusy(false);
    }
  }, []);

  const refreshLoadRoot = React.useCallback(async () => {
    try {
      const result = await agreementBoardClient.getRoot();
      if (result?.success && result?.path) {
        setLoadRootPath(result.path);
      }
    } catch {}
  }, []);

  const openLoadModal = React.useCallback(async () => {
    setLoadModalOpen(true);
    const cachedItems = agreementBoardClient.getCachedList();
    if (cachedItems.length) {
      setLoadItems(cachedItems);
    }
    await Promise.all([refreshLoadRoot(), refreshLoadList()]);
  }, [refreshLoadList, refreshLoadRoot]);

  const closeLoadModal = React.useCallback(() => {
    setLoadModalOpen(false);
    setLoadError('');
  }, []);

  const clearSmsTracking = React.useCallback(() => {
    setActiveAgreementPath('');
    savedNoticeRef.current = null;
    if (typeof onUpdateBoard === 'function') {
      onUpdateBoard({
        smsStatus: 'pending',
        smsCompletedAt: '',
      });
    }
  }, [onUpdateBoard]);

  const applyAgreementSnapshot = React.useCallback((snapshot) => {
    if (!snapshot || typeof snapshot !== 'object') return;
    const nextOwnerId = snapshot.ownerId || ownerId;
    const nextRangeId = snapshot.rangeId || null;
    const shouldKeepBidAmount = usesBidAmountLimit(nextOwnerId, nextRangeId);
    const next = {
      ownerId: nextOwnerId,
      rangeId: nextRangeId,
      industryLabel: snapshot.industryLabel || '',
      splitIndustryLabel: snapshot.splitIndustryLabel || '',
      splitEntryAmount: snapshot.splitEntryAmount || '',
      estimatedAmount: snapshot.estimatedAmount || '',
      baseAmount: snapshot.baseAmount || '',
      bidAmount: shouldKeepBidAmount ? (snapshot.bidAmount || '') : '',
      bidAmountMode: shouldKeepBidAmount && snapshot.bidAmountMode === 'manual' ? 'manual' : 'auto',
      ratioBaseAmount: snapshot.ratioBaseAmount || '',
      bidRate: snapshot.bidRate || '',
      adjustmentRate: snapshot.adjustmentRate || '',
      entryAmount: snapshot.entryAmount || '',
      entryMode: snapshot.entryMode || entryModeResolved,
      noticeNo: snapshot.noticeNo || '',
      noticeTitle: snapshot.noticeTitle || '',
      noticeDate: snapshot.noticeDate || '',
      smsStatus: String(snapshot.smsStatus || '').trim().toLowerCase() === 'sent' ? 'sent' : 'pending',
      smsCompletedAt: snapshot.smsCompletedAt || '',
      bidDeadline: snapshot.bidDeadline || '',
      regionDutyRate: snapshot.regionDutyRate || '',
      participantLimit: snapshot.participantLimit || safeGroupSize,
      dutyRegions: Array.isArray(snapshot.dutyRegions) ? snapshot.dutyRegions : [],
      groupSize: snapshot.groupSize || safeGroupSize,
      fileType: snapshot.fileType || fileType,
      netCostAmount: snapshot.netCostAmount || '',
      netCostBonusOverride: snapshot.netCostBonusOverride ?? '',
      aValue: snapshot.aValue || '',
      memoHtml: snapshot.memoHtml || '',
      checkedCompanyKeys: Array.isArray(snapshot.checkedCompanyKeys) ? snapshot.checkedCompanyKeys : [],
      candidates: Array.isArray(snapshot.candidates) ? snapshot.candidates : [],
      pinned: Array.isArray(snapshot.pinned) ? snapshot.pinned : [],
      excluded: Array.isArray(snapshot.excluded) ? snapshot.excluded : [],
      alwaysInclude: Array.isArray(snapshot.alwaysInclude) ? snapshot.alwaysInclude : [],
      technicianEntriesByTarget: snapshot.technicianEntriesByTarget && typeof snapshot.technicianEntriesByTarget === 'object'
        ? snapshot.technicianEntriesByTarget
        : {},
    };
    savedNoticeRef.current = { noticeNo: next.noticeNo, noticeTitle: next.noticeTitle };
    if (typeof onUpdateBoard === 'function') onUpdateBoard({ ...next, _skipFileTypeReset: true });
    if (typeof markSkipAssignmentSync === 'function') markSkipAssignmentSync();
    if (Array.isArray(snapshot.groupAssignments)) setGroupAssignments(snapshot.groupAssignments);
    if (Array.isArray(snapshot.groupShares)) setGroupShares(snapshot.groupShares);
    if (Array.isArray(snapshot.groupShareRawInputs)) setGroupShareRawInputs(snapshot.groupShareRawInputs);
    if (Array.isArray(snapshot.groupCredibility)) setGroupCredibility(snapshot.groupCredibility);
    if (Array.isArray(snapshot.groupTechnicianScores)) setGroupTechnicianScores(snapshot.groupTechnicianScores);
    if (Array.isArray(snapshot.groupApprovals)) setGroupApprovals(snapshot.groupApprovals);
    if (Array.isArray(snapshot.groupManagementBonus)) setGroupManagementBonus(snapshot.groupManagementBonus);
    if (Array.isArray(snapshot.groupQualityScores)) setGroupQualityScores(snapshot.groupQualityScores);
  }, [
    entryModeResolved,
    fileType,
    onUpdateBoard,
    ownerId,
    safeGroupSize,
    setGroupAssignments,
    setGroupShares,
    setGroupShareRawInputs,
    setGroupCredibility,
  setGroupTechnicianScores,
  setGroupApprovals,
  setGroupManagementBonus,
  setGroupQualityScores,
    setGroupQualityScores,
    markSkipAssignmentSync,
  ]);

  const handleLoadAgreement = React.useCallback(async (path) => {
    if (!path) return false;
    setLoadBusy(true);
    try {
      const selectedItem = loadItems.find((item) => item?.path === path);
      const result = await agreementBoardClient.load(path, {
        savedAt: selectedItem?.meta?.savedAt || '',
      });
      if (!result?.success) throw new Error(result?.message || '불러오기 실패');
      setActiveAgreementPath(path);
      const snapshot = result.data || {};
      const selectedMeta = selectedItem?.meta || {};
      applyAgreementSnapshot({
        ...snapshot,
        smsStatus: selectedMeta.smsStatus ?? snapshot.smsStatus,
        smsCompletedAt: selectedMeta.smsCompletedAt ?? snapshot.smsCompletedAt,
      });
      showHeaderAlert('협정 불러오기 완료');
      setLoadModalOpen(false);
      return true;
    } catch (err) {
      setLoadError(err?.message || '불러오기 실패');
      return false;
    } finally {
      setLoadBusy(false);
    }
  }, [applyAgreementSnapshot, loadItems, showHeaderAlert]);

  const handleDeleteAgreement = React.useCallback(async (path, confirm) => {
    if (!path || typeof confirm !== 'function') return;
    const ok = await confirm({
      title: '협정을 삭제하시겠습니까?',
      message: '삭제한 협정은 복구할 수 없습니다.',
      confirmText: '예',
      cancelText: '아니오',
      tone: 'warning',
    });
    if (!ok) return;
    setLoadBusy(true);
    setLoadError('');
    try {
      const result = await agreementBoardClient.remove(path);
      if (!result?.success) throw new Error(result?.message || '삭제 실패');
      if (String(activeAgreementPath || '') === String(path || '')) {
        setActiveAgreementPath('');
        savedNoticeRef.current = null;
        if (typeof onUpdateBoard === 'function') {
          onUpdateBoard({ smsStatus: 'pending', smsCompletedAt: '' });
        }
      }
      showHeaderAlert('협정 삭제 완료');
      await refreshLoadList();
    } catch (err) {
      setLoadError(err?.message || '삭제 실패');
    } finally {
      setLoadBusy(false);
    }
  }, [activeAgreementPath, onUpdateBoard, refreshLoadList, showHeaderAlert]);

  const handlePickRoot = React.useCallback(async () => {
    setLoadBusy(true);
    setLoadError('');
    try {
      const result = await agreementBoardClient.pickRoot();
      if (!result?.success) {
        if (result?.canceled) return;
        throw new Error(result?.message || '폴더 선택 실패');
      }
      if (result?.path) setLoadRootPath(result.path);
      await refreshLoadList();
    } catch (err) {
      setLoadError(err?.message || '폴더 선택 실패');
    } finally {
      setLoadBusy(false);
    }
  }, [refreshLoadList]);

  const filteredLoadItems = React.useMemo(() => {
    const ownerFilter = String(loadFilters.ownerId || '').trim();
    const rangeFilter = String(loadFilters.rangeId || '').trim();
    const industryFilter = String(loadFilters.industryLabel || '').trim();
    const dutyFilter = String(loadFilters.dutyRegion || '').trim();
    const noticeNoFilter = String(loadFilters.noticeNo || '').trim().toLowerCase();
      const noticeTitleFilter = String(loadFilters.noticeTitle || '').trim().toLowerCase();
    const smsFilter = String(loadFilters.smsStatus || '').trim().toLowerCase();
    const amountMin = parseNumeric(loadFilters.amountMin);
    const amountMax = parseNumeric(loadFilters.amountMax);
    const getNoticeDateValue = (value) => {
      if (!value) return null;
      const parsed = Date.parse(value);
      if (Number.isNaN(parsed)) return null;
      return parsed;
    };
    const getSavedAtValue = (value) => {
      if (!value) return null;
      const parsed = Date.parse(value);
      if (Number.isNaN(parsed)) return null;
      return parsed;
    };
    const resolveSortOrder = (value) => {
      if (value === 'noticeDateAsc') return 'noticeDateAsc';
      if (value === 'savedAtAsc') return 'savedAtAsc';
      if (value === 'savedAtDesc') return 'savedAtDesc';
      return 'savedAtDesc';
    };
    const filtered = (loadItems || []).filter((item) => {
      const meta = item?.meta || {};
      if (ownerFilter && String(meta.ownerId || '') !== ownerFilter) return false;
      if (rangeFilter && String(meta.rangeId || '') !== rangeFilter) return false;
      if (industryFilter && String(meta.industryLabel || '') !== industryFilter) return false;
      if (noticeNoFilter && !String(meta.noticeNo || '').toLowerCase().includes(noticeNoFilter)) return false;
      if (noticeTitleFilter && !String(meta.noticeTitle || '').toLowerCase().includes(noticeTitleFilter)) return false;
      const itemSmsStatus = String(meta.smsStatus || '').trim().toLowerCase() === 'sent' ? 'sent' : 'pending';
      if (smsFilter === 'sent' && itemSmsStatus !== 'sent') return false;
      if (smsFilter === 'pending' && itemSmsStatus !== 'pending') return false;
      if (dutyFilter) {
        const regions = Array.isArray(meta.dutyRegions) ? meta.dutyRegions : [];
        if (!regions.some((region) => String(region || '') === dutyFilter)) return false;
      }
      const amount = parseNumeric(meta.estimatedAmount ?? meta.estimatedAmountLabel);
      if (Number.isFinite(amountMin) && amount != null && amount < amountMin) return false;
      if (Number.isFinite(amountMax) && amount != null && amount > amountMax) return false;
      if ((Number.isFinite(amountMin) || Number.isFinite(amountMax)) && amount == null) return false;
      return true;
    });
    const sortOrder = resolveSortOrder(loadFilters.sortOrder);
    const isAsc = sortOrder === 'noticeDateAsc' || sortOrder === 'savedAtAsc';
    const useSavedAt = sortOrder === 'savedAtAsc' || sortOrder === 'savedAtDesc';
    return filtered.sort((a, b) => {
      const aMeta = a?.meta || {};
      const bMeta = b?.meta || {};
      const aTime = useSavedAt
        ? (getSavedAtValue(aMeta.savedAt) ?? getNoticeDateValue(aMeta.noticeDate))
        : (getNoticeDateValue(aMeta.noticeDate) ?? getSavedAtValue(aMeta.savedAt));
      const bTime = useSavedAt
        ? (getSavedAtValue(bMeta.savedAt) ?? getNoticeDateValue(bMeta.noticeDate))
        : (getNoticeDateValue(bMeta.noticeDate) ?? getSavedAtValue(bMeta.savedAt));
      if (aTime != null && bTime != null) {
        return isAsc ? (aTime - bTime) : (bTime - aTime);
      }
      if (aTime != null) return isAsc ? 1 : -1;
      if (bTime != null) return isAsc ? -1 : 1;
      const aKey = String(aMeta.noticeTitle || aMeta.noticeNo || a?.path || '');
      const bKey = String(bMeta.noticeTitle || bMeta.noticeNo || b?.path || '');
      return aKey.localeCompare(bKey, 'ko');
    });
  }, [loadFilters, loadItems, parseNumeric]);

  const dutyRegionOptions = React.useMemo(() => {
    const set = new Set();
    (loadItems || []).forEach((item) => {
      const regions = item?.meta?.dutyRegions;
      if (Array.isArray(regions)) {
        regions.forEach((region) => {
          if (region) set.add(String(region));
        });
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'));
  }, [loadItems]);

  return {
    loadModalOpen,
    loadFilters,
    loadItems: filteredLoadItems,
    loadBusy,
    loadError,
    loadRootPath,
    dutyRegionOptions,
    setLoadFilters,
    openLoadModal,
    closeLoadModal,
    clearSmsTracking,
    handleSaveAgreement,
    handleLoadAgreement,
    handleDeleteAgreement,
    handleSetSmsStatus,
    handleSetLoadItemSmsStatus,
    handlePickRoot,
    refreshLoadList,
    resetFilters: () => setLoadFilters({ ...DEFAULT_FILTERS }),
  };
}
