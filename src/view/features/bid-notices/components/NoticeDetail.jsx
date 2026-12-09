import React, { useEffect, useRef, useState } from 'react';
import { getNotice } from '../services/bidNoticesApi.js';
import { money, INDUSTRY_LABELS, jointDutyLabel } from '../services/noticeFormat.js';

function safeNoticeUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export default function NoticeDetail({ id, onClose }) {
  const dialog = useRef(null);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement;
    element.showModal();
    const controller = new AbortController();
    getNotice(id, controller.signal).then(setNotice).catch((reason) => {
      if (!controller.signal.aborted) setError(reason.message);
    });
    return () => { controller.abort(); element.close(); previousFocus?.focus(); };
  }, [id]);
  const url = safeNoticeUrl(notice?.url);
  return (
    <dialog ref={dialog} className="bid-detail" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} aria-labelledby="bid-detail-title">
      <header><h2 id="bid-detail-title">공고 상세정보</h2><button type="button" onClick={onClose} autoFocus aria-label="상세정보 닫기">닫기</button></header>
      {error && <p role="alert" className="bid-error">{error}</p>}
      {!notice && !error && <p>상세정보를 불러오는 중입니다.</p>}
      {notice && <>
        <p className="bid-detail-number">{notice.number}-{notice.order} · {notice.status}</p><h3>{notice.title}</h3>
        <dl>
          {[
            ['종목', notice.industries.map((industry) => INDUSTRY_LABELS[industry]).join(' · ')],
            ['주공종', notice.mainIndustry], ['공고기관', notice.agency], ['수요기관', notice.demandAgency],
            ['참가가능지역', notice.regions.join(' / ') || '확인 중'], ['공사현장', notice.siteRegion],
            ['기초금액', money(notice.baseAmount)], ['추정가격', money(notice.estimatedPrice)],
            ['기초금액 공개일', notice.baseAmountPublishedAt], ['공고일', notice.publishedAt],
            ['참가자격 등록마감', notice.registrationDeadline], ['협정 마감', notice.agreementDeadline],
            ['투찰 마감', notice.bidDeadline], ['개찰일', notice.openingAt],
            ['계약방법', notice.contractMethod], ['공동수급방식', notice.jointMethod], ['심사방식', notice.evaluationMethod],
            ['지역의무 공동도급', jointDutyLabel(notice) || '공고서 참고'],
            ['의무지역 확인 시각', notice.jointDutyCheckedAt ? new Date(notice.jointDutyCheckedAt).toLocaleString('ko-KR') : '—'],
            ['서버 확인 시각', new Date(notice.collectedAt).toLocaleString('ko-KR')],
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
        </dl>
        <p className="bid-detail-note">금액·참가조건과 변경사항은 원문을 함께 확인하세요. 협정보드 연결은 후속 단계에서 추가합니다.</p>
        {url && <a className="bid-primary-link" href={url} target="_blank" rel="noopener noreferrer">공고 원문 열기</a>}
      </>}
    </dialog>
  );
}
