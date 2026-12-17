import React from 'react';
import technicianRecordsClient from '../../../../shared/technicianRecordsClient.js';
import {
  computeTechnicianScore,
  roundTo,
} from '../../../../shared/agreements/calculations/technicianScore.js';

const EMPTY_ENTRIES = [];
const EMPTY_RECORDS = {};

function sumTechnicianScores(entries) {
  return entries.reduce((sum, entry) => sum + computeTechnicianScore(entry), 0);
}

function applyCompanyScores(previous, options, records, { defaultsOnly = false } = {}) {
  let next = previous;
  for (const { companyKey, groupIndex, slotIndex } of options) {
    const record = records[companyKey];
    if (!record) continue;
    const current = previous[groupIndex]?.[slotIndex] ?? '';
    if (defaultsOnly && (current !== '' || record.entries.length === 0)) continue;
    const score = record.entries.length ? String(roundTo(sumTechnicianScores(record.entries), 2)) : '';
    if (current === score) continue;
    if (next === previous) next = previous.slice();
    if (!next[groupIndex] || next[groupIndex] === previous[groupIndex]) {
      next[groupIndex] = (previous[groupIndex] || []).slice();
    }
    next[groupIndex][slotIndex] = score;
  }
  return next;
}

export default function useTechnicianScoreWorkflow({
  technicianModalOpen,
  setTechnicianModalOpen,
  initialTechnicianEntriesByTarget,
  groupAssignments,
  participantMap,
  slotLabels,
  getCompanyName,
  getBizNo,
  normalizeBizNo,
  technicianEnabled,
  technicianEditable,
  industry,
  noticeDate,
  noticeNo,
  noticeTitle,
  showHeaderAlert,
  setGroupTechnicianScores,
}) {
  const [technicianTarget, setTechnicianTarget] = React.useState({ groupIndex: 0, slotIndex: 0 });
  const [drafts, setDrafts] = React.useState({});
  const [modalDefaultDate, setModalDefaultDate] = React.useState('');
  const [modalScope, setModalScope] = React.useState('');
  const [lookup, setLookup] = React.useState(null);
  const [savedProfiles, setSavedProfiles] = React.useState(null);
  const [retry, setRetry] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState('');
  const inFlightSave = React.useRef(false);
  const scope = JSON.stringify([industry, noticeDate, noticeNo, noticeTitle]);

  const technicianTargetOptions = React.useMemo(() => groupAssignments.flatMap((row, groupIndex) => (
    slotLabels.map((label, slotIndex) => {
      const uid = row?.[slotIndex];
      const candidate = uid ? participantMap.get(uid)?.candidate : null;
      const name = candidate ? String(getCompanyName(candidate) || '') : '';
      const bizNo = candidate ? normalizeBizNo(getBizNo(candidate)) : '';
      const companyKey = /^\d{10}$/.test(bizNo) ? `biz:${bizNo}` : '';
      const key = `${groupIndex}:${slotIndex}`;
      const legacyKey = (bizNo ? `biz:${bizNo}` : '')
        || (candidate?.id != null && candidate.id !== '' ? `id:${candidate.id}` : '')
        || (name.trim() ? `name:${name.trim().toLowerCase()}` : '')
        || (uid ? `uid:${uid}` : '');
      return { key, companyKey, legacyKey, groupIndex, slotIndex, companyName: name,
        label: `${groupIndex + 1}번 ${label}${name ? ` - ${name}` : ''}` };
    })
  )), [getBizNo, getCompanyName, groupAssignments, normalizeBizNo, participantMap, slotLabels]);

  const selectedOption = technicianTargetOptions.find((option) => (
    option.groupIndex === technicianTarget.groupIndex && option.slotIndex === technicianTarget.slotIndex
  ));
  React.useEffect(() => {
    if (!technicianModalOpen || selectedOption) return;
    const first = technicianTargetOptions.find((option) => option.companyName) || technicianTargetOptions[0];
    if (first) setTechnicianTarget({ groupIndex: first.groupIndex, slotIndex: first.slotIndex });
  }, [selectedOption, technicianModalOpen, technicianTargetOptions]);

  const companyKey = selectedOption?.companyKey || '';
  const lookupKey = JSON.stringify([...new Set(technicianTargetOptions.map((option) => option.companyKey).filter(Boolean))].sort());
  const requestKey = JSON.stringify([industry, noticeDate, lookupKey, retry]);
  const lookupEnabled = technicianEnabled && Boolean(industry && noticeDate) && lookupKey !== '[]';
  const currentLookup = lookup?.key === requestKey ? lookup : null;
  const records = currentLookup?.records || EMPTY_RECORDS;

  React.useEffect(() => {
    if (!lookupEnabled) return;
    const controller = new AbortController();
    technicianRecordsClient.lookup({ industry, noticeDate, companyKeys: JSON.parse(lookupKey) }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setLookup({ key: requestKey, records: data });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        const message = error.message || '저장된 기술자 내역을 불러오지 못했습니다.';
        setLookup({ key: requestKey, error: message });
        showHeaderAlert(message);
      });
    return () => controller.abort();
  }, [industry, lookupEnabled, lookupKey, noticeDate, requestKey, showHeaderAlert]);

  React.useEffect(() => {
    if (!technicianEditable || records === EMPTY_RECORDS) return;
    setGroupTechnicianScores((previous) => applyCompanyScores(previous, technicianTargetOptions, records, { defaultsOnly: true }));
  }, [records, setGroupTechnicianScores, technicianEditable, technicianTargetOptions]);

  React.useEffect(() => {
    if (!savedProfiles) return;
    if (technicianEditable && savedProfiles.scope === scope) {
      setGroupTechnicianScores((previous) => applyCompanyScores(previous, technicianTargetOptions, savedProfiles.records));
    }
    setSavedProfiles(null);
  }, [savedProfiles, scope, setGroupTechnicianScores, technicianEditable, technicianTargetOptions]);

  const profile = records[companyKey];
  const savedLegacyEntries = initialTechnicianEntriesByTarget[selectedOption?.legacyKey]
    ?? initialTechnicianEntriesByTarget[selectedOption?.key];
  const legacyEntries = Array.isArray(savedLegacyEntries) ? savedLegacyEntries : EMPTY_ENTRIES;
  const draft = drafts[companyKey];
  const technicianEntries = draft?.entries ?? profile?.entries ?? legacyEntries;
  const referenceDate = draft?.referenceDate ?? profile?.referenceDate ?? modalDefaultDate;
  const lookupPending = lookupEnabled && !currentLookup;
  const scopeChanged = technicianModalOpen && modalScope !== scope;
  const canEdit = Boolean(industry && companyKey && technicianEnabled && !scopeChanged && !saving && !lookupPending && !currentLookup?.error);

  const openTechnicianModal = () => {
    setModalDefaultDate(noticeDate);
    setModalScope(scope);
    setDrafts({});
    setSaveError('');
    if (currentLookup?.error) setRetry((value) => value + 1);
    const first = technicianTargetOptions.find((option) => option.companyName);
    if (!selectedOption?.companyName && first) {
      setTechnicianTarget({ groupIndex: first.groupIndex, slotIndex: first.slotIndex });
    }
    setTechnicianModalOpen(true);
  };

  const closeTechnicianModal = () => {
    if (!inFlightSave.current) setTechnicianModalOpen(false);
  };

  const updateDraft = (applyUpdate) => {
    setSaveError('');
    setDrafts((previous) => ({
      ...previous,
      [companyKey]: applyUpdate(previous[companyKey] ?? { referenceDate, entries: technicianEntries }),
    }));
  };

  const setReferenceDate = (value) => updateDraft((previous) => ({ ...previous, referenceDate: value }));

  const updateEntries = (applyUpdate) => updateDraft((previous) => ({
    ...previous,
    entries: applyUpdate(previous.entries),
  }));

  const handleSaveTechnicianScore = async () => {
    if (!canEdit || inFlightSave.current) return;
    const changed = { ...drafts, [companyKey]: { referenceDate, entries: technicianEntries } };
    const pending = Object.entries(changed).map(([key, record]) => ({ companyKey: key, ...record }));
    const invalid = pending.find((record) => !record.referenceDate);
    if (invalid) {
      const option = technicianTargetOptions.find((item) => item.companyKey === invalid.companyKey);
      setSaveError(`${option?.companyName || '업체'}의 기준일을 입력해 주세요.`);
      return;
    }
    inFlightSave.current = true;
    setSaving(true);
    setSaveError('');
    try {
      await technicianRecordsClient.save({ industry, records: pending });
      if (technicianEditable) setSavedProfiles({ scope, records: changed });
      setRetry((value) => value + 1);
      setTechnicianModalOpen(false);
    } catch (error) {
      setSaveError(error.message || '기술자 내역을 저장하지 못했습니다.');
    } finally {
      inFlightSave.current = false;
      setSaving(false);
    }
  };

  return {
    technicianEntries,
    technicianTarget,
    setTechnicianTarget,
    technicianScoreTotal: sumTechnicianScores(technicianEntries),
    technicianTargetOptions,
    referenceDate,
    setReferenceDate,
    loadedReferenceDate: profile?.referenceDate || '',
    technicianCanEdit: canEdit,
    technicianSaving: saving,
    technicianMessage: saveError || (scopeChanged ? '공고 정보가 바뀌었습니다. 계산창을 다시 열어 주세요.' : '') || currentLookup?.error
      || (lookupPending ? '업체별 기술자 내역을 불러오는 중입니다.'
        : selectedOption?.companyName && !companyKey ? '업체의 사업자등록번호를 확인해 주세요.' : ''),
    openTechnicianModal,
    closeTechnicianModal,
    addTechnicianEntry: () => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      updateEntries((entries) => [...entries, { id, grade: '', careerCoeff: 'none', managementCoeff: 'none', count: '1' }]);
    },
    updateTechnicianEntry: (id, field, value) => updateEntries((entries) => entries.map((entry) => (
      entry.id === id ? { ...entry, [field]: value } : entry
    ))),
    removeTechnicianEntry: (id) => updateEntries((entries) => entries.filter((entry) => entry.id !== id)),
    handleSaveTechnicianScore,
  };
}
