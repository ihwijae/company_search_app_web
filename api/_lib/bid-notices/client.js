const BASE_URL = 'https://apis.data.go.kr/1230000/ad/BidPublicInfoService02/';
const { assertEnabled } = require('./config');
const OPERATIONS = {
  search: 'getBidPblancListInfoCnstwkPPSSrch02',
  regions: 'getBidPblancListInfoPrtcptPsblRgn02',
  amounts: 'getBidPblancListInfoCnstwkBsisAmount02',
  jointDuty: 'getBidPblancJntcontrctDutyRgnListInfo02',
};

function getServiceKey() {
  const key = String(process.env.DATA_GO_KR_SERVICE_KEY || '').trim();
  try { return decodeURIComponent(key); } catch { return key; }
}

function parseResponse(text) {
  let payload;
  try { payload = JSON.parse(text); } catch {
    const code = text.match(/<(?:returnReasonCode|resultCode)>([^<]+)</)?.[1];
    throw new Error(`나라장터 응답이 JSON이 아닙니다${code ? ` (코드 ${code.replace(/[^\w-]/g, '')})` : ''}. 인증키와 서비스 승인을 확인하세요.`);
  }
  const { header, body } = payload.response || {};
  if (String(header?.resultCode) !== '00') {
    // External error messages can contain request data. Never expose them or the URL.
    throw new Error(`나라장터 API 오류 (코드 ${String(header?.resultCode || 'unknown').replace(/[^\w-]/g, '')})`);
  }
  const source = body?.items?.item ?? body?.items ?? [];
  const items = Array.isArray(source) ? source : source && typeof source === 'object' ? [source] : [];
  const totalCount = Number(body?.totalCount);
  if (!Number.isFinite(totalCount) || totalCount < 0) throw new Error('나라장터 응답의 전체 건수가 올바르지 않습니다.');
  return { items, totalCount };
}

async function requestPage(operation, params, { reserveCall = async () => {}, fetchImpl = fetch } = {}) {
  assertEnabled();
  const key = getServiceKey();
  if (!key) throw new Error('서버에 나라장터 API 인증키를 설정해 주세요.');
  const endpoint = OPERATIONS[operation];
  if (!endpoint) throw new Error('지원하지 않는 나라장터 조회입니다.');
  const url = new URL(endpoint, BASE_URL);
  Object.entries({ ...params, type: 'json', serviceKey: key }).forEach(([name, value]) => url.searchParams.set(name, value));
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assertEnabled();
    await reserveCall(operation);
    let response;
    try {
      response = await fetchImpl(url, { signal: AbortSignal.timeout(30000) });
    } catch {
      if (attempt < 2) { await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1))); continue; }
      throw new Error('나라장터 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 2) {
      await response.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
      continue;
    }
    if (!response.ok) throw new Error(`나라장터 HTTP 오류 (${response.status})`);
    return parseResponse(await response.text());
  }
}

async function* pages(operation, params, options) {
  let count = 0;
  for (let pageNo = 1; pageNo <= 10000; pageNo += 1) {
    const result = await requestPage(operation, { numOfRows: 999, ...params, pageNo }, options);
    if (!result.items.length && count < result.totalCount) throw new Error('나라장터 페이지가 누락되어 수집을 중단했습니다.');
    yield result.items;
    count += result.items.length;
    if (count >= result.totalCount) return;
  }
  throw new Error('나라장터 페이지 수가 허용 범위를 초과했습니다.');
}

module.exports = { getServiceKey, parseResponse, requestPage, pages };
