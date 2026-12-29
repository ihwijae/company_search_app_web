import React from 'react';
import AmountInput from '../../../../components/AmountInput.jsx';
import useAgreementBatchSms from '../hooks/useAgreementBatchSms.js';
import AgreementBatchSmsPreview from './AgreementBatchSmsPreview.jsx';
import './AgreementLoadModal.css';

const AGREEMENTS_PER_PAGE = 15;

export default function AgreementLoadModal({
  open,
  onClose,
  filters,
  setFilters,
  dutyRegionOptions,
  rangeOptions,
  agreementGroups,
  industryOptions,
  items,
  availableItems = items,
  busy,
  error,
  onLoad,
  onSetSmsStatus,
  onDelete,
  onResetFilters,
  formatAmount,
  detachedWindow = false,
}) {
  const modalRef = React.useRef(null);
  const listRef = React.useRef(null);
  const dragStateRef = React.useRef(null);
  const userMovedRef = React.useRef(false);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [position, setPosition] = React.useState({ x: 24, y: 24 });
  const [smsUpdatingPaths, setSmsUpdatingPaths] = React.useState([]);
  const smsUpdatingPathsRef = React.useRef(new Set());
  const loadPendingRef = React.useRef(false);
  const batch = useAgreementBatchSms(open, availableItems, !busy && !error);
  const totalPages = Math.max(1, Math.ceil(items.length / AGREEMENTS_PER_PAGE));
  const pagedItems = React.useMemo(() => {
    const start = (currentPage - 1) * AGREEMENTS_PER_PAGE;
    return items.slice(start, start + AGREEMENTS_PER_PAGE);
  }, [currentPage, items]);

  const clampPosition = React.useCallback((nextX, nextY) => {
    const modal = modalRef.current;
    if (!modal || typeof window === 'undefined') {
      return { x: Math.max(12, nextX), y: Math.max(12, nextY) };
    }
    const padding = window.innerWidth <= 768 ? 12 : 24;
    const width = modal.offsetWidth || 0;
    const height = modal.offsetHeight || 0;
    const maxX = Math.max(padding, window.innerWidth - width - padding);
    const maxY = Math.max(padding, window.innerHeight - height - padding);
    return {
      x: Math.min(Math.max(padding, nextX), maxX),
      y: Math.min(Math.max(padding, nextY), maxY),
    };
  }, []);

  React.useEffect(() => {
    if (!open) return;
    setCurrentPage(1);
  }, [filters, open]);

  React.useEffect(() => {
    if (!open) return;
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages, open]);

  React.useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [currentPage, filters, open]);

  React.useEffect(() => {
    if (!open || detachedWindow) return undefined;
    userMovedRef.current = false;
    const frameId = window.requestAnimationFrame(() => {
      const modal = modalRef.current;
      if (!modal) return;
      const padding = window.innerWidth <= 768 ? 12 : 24;
      const centeredX = Math.max(padding, Math.round((window.innerWidth - modal.offsetWidth) / 2));
      const centeredY = Math.max(padding, Math.round((window.innerHeight - modal.offsetHeight) / 2));
      setPosition(clampPosition(centeredX, centeredY));
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [open, detachedWindow, clampPosition]);

  React.useEffect(() => {
    if (!open || detachedWindow || userMovedRef.current) return undefined;
    const frameId = window.requestAnimationFrame(() => {
      const modal = modalRef.current;
      if (!modal) return;
      const padding = window.innerWidth <= 768 ? 12 : 24;
      const centeredX = Math.max(padding, Math.round((window.innerWidth - modal.offsetWidth) / 2));
      const centeredY = Math.max(padding, Math.round((window.innerHeight - modal.offsetHeight) / 2));
      setPosition(clampPosition(centeredX, centeredY));
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [open, detachedWindow, busy, error, items.length, currentPage, totalPages, clampPosition]);

  React.useEffect(() => {
    if (!open || detachedWindow) return undefined;
    const handleResize = () => {
      setPosition((prev) => clampPosition(prev.x, prev.y));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [open, detachedWindow, clampPosition]);

  React.useEffect(() => {
    if (!open || detachedWindow) return undefined;
    const handlePointerMove = (event) => {
      const dragState = dragStateRef.current;
      if (!dragState) return;
      setPosition(clampPosition(
        event.clientX - dragState.offsetX,
        event.clientY - dragState.offsetY,
      ));
    };
    const handlePointerUp = () => {
      if (!dragStateRef.current) return;
      dragStateRef.current = null;
      document.body.classList.remove('agreement-load-dragging');
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      document.body.classList.remove('agreement-load-dragging');
      dragStateRef.current = null;
    };
  }, [open, detachedWindow, clampPosition]);

  if (!open) return null;

  const resolveIndustryBadgeClass = (label) => {
    const value = String(label || '');
    if (value.includes('전기')) return 'agreement-badge agreement-badge--eung';
    if (value.includes('통신')) return 'agreement-badge agreement-badge--tongsin';
    if (value.includes('소방')) return 'agreement-badge agreement-badge--sobang';
    return 'agreement-badge';
  };

  const resolveOwnerBadgeClass = (label) => {
    const value = String(label || '').toUpperCase();
    if (value.includes('LH')) return 'agreement-badge agreement-badge--owner-lh';
    if (value.includes('MOIS') || value.includes('행안부')) return 'agreement-badge agreement-badge--owner-mois';
    if (value.includes('PPS') || value.includes('조달청') || value.includes('KGAS') || value.includes('한국가스공사')) return 'agreement-badge agreement-badge--owner-pps';
    return 'agreement-badge';
  };

  const handleDragStart = (event) => {
    if (detachedWindow) return;
    if (event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest('button, input, select, textarea, a')) return;
    const modal = modalRef.current;
    if (!modal) return;
    const rect = modal.getBoundingClientRect();
    dragStateRef.current = {
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
    };
    userMovedRef.current = true;
    document.body.classList.add('agreement-load-dragging');
  };

  const handleSetSmsStatus = async (path, nextStatus) => {
    if (!path || smsUpdatingPathsRef.current.has(path)) return;
    smsUpdatingPathsRef.current.add(path);
    setSmsUpdatingPaths(Array.from(smsUpdatingPathsRef.current));
    try {
      await onSetSmsStatus(path, nextStatus);
    } finally {
      smsUpdatingPathsRef.current.delete(path);
      setSmsUpdatingPaths(Array.from(smsUpdatingPathsRef.current));
    }
  };

  const handleLoad = async (path) => {
    if (busy || batch.generating || loadPendingRef.current) return;
    loadPendingRef.current = true;
    try {
      await onLoad(path);
    } finally {
      loadPendingRef.current = false;
    }
  };

  return (
    <div className={detachedWindow ? 'agreement-load-window-shell' : 'agreement-load-overlay'}>
      <div
        ref={modalRef}
        className={`agreement-load-modal${detachedWindow ? ' agreement-load-modal--window' : ''}`}
        style={detachedWindow ? undefined : { left: `${position.x}px`, top: `${position.y}px` }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="agreement-load-header" onPointerDown={handleDragStart}>
          <h3>협정 불러오기</h3>
          {!batch.preview && <span className="agreement-load-hint">공고번호 또는 공고명을 클릭해 불러오기</span>}
          <button type="button" className="agreement-load-close" aria-label="닫기" onClick={onClose}>×</button>
        </div>
        {batch.preview && <AgreementBatchSmsPreview preview={batch.preview} onBack={batch.closePreview} />}
        <div className="agreement-load-filters" hidden={Boolean(batch.preview)}>
          <label>
            <span>공고번호 검색</span>
            <input
              value={filters.noticeNo || ''}
              onChange={(event) => setFilters((prev) => ({ ...prev, noticeNo: event.target.value }))}
              placeholder="공고번호 입력"
            />
          </label>
          <label className="agreement-load-filter-title">
            <span>공고명 검색</span>
            <input
              value={filters.noticeTitle || ''}
              onChange={(event) => setFilters((prev) => ({ ...prev, noticeTitle: event.target.value }))}
              placeholder="공고명 입력"
            />
          </label>
          <label>
            <span>발주처</span>
            <select
              value={filters.ownerId}
              onChange={(event) => setFilters((prev) => ({ ...prev, ownerId: event.target.value }))}
            >
              <option value="">전체</option>
              {agreementGroups.map((group) => (
                <option key={group.ownerId} value={group.ownerId}>{group.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>금액 구간</span>
            <select
              value={filters.rangeId}
              onChange={(event) => setFilters((prev) => ({ ...prev, rangeId: event.target.value }))}
            >
              <option value="">전체</option>
              {rangeOptions.map((item) => (
                <option key={item.key} value={item.key}>{item.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>공종</span>
            <select
              value={filters.industryLabel}
              onChange={(event) => setFilters((prev) => ({ ...prev, industryLabel: event.target.value }))}
            >
              <option value="">전체</option>
              {industryOptions.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <label>
            <span>의무지역</span>
            <select
              value={filters.dutyRegion}
              onChange={(event) => setFilters((prev) => ({ ...prev, dutyRegion: event.target.value }))}
            >
              <option value="">전체</option>
              {dutyRegionOptions.map((region) => (
                <option key={region} value={region}>{region}</option>
              ))}
            </select>
          </label>
          <label>
            <span>추정금액 최소</span>
            <AmountInput
              value={filters.amountMin}
              onChange={(value) => setFilters((prev) => ({ ...prev, amountMin: value }))}
              placeholder="최소 금액"
            />
          </label>
          <label>
            <span>추정금액 최대</span>
            <AmountInput
              value={filters.amountMax}
              onChange={(value) => setFilters((prev) => ({ ...prev, amountMax: value }))}
              placeholder="최대 금액"
            />
          </label>
          <label>
            <span>정렬</span>
            <select
              value={filters.sortOrder || 'savedAtDesc'}
              onChange={(event) => setFilters((prev) => ({ ...prev, sortOrder: event.target.value }))}
            >
              <option value="noticeDateDesc">개찰일 최신순</option>
              <option value="noticeDateAsc">개찰일 오래된순</option>
              <option value="savedAtDesc">작성일 최신순</option>
              <option value="savedAtAsc">작성일 오래된순</option>
            </select>
          </label>
          <label>
            <span>문자전송</span>
            <select
              value={filters.smsStatus || ''}
              onChange={(event) => setFilters((prev) => ({ ...prev, smsStatus: event.target.value }))}
            >
              <option value="">전체</option>
              <option value="pending">전송미완료</option>
              <option value="sent">전송완료</option>
            </select>
          </label>
          <button type="button" className="excel-btn" onClick={onResetFilters}>필터 초기화</button>
        </div>
        <div className="agreement-load-list" ref={listRef} hidden={Boolean(batch.preview)}>
          {busy && <div className="agreement-load-empty">불러오는 중...</div>}
          {!busy && error && <div className="agreement-load-error">{error}</div>}
          {!busy && !error && items.length === 0 && (
            <div className="agreement-load-empty">조건에 맞는 협정이 없습니다.</div>
          )}
          {!busy && !error && pagedItems.map((item) => {
            const meta = item.meta || {};
            const isSmsSent = String(meta.smsStatus || '').trim().toLowerCase() === 'sent';
            const isSmsUpdating = smsUpdatingPaths.includes(item.path);
            const isSelected = batch.selectedPaths.has(item.path);
            const noticeTitle = [meta.noticeNo, meta.noticeTitle].filter(Boolean).join(' · ') || '협정';
            const dutyRegions = Array.isArray(meta.dutyRegions) ? meta.dutyRegions.filter(Boolean) : [];
            const amountLabel = meta.estimatedAmount != null
              ? formatAmount(meta.estimatedAmount)
              : (meta.estimatedAmountLabel || '-');
            return (
              <div key={item.path} className={`agreement-load-item${isSmsSent ? ' is-sent' : ''}`} data-selected={isSelected}>
                <input
                  type="checkbox"
                  className="agreement-load-select"
                  aria-label={`다중 문자생성에 선택 · ${noticeTitle}`}
                  checked={isSelected}
                  disabled={batch.generating}
                  onChange={(event) => batch.setSelected(item.path, event.target.checked)}
                />
                <div className="agreement-load-main">
                  <button
                    type="button"
                    className="agreement-load-title"
                    title={`${noticeTitle} (클릭하여 불러오기)`}
                    aria-label={`${noticeTitle} 불러오기`}
                    disabled={batch.generating}
                    onClick={() => handleLoad(item.path)}
                  >
                    {meta.noticeNo && <span className="agreement-load-notice-number">{meta.noticeNo}</span>}
                    {(meta.noticeTitle || !meta.noticeNo) && <span className="agreement-load-notice-name">{meta.noticeTitle || '협정'}</span>}
                  </button>
                  <div className="agreement-load-meta">
                    {(meta.ownerLabel || meta.ownerId) && (
                      <span className={resolveOwnerBadgeClass(meta.ownerLabel || meta.ownerId)}>
                        {meta.ownerLabel || meta.ownerId}
                      </span>
                    )}
                    {(meta.rangeLabel || meta.rangeId) && (
                      <span className="agreement-badge agreement-badge--range">
                        {meta.rangeLabel || meta.rangeId}
                      </span>
                    )}
                    {meta.industryLabel && (
                      <span className={resolveIndustryBadgeClass(meta.industryLabel)}>
                        {meta.industryLabel}
                      </span>
                    )}
                    {dutyRegions.map((region) => (
                      <span key={region} className="agreement-badge">{region}</span>
                    ))}
                    {(meta.savedByName || meta.savedById) && (
                      <span className="agreement-badge agreement-badge--saved-by">
                        {meta.savedByName || meta.savedById}
                      </span>
                    )}
                    <strong className="agreement-load-detail">추정금액 {amountLabel || '-'}</strong>
                    <span className="agreement-load-detail">개찰일 {meta.noticeDate || '-'}</span>
                  </div>
                </div>
                <div className="agreement-load-actions">
                  <button
                    type="button"
                    className={`agreement-load-sms-icon${isSmsSent ? ' is-sent' : ''}`}
                    title={isSmsSent ? '문자전송 완료 표시 해제' : '문자전송 완료로 표시'}
                    aria-label={isSmsSent ? '문자전송 완료 표시 해제' : '문자전송 완료로 표시'}
                    aria-pressed={isSmsSent}
                    disabled={isSmsUpdating || batch.generating}
                    onClick={() => handleSetSmsStatus(item.path, isSmsSent ? 'pending' : 'sent')}
                  >
                    {isSmsUpdating ? '…' : (isSmsSent ? '✓' : '○')}
                  </button>
                  <button type="button" className="excel-btn primary" disabled={batch.generating} onClick={() => handleLoad(item.path)}>불러오기</button>
                  <button type="button" className="excel-btn" disabled={batch.generating} onClick={() => onDelete(item.path)}>삭제</button>
                </div>
              </div>
            );
          })}
        </div>
        {!busy && !error && items.length > 0 && (
          <div className="agreement-load-pagination" hidden={Boolean(batch.preview)}>
            <div className="agreement-load-pagination__info">
              총 {items.length}건 · {currentPage} / {totalPages} 페이지
            </div>
            <div className="agreement-load-pagination__actions">
              <button
                type="button"
                className="excel-btn"
                onClick={() => setCurrentPage(1)}
                disabled={currentPage <= 1}
              >
                처음
              </button>
              <button
                type="button"
                className="excel-btn"
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={currentPage <= 1}
              >
                이전
              </button>
              <button
                type="button"
                className="excel-btn"
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={currentPage >= totalPages}
              >
                다음
              </button>
              <button
                type="button"
                className="excel-btn"
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage >= totalPages}
              >
                끝
              </button>
            </div>
          </div>
        )}
        {!batch.preview && (
          <div className="agreement-load-batch">
            <div role="status" className="agreement-load-batch-info">
              <strong>{batch.selectedCount}건 선택</strong>
              {batch.generationError && <span className="agreement-load-batch-error">{batch.generationError}</span>}
            </div>
            <div className="agreement-load-batch-actions">
              {batch.selectedCount > 0 && (
                <button type="button" className="excel-btn" disabled={batch.generating} onClick={batch.clearSelection}>
                  선택 해제
                </button>
              )}
              <button
                type="button"
                className="excel-btn primary"
                title={batch.selectedCount < 2 ? '공고를 2건 이상 선택하세요.' : undefined}
                disabled={batch.selectedCount < 2 || batch.generating || busy || Boolean(error)}
                onClick={batch.generate}
              >
                {batch.generating ? '문자 생성 중…' : '다중 협정 문자생성'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
