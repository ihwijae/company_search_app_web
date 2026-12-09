const INDUSTRIES = [
  { id: 'electrical', label: '전기', query: '전기공사업' },
  { id: 'communication', label: '통신', query: '정보통신공사업' },
  { id: 'fire', label: '소방', query: '소방' },
];
const REGION_ALIASES = {
  전국: ['전국'], 서울: ['서울'], 부산: ['부산'], 대구: ['대구'], 인천: ['인천'],
  광주: ['광주광역시'], 대전: ['대전'], 울산: ['울산'], 세종: ['세종'], 경기: ['경기도'],
  강원: ['강원'], 충북: ['충청북도', '충북'], 충남: ['충청남도', '충남'],
  전북: ['전라북도', '전북'], 전남: ['전라남도', '전남'], 경북: ['경상북도', '경북'],
  경남: ['경상남도', '경남'], 제주: ['제주'], 전남광주: ['전남광주통합'],
};
const noticeKey = (row) => `${row.bidNtceNo}:${String(row.bidNtceOrd ?? '000').padStart(3, '0')}`;
const kstDate = (date = new Date()) => new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 10);
const kstTime = (date = new Date()) => new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
const toNumber = (value) => {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const n = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

function regionTags(names) {
  return [...new Set(names.flatMap((name) => Object.entries(REGION_ALIASES)
    .filter(([, aliases]) => aliases.some((alias) => name.includes(alias)))
    .map(([region]) => region)))];
}

function dateWindows(begin, end) {
  const windows = [];
  let cursor = new Date(`${begin}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  if (!Number.isFinite(cursor.getTime()) || !Number.isFinite(last.getTime()) || cursor > last) throw new Error('수집 기간이 올바르지 않습니다.');
  while (cursor <= last) {
    const stop = new Date(Math.min(cursor.getTime() + 6 * 86400000, last.getTime()));
    windows.push({ begin: cursor.toISOString().slice(0, 10).replace(/-/g, '') + '0000', end: stop.toISOString().slice(0, 10).replace(/-/g, '') + '2359' });
    cursor = new Date(stop.getTime() + 86400000);
  }
  return windows;
}

function normalizeNotice(raw, industries, previous = null) {
  // Classification comes exclusively from the API industry filter, never the title.
  const changed = previous && JSON.stringify(previous.raw) !== JSON.stringify(raw);
  return {
    id: noticeKey(raw), number: raw.bidNtceNo, order: String(raw.bidNtceOrd ?? '000').padStart(3, '0'),
    title: raw.bidNtceNm || '', industries: [...new Set(industries)],
    agency: raw.ntceInsttNm || '', demandAgency: raw.dminsttNm || '',
    publishedAt: raw.bidNtceDt || raw.rgstDt || '', changedAt: raw.chgDt || '',
    registrationDeadline: raw.bidQlfctRgstDt || '', agreementDeadline: raw.cmmnSpldmdAgrmntClseDt || '',
    bidDeadline: raw.bidClseDt || '', openingAt: raw.opengDt || '',
    estimatedPrice: toNumber(raw.presmptPrce), mainIndustry: raw.mainCnsttyNm || '',
    status: raw.ntceKindNm || '', contractMethod: raw.cntrctCnclsMthdNm || '',
    jointMethod: raw.cmmnSpldmdMethdNm || '', evaluationMethod: raw.sucsfbidMthdNm || '',
    regionalJointDuty: raw.rgnDutyJntcontrctYn === 'Y' || (!changed && Boolean(previous?.jointDutyRegions?.length)),
    jointDutyRegions: changed ? [] : previous?.jointDutyRegions || [],
    jointDutyRegionTags: changed ? [] : previous?.jointDutyRegionTags || [],
    jointDutyRate: !changed && previous?.jointDutyCheckedAt ? previous.jointDutyRate : toNumber(raw.rgnDutyJntcontrctRt),
    jointDutyCheckedAt: changed ? null : previous?.jointDutyCheckedAt || null,
    jointDutyRaw: changed ? [] : previous?.jointDutyRaw || [],
    url: raw.bidNtceDtlUrl || raw.bidNtceUrl || '', siteRegion: raw.cnstrtsiteRgnNm || '',
    regions: changed ? [] : previous?.regions || [], regionTags: changed ? [] : previous?.regionTags || [],
    regionSource: changed ? null : previous?.regionSource || null,
    regionsCheckedAt: changed ? null : previous?.regionsCheckedAt || null,
    baseAmount: changed ? null : previous?.baseAmount ?? null, baseAmountPublishedAt: changed ? '' : previous?.baseAmountPublishedAt || '',
    amountsCheckedAt: changed ? null : previous?.amountsCheckedAt || null,
    amountRaw: changed ? [] : previous?.amountRaw || [], collectedAt: new Date().toISOString(), raw,
  };
}

module.exports = { INDUSTRIES, REGION_ALIASES, noticeKey, kstDate, kstTime, toNumber, regionTags, dateWindows, normalizeNotice };
