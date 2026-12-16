import React, { useEffect, useId, useRef } from 'react';
import MailIcon from './MailIcon.jsx';
import './MailProgressDialog.css';

const PHASE_LABELS = {
  preparing: '첨부파일 준비 중',
  sending: '메일 전송 중',
  waiting: '다음 발송 대기',
};

export default function MailProgressDialog({ company, phase, processed, total }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const progressLabelId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="mail-dispatch-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => event.preventDefault()}
    >
      <header className="mail-dispatch-dialog__header">
        <span className="mail-dispatch-dialog__icon"><MailIcon name="send" size={22} /></span>
        <h2 id={titleId}>메일 발송 중</h2>
      </header>

      <div className="mail-dispatch-dialog__company" role="status" aria-atomic="true">
        <div>
          <span className="mail-dispatch-dialog__phase">{PHASE_LABELS[phase]}</span>
          <strong className="mail-dispatch-dialog__name">{company}</strong>
        </div>
        <span className="mail-dispatch-dialog__spinner" aria-hidden="true" />
      </div>

      <div className="mail-dispatch-dialog__progress">
        <div className="mail-dispatch-dialog__progress-heading">
          <span id={progressLabelId}>전체 진행</span>
          <span><strong>{processed}</strong> / {total}건 처리</span>
        </div>
        <div
          className="mail-dispatch-dialog__track"
          role="progressbar"
          aria-labelledby={progressLabelId}
          aria-valuenow={processed}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuetext={`총 ${total}건 중 ${processed}건 처리`}
        >
          <span style={{ width: `${(processed / total) * 100}%` }} />
        </div>
      </div>
    </dialog>
  );
}
