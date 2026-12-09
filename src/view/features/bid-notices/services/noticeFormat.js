export const INDUSTRY_LABELS = { electrical: '전기', communication: '통신', fire: '소방' };
export const money = (value) => value === null || value === undefined ? '미공개' : Number(value).toLocaleString('ko-KR');
export const shortDate = (value) => value ? `${value.slice(5, 10).replace('-', '/')} ${value.slice(11, 16)}`.trim() : '—';
const PROVINCE_LABELS = {
  경기도: '경기', 강원도: '강원', 강원특별자치도: '강원',
  충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전북특별자치도: '전북',
  전라남도: '전남', 경상북도: '경북', 경상남도: '경남', 제주도: '제주', 제주특별자치도: '제주',
};
const shortRegion = (name) => {
  const parts = String(name).trim().split(/\s+/);
  // Keep a province when it is the whole condition; omit it before a city/county.
  if (parts.length > 1 && Object.hasOwn(PROVINCE_LABELS, parts[0])) parts.shift();
  return parts.map((part) => Object.hasOwn(PROVINCE_LABELS, part) ? PROVINCE_LABELS[part] : part
    .replace(/특별자치시$|특별시$|광역시$/, '')
    .replace(/시$|군$/, '')).join(' ');
};
export const jointDutyLabel = (notice) => {
  const names = notice.jointDutyRegions || [];
  if (!notice.regionalJointDuty && !names.length) return '';
  const rate = notice.jointDutyRate;
  const knownRate = rate !== null && rate !== undefined;
  if (!names.length) return `의무지역 확인 중${knownRate ? ` (${rate}%)` : ''}`;
  return `${names.map(shortRegion).join('·')} 의무 ${knownRate ? `${names.length > 1 ? '합계 ' : ''}${rate}%` : '(비율 확인 중)'}`;
};
export const regionLabel = (notice) => {
  const participation = participationRegionLabel(notice);
  const duty = jointDutyLabel(notice);
  return duty ? `${participation} / ${duty}` : participation;
};
const participationRegionLabel = (notice) => {
  if (!notice.regions.length) return '확인 중';
  const names = notice.regions.map(shortRegion);
  return `${names.slice(0, 3).join(' / ')}${names.length > 3 ? ` 외 ${names.length - 3}곳` : ''}`;
};
