import React from 'react';
import { readContractShareOverride } from '../../../../shared/agreements/boardContractShares.js';
import './BoardShareFields.css';

export default function BoardShareFields({ scoreField, scoreShare, contractShare, onContractShareChange }) {
  const [draft, setDraft] = React.useState(null);
  const override = readContractShareOverride(contractShare);
  const displayValue = override ?? scoreShare;

  const handleChange = (event) => {
    const text = event.target.value.replace(/[^0-9.]/g, '');
    const value = readContractShareOverride(text);
    if (value === null && text !== '' && text !== '.') return;
    setDraft(text);
    if (text !== '.') onContractShareChange(value ?? '');
  };

  return (
    <div className="board-share-fields">
      <div className="board-share-line board-share-score">
        <span aria-hidden="true">계산</span>
        {scoreField}
      </div>
      <label className="board-share-line board-share-contract" data-manual={override !== null}>
        <span aria-hidden="true">실제</span>
        <span className="board-share-contract-control">
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            aria-label="실제 협정 지분 (%)"
            title="문자생성에 사용할 지분입니다. 비워두면 계산 지분을 따라갑니다."
            placeholder="–"
            value={draft ?? displayValue}
            onChange={handleChange}
            onBlur={() => setDraft(null)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === 'Escape') {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
          />
          <span aria-hidden="true">%</span>
        </span>
      </label>
    </div>
  );
}
