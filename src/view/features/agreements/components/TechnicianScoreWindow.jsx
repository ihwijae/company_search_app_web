import React from 'react';
import './TechnicianScoreWindow.css';

const normalizeCompanySearch = (value) => String(value || '').replace(/\s+/g, '').toLowerCase();

export default function TechnicianScoreWindow({
  technicianTarget,
  technicianTargetOptions = [],
  onTargetChange,
  technicianScoreTotal = 0,
  technicianEditable = true,
  canSave = technicianEditable,
  technicianEvaluationEnabled = true,
  saving = false,
  message = '',
  referenceDate = '',
  onReferenceDateChange,
  loadedReferenceDate = '',
  onAddTechnicianEntry,
  technicianEntries = [],
  onUpdateTechnicianEntry,
  onRemoveTechnicianEntry,
  onSave,
  onClose,
  formatTechnicianScore,
  computeTechnicianScore,
  gradeOptions = [],
  careerOptions = [],
  managementOptions = [],
}) {
  const [companyQuery, setCompanyQuery] = React.useState('');
  const targetSelectRef = React.useRef(null);
  const searchTerm = normalizeCompanySearch(companyQuery);
  const targetKey = `${technicianTarget.groupIndex}:${technicianTarget.slotIndex}`;
  const matchingOptions = searchTerm
    ? technicianTargetOptions.filter((option) => normalizeCompanySearch(option.companyName).includes(searchTerm))
    : [];

  const selectSearchResult = ({ groupIndex, slotIndex }) => {
    onTargetChange({ groupIndex, slotIndex });
    setCompanyQuery('');
    targetSelectRef.current?.focus();
  };

  return (
    <div className="technician-score">
      <header className="technician-score__header">
        <h1>기술자점수 계산</h1>
        <div className="technician-score__actions">
          <button type="button" className="technician-score__button technician-score__button--close" onClick={onClose} disabled={saving}>
            닫기
          </button>
          <button type="button" className="technician-score__button technician-score__button--save" onClick={onSave} disabled={!canSave}>
            {saving ? '저장 중…' : '저장'}
          </button>
        </div>
      </header>

      <main className="technician-score__body">
        <div className="technician-score__overview">
          <div className="technician-score__target">
            <div className="technician-score__search">
              <label>
                업체명 검색
                <input
                  type="search"
                  placeholder="업체명 입력"
                  value={companyQuery}
                  disabled={saving}
                  onChange={(event) => setCompanyQuery(event.target.value)}
                />
              </label>
              {searchTerm && (matchingOptions.length ? (
                <ul className="technician-score__search-results" role="list" aria-label="업체명 검색 결과">
                  {matchingOptions.map((option) => (
                    <li key={option.key}>
                      <button
                        type="button"
                        className="technician-score__search-result"
                        disabled={saving}
                        onClick={() => selectSearchResult(option)}
                      >
                        {option.label}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="technician-score__search-status" role="status">일치하는 업체가 없습니다.</p>
              ))}
            </div>
            <label>
              편집 업체
              <select
                ref={targetSelectRef}
                value={targetKey}
                disabled={saving}
                onChange={(event) => {
                  const [groupIndex, slotIndex] = event.target.value.split(':').map(Number);
                  onTargetChange({ groupIndex, slotIndex });
                }}
              >
                {technicianTargetOptions.map((option) => (
                  <option key={option.key} value={option.key}>{option.label}</option>
                ))}
              </select>
            </label>
            <label>
              기준일
              <input
                type="date"
                value={referenceDate}
                disabled={!technicianEditable}
                onChange={(event) => onReferenceDateChange(event.target.value)}
              />
            </label>
            {loadedReferenceDate && (
              <strong className="technician-score__reference-source">저장된 기준일 {loadedReferenceDate}</strong>
            )}
          </div>
          <div className="technician-score__total" role="status">
            <span>총점</span>
            <div><strong>{formatTechnicianScore(technicianScoreTotal)}</strong> 점</div>
          </div>
        </div>

        {!technicianEvaluationEnabled && (
          <p className="technician-score__warning">소방 공종은 기술자점수가 평가 제외입니다.</p>
        )}
        {message && <p className="technician-score__warning" role="status">{message}</p>}

        <section className="technician-score__entries">
          <div className="technician-score__entries-header">
            <h2>기술자 입력</h2>
            <button type="button" className="technician-score__button technician-score__button--add" onClick={onAddTechnicianEntry} disabled={!technicianEditable}>
              <span aria-hidden="true">+</span> 기술자 추가
            </button>
          </div>
          {technicianEntries.length === 0 ? (
            <p className="technician-score__empty">추가된 기술자가 없습니다.</p>
          ) : (
            <>
              <div className="technician-score__row technician-score__headings" aria-hidden="true">
                <span>등급계수</span>
                <span>경력계수</span>
                <span>관리능력계수</span>
                <span>인원</span>
                <span>점수</span>
              </div>
              {technicianEntries.map((entry) => (
                <div className="technician-score__row" key={entry.id}>
                  <label>
                    <span>등급계수</span>
                    <select
                      value={entry.grade}
                      disabled={!technicianEditable}
                      onChange={(event) => onUpdateTechnicianEntry(entry.id, 'grade', event.target.value)}
                    >
                      <option value="">등급 선택</option>
                      {gradeOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>경력계수</span>
                    <select
                      value={entry.careerCoeff}
                      disabled={!technicianEditable}
                      onChange={(event) => onUpdateTechnicianEntry(entry.id, 'careerCoeff', event.target.value)}
                    >
                      {careerOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>관리능력계수</span>
                    <select
                      value={entry.managementCoeff}
                      disabled={!technicianEditable}
                      onChange={(event) => onUpdateTechnicianEntry(entry.id, 'managementCoeff', event.target.value)}
                    >
                      {managementOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>인원</span>
                    <input
                      inputMode="numeric"
                      value={entry.count}
                      disabled={!technicianEditable}
                      onChange={(event) => onUpdateTechnicianEntry(entry.id, 'count', event.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="인원"
                    />
                  </label>
                  <div className="technician-score__entry-score">
                    <span className="technician-score__mobile-label">점수</span>
                    <strong>{formatTechnicianScore(computeTechnicianScore(entry))}점</strong>
                  </div>
                  <button type="button" className="technician-score__button technician-score__button--remove" onClick={() => onRemoveTechnicianEntry(entry.id)} disabled={!technicianEditable}>
                    삭제
                  </button>
                </div>
              ))}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
