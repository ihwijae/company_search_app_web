import React from 'react';
import { joinSmsTexts } from '../../../../shared/agreements/generator.js';

export default function AgreementBatchSmsPreview({ preview, onBack }) {
  const { messages, warnings, selectedCount } = preview;
  const [copyFeedback, setCopyFeedback] = React.useState('');
  const titleRef = React.useRef(null);

  React.useEffect(() => { titleRef.current?.focus(); }, []);

  const copyText = async (event, text, label) => {
    const clipboard = event.currentTarget.ownerDocument.defaultView?.navigator.clipboard;
    setCopyFeedback('');
    try {
      await clipboard.writeText(text);
      setCopyFeedback(`${label} 복사했습니다.`);
    } catch {
      setCopyFeedback('복사하지 못했습니다. 문자 내용을 선택해 복사해 주세요.');
    }
  };

  return (
    <section className="agreement-batch-sms-preview" aria-labelledby="agreement-batch-sms-title">
      <div className="agreement-batch-sms-summary">
        <div>
          <h4 id="agreement-batch-sms-title" tabIndex={-1} ref={titleRef}>다중 협정 문자 미리보기</h4>
          <p>공고 {selectedCount}건 선택 · 문자 {messages.length}통 생성</p>
        </div>
        <div className="agreement-batch-sms-actions">
          <button type="button" className="excel-btn" onClick={onBack}>목록으로</button>
          <button
            type="button"
            className="excel-btn primary"
            disabled={!messages.length}
            onClick={(event) => copyText(event, joinSmsTexts(messages.map(({ text }) => text)), '전체 문자를')}
          >
            전체 복사
          </button>
        </div>
      </div>
      <div className="agreement-batch-sms-messages">
        {warnings.length > 0 && (
          <ul className="agreement-batch-sms-warnings">
            {warnings.map((warning, index) => <li key={index}>{warning}</li>)}
          </ul>
        )}
        {!messages.length && <p className="agreement-load-empty">생성된 문자가 없습니다.</p>}
        {messages.map(({ text, noticeCount }, index) => (
          <article className="agreement-batch-sms-message" key={index}>
            <div className="agreement-batch-sms-message-header">
              <h5>문자 {index + 1} · 공고 {noticeCount}건</h5>
              <button type="button" className="excel-btn" onClick={(event) => copyText(event, text, `문자 ${index + 1}을`)}>
                개별 복사
              </button>
            </div>
            <pre>{text}</pre>
          </article>
        ))}
      </div>
      <div className="agreement-batch-sms-feedback" role="status">{copyFeedback}</div>
    </section>
  );
}
