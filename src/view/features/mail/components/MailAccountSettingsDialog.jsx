import React from 'react';
import { createPortal } from 'react-dom';
import Modal from '../../../../components/Modal.jsx';

export default function MailAccountSettingsDialog({ senderName, senderEmail, naverPassword, onApply, onClose }) {
  const [draftSenderName, setDraftSenderName] = React.useState(senderName);
  const [draftSenderEmail, setDraftSenderEmail] = React.useState(senderEmail);
  const [draftPassword, setDraftPassword] = React.useState(naverPassword);
  const senderNameRef = React.useRef(null);

  return createPortal(
    <Modal
      open
      size="sm"
      title="메일 계정설정"
      ariaLabel="메일 계정설정"
      boxClassName="mail-account-dialog"
      contentClassName="mail-account-dialog__fields"
      initialFocusRef={senderNameRef}
      confirmLabel="적용"
      disableEscClose={false}
      onSave={() => onApply({ senderName: draftSenderName, senderEmail: draftSenderEmail, naverPassword: draftPassword })}
      onClose={onClose}
    >
      <span className="mail-hint mail-smtp-server-notice">SMTP 서버 smtp.naver.com</span>
      <label>
        발신자 이름
        <input ref={senderNameRef} value={draftSenderName} onChange={(event) => setDraftSenderName(event.target.value)} placeholder="예: 홍길동" />
      </label>
      <label>
        발신 이메일
        <input type="email" value={draftSenderEmail} onChange={(event) => setDraftSenderEmail(event.target.value)} placeholder="example@naver.com" />
      </label>
      <label>
        SMTP 비밀번호
        <input
          type="password"
          autoComplete="new-password"
          value={draftPassword}
          onChange={(event) => setDraftPassword(event.target.value)}
          placeholder="네이버 애플리케이션 비밀번호"
          aria-describedby="mail-smtp-password-hint"
        />
        <span id="mail-smtp-password-hint" className="mail-hint">네이버에서 발급한 애플리케이션 비밀번호를 입력하세요.</span>
      </label>
      <span className="mail-hint">프로필에 보관하려면 적용 후 ‘현재 설정 저장’을 눌러 주세요.</span>
    </Modal>,
    document.body,
  );
}
