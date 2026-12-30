import React from 'react';
import AmountInput from '../../../../components/AmountInput.jsx';
import { usesBidAmountLimit } from '../../../../shared/agreements/templateConfigs.web.js';
import { usesNetCostBidFloor } from '../../../../shared/agreements/calculations/bidAmount.js';
import { calculateNetCostBonus, resolveNetCostBonusConfig } from '../../../../shared/agreements/calculations/netCostBonus.js';
import {
  agreementGroupsForBoard,
  buildBidDeadline,
  calculateNoticeBidAmount,
  formatPlainAmount,
  industryToFileType,
  INDUSTRY_OPTIONS,
  isLhSplitRange,
  LH_100_TO_300_KEY,
  normalizeLhRangeKey,
  parseBidDeadlineParts,
  resolveNoticeBaseAmount,
  resolveNoticeBidDefaults,
  resolvePerfectPerformance,
  toNumber,
} from '../model/boardNotice.js';
import BoardNoticeDutyRegions from './BoardNoticeDutyRegions.jsx';
import './BoardNoticeWindow.css';

function NoticeField({ label, children, wide = false }) {
  return (
    <label className={wide ? 'board-notice-field is-wide' : 'board-notice-field'}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export default function BoardNoticeWindow({ initialNotice, onSave, onClose }) {
  const titleRef = React.useRef(null);
  const [original] = React.useState(initialNotice);
  const [updates, setUpdates] = React.useState({});
  const [deadline, setDeadline] = React.useState(() => parseBidDeadlineParts(original.bidDeadline));
  const [deadlineEdited, setDeadlineEdited] = React.useState(false);
  const [deadlineError, setDeadlineError] = React.useState('');

  React.useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const draft = { ...original, ...updates };
  const ownerKey = String(draft.ownerId || '').toUpperCase();
  const group = agreementGroupsForBoard.find((item) => item.ownerId.toUpperCase() === ownerKey) || agreementGroupsForBoard[0];
  const rangeKey = draft.rangeId;
  const isLh = ownerKey === 'LH';
  const isSplit = isLh && isLhSplitRange(rangeKey);
  const showAValue = !isLh || rangeKey !== LH_100_TO_300_KEY;
  const hasBidCriteria = usesBidAmountLimit(ownerKey, rangeKey);
  const defaults = resolveNoticeBidDefaults(ownerKey, rangeKey);
  const netCostConfig = resolveNetCostBonusConfig(draft.ownerId, isLh ? normalizeLhRangeKey(rangeKey) : rangeKey);
  const { mode: baseAmountMode, value: baseAmount } = resolveNoticeBaseAmount({
    ...draft,
    baseMultiplier: defaults?.baseMultiplier,
  });
  const bidRate = draft.bidRate || defaults?.bidRate || '';
  const adjustmentRate = draft.adjustmentRate || defaults?.adjustmentRate || '';
  const autoBid = calculateNoticeBidAmount({
    ...draft, selectedRangeKey: rangeKey, baseAmount, bidRate, adjustmentRate,
  });
  const autoMode = draft.bidAmountMode !== 'manual';
  const bidAmount = autoMode && (defaults || usesNetCostBidFloor(draft.ownerId, rangeKey))
    ? formatPlainAmount(autoBid.amount)
    : draft.bidAmount;
  const { perfectPerformanceAmount, perfectPerformanceBasis } = resolvePerfectPerformance({
    ownerKeyUpper: ownerKey,
    selectedRangeKey: rangeKey,
    estimatedAmount: draft.estimatedAmount,
    baseAmount,
    fileType: draft.fileType,
  });
  const netCostBonus = calculateNetCostBonus({
    config: netCostConfig,
    baseAmount: toNumber(baseAmount),
    netCostAmount: toNumber(draft.netCostAmount),
    aValue: toNumber(draft.aValue),
  });

  const update = (patch) => setUpdates((prev) => ({ ...prev, ...patch }));
  const setField = (key) => (value) => update({ [key]: value });
  const changeField = (key) => (event) => setField(key)(event.target.value);
  const changeScope = (ownerId, rangeId) => {
    const nextDefaults = resolveNoticeBidDefaults(String(ownerId).toUpperCase(), rangeId);
    const nextBase = resolveNoticeBaseAmount({
      estimatedAmount: draft.estimatedAmount,
      baseAmount,
      baseAmountMode: defaults ? baseAmountMode : undefined,
      baseMultiplier: nextDefaults?.baseMultiplier,
    });
    update({
      ownerId,
      rangeId,
      baseAmount: nextBase.value,
      baseAmountMode: nextBase.mode,
      ...(!usesBidAmountLimit(ownerId, rangeId) ? { bidAmount: '', bidAmountMode: 'auto' } : {}),
    });
  };
  const changeDeadline = (key, value) => {
    setDeadlineEdited(true);
    setDeadlineError('');
    setDeadline((prev) => ({ ...prev, [key]: value }));
  };
  const changeTime = (key) => (event) => changeDeadline(key, event.target.value.replace(/\D/g, '').slice(0, 2));

  const save = (event) => {
    event.preventDefault();
    const patch = { ...updates, baseAmount, baseAmountMode };
    if (deadlineEdited) {
      const nextDeadline = buildBidDeadline(deadline.date, deadline.period, deadline.hour, deadline.minute);
      if (deadline.date && !nextDeadline) {
        setDeadlineError('개찰 시간을 확인해 주세요. 시는 1–12, 분은 0–59 범위로 입력하세요.');
        return;
      }
      patch.bidDeadline = nextDeadline;
    }
    onSave(patch);
  };

  return (
    <main
      className="board-notice-window"
      aria-labelledby="board-notice-window-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) onClose();
      }}
    >
      <form onSubmit={save}>
        <header className="board-notice-window-header">
          <h2 id="board-notice-window-title" ref={titleRef} tabIndex={-1}>공고정보 입력</h2>
          <button type="button" className="board-notice-close" aria-label="닫기" onClick={onClose}>×</button>
        </header>
        <div className="board-notice-window-body">
          <section className="board-notice-section" aria-labelledby="board-notice-basic-title">
            <h3 id="board-notice-basic-title">기본 정보</h3>
            <div className="board-notice-fields board-notice-fields--basic">
              <NoticeField label="발주처">
                <select value={group.id} onChange={(event) => {
                  const next = agreementGroupsForBoard.find((item) => item.id === event.target.value);
                  if (next) changeScope(next.ownerId, next.items[0]?.key || null);
                }}>
                  {agreementGroupsForBoard.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </NoticeField>
              <NoticeField label="금액 구간">
                <select value={rangeKey || ''} onChange={(event) => changeScope(draft.ownerId, event.target.value)}>
                  {group.items.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
                </select>
              </NoticeField>
              <label className="board-notice-field excel-industry-field" data-industry={draft.industryLabel}>
                <span>공종</span>
                <select value={draft.industryLabel} onChange={(event) => {
                  const industryLabel = event.target.value;
                  update({ industryLabel, fileType: industryToFileType(industryLabel) || draft.fileType });
                }}>
                  <option value="">선택</option>
                  {INDUSTRY_OPTIONS.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
              <NoticeField label="공고번호"><input value={draft.noticeNo} onChange={changeField('noticeNo')} placeholder="예: R26BK…" /></NoticeField>
              <NoticeField label="공고명" wide><input value={draft.noticeTitle} onChange={changeField('noticeTitle')} /></NoticeField>
              <NoticeField label="공고일"><input type="date" value={draft.noticeDate} onChange={changeField('noticeDate')} /></NoticeField>
              <div className="board-notice-field is-wide">
                <span>개찰일</span>
                <div className="board-notice-datetime">
                  <input type="date" aria-label="개찰 날짜" value={deadline.date} onChange={(event) => changeDeadline('date', event.target.value)} />
                  <select aria-label="개찰 오전 또는 오후" value={deadline.period} onChange={(event) => changeDeadline('period', event.target.value)}>
                    <option value="AM">오전</option>
                    <option value="PM">오후</option>
                  </select>
                  <input inputMode="numeric" aria-label="개찰 시" placeholder="시" value={deadline.hour} onChange={changeTime('hour')} />
                  <span aria-hidden="true">:</span>
                  <input inputMode="numeric" aria-label="개찰 분" placeholder="분" value={deadline.minute} onChange={changeTime('minute')} />
                </div>
                {deadlineError && <small className="board-notice-warning" role="alert">{deadlineError}</small>}
              </div>
              {draft.fileType !== original.fileType && (
                <p className="board-notice-warning is-wide" role="status">공종 변경을 반영하면 기존 후보와 업체 배치가 초기화됩니다.</p>
              )}
            </div>
          </section>

          <section className="board-notice-section" aria-labelledby="board-notice-amounts-title">
            <h3 id="board-notice-amounts-title">금액 및 투찰</h3>
            <div className="board-notice-fields">
              <NoticeField label="추정가격">
                <AmountInput value={draft.estimatedAmount} onChange={setField('estimatedAmount')} placeholder="원" />
              </NoticeField>
              <div className="board-notice-field">
                <NoticeField label="기초금액">
                  <AmountInput value={baseAmount} onChange={setField('baseAmount')} placeholder="원" readOnly={baseAmountMode === 'auto'} />
                </NoticeField>
                {defaults && (
                  <select
                    aria-label="기초금액 입력 방식"
                    value={baseAmountMode}
                    onChange={(event) => update({ baseAmountMode: event.target.value, baseAmount })}
                  >
                    <option value="auto">자동계산</option>
                    <option value="manual">직접입력</option>
                  </select>
                )}
                {baseAmountMode === 'auto' && <small>추정가격 × {defaults.baseMultiplier}배</small>}
              </div>
              {showAValue && <NoticeField label="A값"><AmountInput value={draft.aValue} onChange={setField('aValue')} placeholder="원" /></NoticeField>}
              {showAValue && netCostConfig && (
                <NoticeField label="순공사원가"><AmountInput value={draft.netCostAmount} onChange={setField('netCostAmount')} placeholder="원" /></NoticeField>
              )}
              <NoticeField label="사정율 (%)"><input value={adjustmentRate} onChange={changeField('adjustmentRate')} placeholder="예: 101.5" /></NoticeField>
              <NoticeField label="투찰율 (%)"><input value={bidRate} onChange={changeField('bidRate')} placeholder="예: 86.745" /></NoticeField>
              {netCostConfig && (
                <NoticeField label="순공사원가가점">
                  <input
                    inputMode="decimal"
                    value={draft.netCostBonusOverride}
                    placeholder={netCostBonus.score == null ? '-' : netCostBonus.score.toFixed(2)}
                    onChange={(event) => {
                      const value = event.target.value.replace(/[^0-9.]/g, '');
                      if ((value.match(/\./g) || []).length <= 1) setField('netCostBonusOverride')(value);
                    }}
                  />
                  {netCostBonus.notice && <small>{netCostBonus.notice}</small>}
                  {netCostBonus.penaltyNotice && <small>올라탈수록 점수 깎임</small>}
                </NoticeField>
              )}
              {isLh ? (
                <NoticeField label="시공비율기준금액"><AmountInput value={draft.ratioBaseAmount} onChange={setField('ratioBaseAmount')} placeholder="원" /></NoticeField>
              ) : (
                <div className="board-notice-field">
                  <NoticeField label="투찰금액">
                    {hasBidCriteria ? (
                      <AmountInput value={bidAmount} onChange={setField('bidAmount')} placeholder="원" disabled={autoMode} />
                    ) : <input value="해당 없음" disabled />}
                  </NoticeField>
                  {hasBidCriteria && (
                    <label className="board-notice-check">
                      <input
                        type="checkbox"
                        checked={autoMode}
                        onChange={(event) => update({
                          bidAmountMode: event.target.checked ? 'auto' : 'manual',
                          bidAmount: event.target.checked ? formatPlainAmount(autoBid.amount) : bidAmount,
                        })}
                      />
                      투찰금액 자동계산
                    </label>
                  )}
                  {!hasBidCriteria && <small>가능지분 제한 기준 없음</small>}
                  {!String(draft.aValue || '').trim() && <small className="board-notice-warning">A값 반드시 확인하세요!</small>}
                  {autoMode && autoBid.usesNetCostFloor && <small>순공사원가 반영금액 적용</small>}
                </div>
              )}
              <NoticeField label="실적만점금액" wide>
                <input
                  readOnly
                  placeholder="금액 입력 시 자동 계산"
                  value={perfectPerformanceAmount > 0 ? `${Math.round(perfectPerformanceAmount).toLocaleString('ko-KR')}${perfectPerformanceBasis ? ` (${perfectPerformanceBasis})` : ''}` : ''}
                />
              </NoticeField>
            </div>
          </section>

          <section className="board-notice-section" aria-labelledby="board-notice-eligibility-title">
            <h3 id="board-notice-eligibility-title">참가자격 및 의무지역</h3>
            <div className="board-notice-fields">
              <NoticeField label="참가자격 산출방식">
                <select value={draft.entryMode} onChange={(event) => {
                  const entryMode = event.target.value;
                  update({ entryMode, ...(entryMode === 'none' ? { entryAmount: '' } : {}) });
                }}>
                  <option value="ratio">비율제</option>
                  <option value="sum">단순합산제</option>
                  <option value="none">없음</option>
                </select>
              </NoticeField>
              {draft.entryMode !== 'none' && (
                <NoticeField label="참가자격금액"><AmountInput value={draft.entryAmount} onChange={setField('entryAmount')} placeholder="원" /></NoticeField>
              )}
              <NoticeField label="참여업체수">
                <select value={draft.participantLimit} onChange={(event) => {
                  const count = Number(event.target.value);
                  update({ participantLimit: count, groupSize: count });
                }}>
                  {[2, 3, 4, 5].map((count) => <option key={count} value={count}>{count}개</option>)}
                </select>
              </NoticeField>
              {isSplit && (
                <>
                  <NoticeField label="분담이행방식 공종">
                    <select value={draft.splitIndustryLabel} onChange={changeField('splitIndustryLabel')}>
                      <option value="">선택</option>
                      {INDUSTRY_OPTIONS.map((item) => <option key={item}>{item}</option>)}
                    </select>
                  </NoticeField>
                  <NoticeField label="분담이행 참가자격"><AmountInput value={draft.splitEntryAmount} onChange={setField('splitEntryAmount')} placeholder="원" /></NoticeField>
                </>
              )}
              <NoticeField label="의무지분 (%)"><input inputMode="decimal" value={draft.regionDutyRate} onChange={changeField('regionDutyRate')} placeholder="예: 49" /></NoticeField>
            </div>
            <BoardNoticeDutyRegions fileType={draft.fileType} selected={draft.dutyRegions} onChange={setField('dutyRegions')} />
          </section>
        </div>
        <footer className="board-notice-window-footer">
          <button type="button" className="excel-btn" onClick={onClose}>취소</button>
          <button type="submit" className="excel-btn primary">반영</button>
        </footer>
      </form>
    </main>
  );
}
