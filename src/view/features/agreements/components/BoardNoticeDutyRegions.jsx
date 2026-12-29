import React from 'react';
import { getWebRegions } from '../../../../shared/searchClient.js';

function DutyRegionPicker({ id, fileType, selected, onChange }) {
  const [query, setQuery] = React.useState('');
  const [regions, setRegions] = React.useState(null);
  const [loadError, setLoadError] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    getWebRegions(fileType || 'all')
      .then((data) => {
        if (!active) return;
        const names = Array.isArray(data) ? data : [];
        setRegions([...new Set(names.map((name) => String(name || '').trim()).filter((name) => name && name !== '전체'))]
          .sort((a, b) => a.localeCompare(b, 'ko-KR')));
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => { active = false; };
  }, [fileType]);

  const keyword = query.trim().toLowerCase();
  const results = [...new Set([...selected, ...(regions || [])])]
    .filter((region) => region.toLowerCase().includes(keyword));

  return (
    <div id={id} className="board-notice-region-picker">
      <input
        aria-label="지역명 검색"
        placeholder="지역명 검색"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
      />
      {loadError && <p role="status">지역 목록을 불러오지 못했습니다.</p>}
      {!regions && !loadError && <p role="status">지역 목록 불러오는 중…</p>}
      {regions && results.length === 0 && <p role="status">검색 결과가 없습니다.</p>}
      {results.length > 0 && (
        <div className="board-notice-region-options">
          {results.map((region) => (
            <label className="board-notice-region-option" key={region}>
              <input
                type="checkbox"
                checked={selected.includes(region)}
                onChange={(event) => onChange(event.target.checked ? [...selected, region] : selected.filter((name) => name !== region))}
              />
              {region}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BoardNoticeDutyRegions({ fileType, selected, onChange }) {
  const pickerId = React.useId();
  const [pickerOpen, setPickerOpen] = React.useState(false);

  return (
    <div className="board-notice-duty-regions" data-selected={selected.length > 0}>
      <div className="board-notice-duty-regions-header">
        <h4>의무지역</h4>
        <div className="board-notice-region-actions">
          {selected.length > 0 && (
            <button type="button" className="excel-btn" onClick={() => onChange([])}>선택 초기화</button>
          )}
          <button
            type="button"
            className="excel-btn board-notice-region-toggle"
            aria-expanded={pickerOpen}
            aria-controls={pickerOpen ? pickerId : undefined}
            onClick={() => setPickerOpen((open) => !open)}
          >
            {pickerOpen ? '지역 목록 닫기' : '지역 선택'}
          </button>
        </div>
      </div>
      <div aria-live="polite">
        {selected.length ? (
          <ul className="board-notice-region-selection" role="list" aria-label="선택한 의무지역">
            {selected.map((region) => <li key={region}>{region}</li>)}
          </ul>
        ) : (
          <p className="board-notice-region-empty">미지정</p>
        )}
      </div>
      {pickerOpen && (
        <DutyRegionPicker key={fileType} id={pickerId} fileType={fileType} selected={selected} onChange={onChange} />
      )}
    </div>
  );
}
