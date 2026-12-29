export const DEFAULT_SUBJECT_TEMPLATE = '{{owner}} "{{announcementNumber}} {{announcementName}}"_{{vendorName}}';
export const DEFAULT_LH_BODY_TEMPLATE = `
<div style="font-family:'Malgun Gothic',Dotum,Arial,sans-serif;font-size:19px;color:#1f2933;line-height:1.7;">
  <p style="margin:0 0 12px;color:#0455c0;font-size:22px;font-weight:bold;">
    {{owner}} "{{announcementNumber}} {{announcementName}}"의 입찰내역을 보내드립니다.
  </p>
  <p style="margin:0 0 12px;">
    이메일에 첨부된 <span style="font-weight:bold;text-decoration:underline;">ENC 파일</span> 1개만 입찰서에 첨부하셔서 투찰해 주시기 바랍니다.<br />
    함께 첨부된 엑셀파일은 투찰 시 금액 확인용이니 <span style="font-weight:bold;text-decoration:underline;">절대로 첨부하지 마시기 바랍니다.</span>
  </p>
  <p style="margin:0 0 18px;">좋은 결과 있으시기 바랍니다.</p>
  <hr style="border:none;border-top:1px solid #c9ced6;margin:16px 0;" />
  <p style="margin:4px 0;">공사명 : <strong>{{announcementName}}</strong></p>
  <p style="margin:4px 0;">공고번호 : <strong>{{announcementNumber}}</strong></p>
  <p style="margin:4px 0;">
    <strong><span style="color:#d22b2b;">{{vendorName}} 투찰금액 : {{tenderAmount}}</span></strong>
  </p>
  <p style="margin:12px 0;color:#0455c0;font-weight:bold;font-size:24px;">ENC 파일만 첨부하세요!!!</p>
  <p style="margin:4px 0;">투찰마감일 {{closingDate}}</p>
</div>`;
const DEFAULT_PPS_BODY_TEMPLATE = DEFAULT_LH_BODY_TEMPLATE
  .replace('ENC 파일', 'BID 파일')
  .replace('ENC 파일만 첨부하세요!!!', 'BID 파일만 첨부하세요!!!');
const buildBidBodyTemplate = (attachmentInstruction, submissionNotice = '') => `
<div style="font-family:'Malgun Gothic',Dotum,Arial,sans-serif;font-size:19px;color:#1f2933;line-height:1.7;">
  <p style="margin:0 0 12px;color:#0455c0;font-size:22px;font-weight:bold;">
    {{owner}} "{{announcementNumber}} {{announcementName}}"의 입찰내역을 보내드립니다.
  </p>
  <p style="margin:0 0 12px;">
    이메일에 첨부된 <span style="font-weight:bold;text-decoration:underline;">BID 파일</span> ${attachmentInstruction} 투찰해 주시기 바랍니다.
  </p>${submissionNotice}
  <p style="margin:0 0 18px;">좋은 결과 있으시기 바랍니다.</p>
  <hr style="border:none;border-top:1px solid #c9ced6;margin:16px 0;" />
  <p style="margin:4px 0;">공사명 : <strong>{{announcementName}}</strong></p>
  <p style="margin:4px 0;">공고번호 : <strong>{{announcementNumber}}</strong></p>
  <p style="margin:4px 0;">
    <strong><span style="color:#d22b2b;">{{vendorName}} 투찰금액 : {{tenderAmount}}</span></strong>
  </p>
  <p style="margin:4px 0;">투찰마감일 {{closingDate}}</p>
</div>`;
const DEFAULT_MOIS_BODY_TEMPLATE = buildBidBodyTemplate('1개만 입찰서에 첨부하셔서');
const DEFAULT_MND_BODY_TEMPLATE = buildBidBodyTemplate('입찰서에 첨부하셔서', `
  <p style="margin:0 0 12px;">
    ※입찰서 제출 시 자기평가기술서와 산출내역서(업체명.BID)는 각각 선택하여 첨부파일을 업로드하기 바랍니다.
    파일을 업로드 해야 입찰서 제출이 가능하오니 유의 바랍니다.(파일명은 회사명으로 작성 요망)
  </p>`);
const DEFAULT_EX_BODY_TEMPLATE = `
<div style="font-family:'Malgun Gothic',Dotum,Arial,sans-serif;font-size:19px;color:#1f2933;line-height:1.7;">
  <p style="margin:0 0 12px;color:#0455c0;font-size:22px;font-weight:bold;">
    {{owner}} "{{announcementNumber}} {{announcementName}}"의 입찰내역을 보내드립니다.
  </p>
  <p style="margin:0 0 12px;">
    이메일에 첨부된 <span style="font-weight:bold;text-decoration:underline;">HBID 파일</span> 1개만 입찰서에 첨부하셔서 투찰해 주시기 바랍니다.
  </p>
  <p style="margin:0 0 12px;">(1원 단위까지 틀리지 않게 입력 바랍니다.)</p>
  <p style="margin:0 0 18px;">좋은 결과 있으시기 바랍니다.</p>
  <hr style="border:none;border-top:1px solid #c9ced6;margin:16px 0;" />
  <p style="margin:4px 0;">공사명 : <strong>{{announcementName}}</strong></p>
  <p style="margin:4px 0;">공고번호 : <strong>{{announcementNumber}}</strong></p>
  <p style="margin:14px 0 4px;">
    <strong><span style="color:#d22b2b;">{{vendorName}} 투찰금액 : {{tenderAmount}}</span></strong>
  </p>
  <p style="margin:14px 0 12px;color:#b91c1c;font-weight:bold;">
    ※ 반드시 공고마다 폴더를 따로 만들어서 내려받기 하여<br />
    내역서가 뒤바뀌지 않게 주의하여 주시기 바랍니다!!
  </p>
  <p style="margin:4px 0;">투찰마감일 {{closingDate}}</p>
</div>`;
const DEFAULT_KRAIL_BODY_TEMPLATE = `
<div style="font-family:'Malgun Gothic',Dotum,Arial,sans-serif;font-size:19px;color:#1f2933;line-height:1.7;">
  <p style="margin:0 0 12px;color:#0455c0;font-size:22px;font-weight:bold;">
    {{owner}} "{{announcementNumber}} {{announcementName}}"의 입찰내역을 보내드립니다.
  </p>
  <p style="margin:0 0 12px;">
    이메일에 첨부된 <span style="font-weight:bold;text-decoration:underline;">RBID 파일</span> 1개만 입찰서에 첨부하셔서 투찰해 주시기 바랍니다.
  </p>
  <p style="margin:0 0 12px;">(1원 단위까지 틀리지 않게 입력 바랍니다.)</p>
  <p style="margin:0 0 18px;">좋은 결과 있으시기 바랍니다.</p>
  <hr style="border:none;border-top:1px solid #c9ced6;margin:16px 0;" />
  <p style="margin:4px 0;">공사명 : <strong>{{announcementName}}</strong></p>
  <p style="margin:4px 0;">공고번호 : <strong>{{announcementNumber}}</strong></p>
  <p style="margin:14px 0 4px;">
    <strong><span style="color:#d22b2b;">{{vendorName}} 투찰금액 : {{tenderAmount}}</span></strong>
  </p>
  <p style="margin:4px 0;">투찰마감일 {{closingDate}}</p>
</div>`;

export const MAIL_OWNER_OPTIONS = [
  { id: 'LH', label: '한국토지주택공사' },
  { id: 'EX', label: '한국도로공사' },
  { id: 'KRAIL', label: '국가철도공단' },
  { id: 'MOIS', label: '행안부' },
  { id: 'PPS', label: '조달청' },
  { id: 'MND', label: '국방부' },
];
const MAIL_DEFAULT_TEMPLATE_BY_OWNER = {
  LH: DEFAULT_LH_BODY_TEMPLATE,
  EX: DEFAULT_EX_BODY_TEMPLATE,
  KRAIL: DEFAULT_KRAIL_BODY_TEMPLATE,
  MOIS: DEFAULT_MOIS_BODY_TEMPLATE,
  PPS: DEFAULT_PPS_BODY_TEMPLATE,
  MND: DEFAULT_MND_BODY_TEMPLATE,
};
const resolveOwnerLabel = (ownerId) => MAIL_OWNER_OPTIONS.find((option) => option.id === ownerId)?.label || '';
export const resolveMailOwnerToken = (ownerId, fallbackOwner = '') => {
  if (ownerId === 'MOIS') return '나라장터';
  return resolveOwnerLabel(ownerId) || fallbackOwner || '';
};
export const resolveDefaultBodyTemplateByOwner = (ownerId) => MAIL_DEFAULT_TEMPLATE_BY_OWNER[ownerId] || DEFAULT_LH_BODY_TEMPLATE;
