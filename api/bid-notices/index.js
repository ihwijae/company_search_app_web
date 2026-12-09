const { sendJson, allowMethods } = require('../_lib/http');
const store = require('../_lib/bid-notices/store');
const service = require('../_lib/bid-notices/service');
const { INDUSTRIES, REGION_ALIASES } = require('../_lib/bid-notices/model');
const { assertEnabled } = require('../_lib/bid-notices/config');

function parseFilters(params) {
  const filters = Object.fromEntries(['keyword', 'industry', 'region', 'from', 'to'].map((name) => [name, (params.get(name) || '').trim()]));
  if (filters.keyword.length > 200) throw new Error('검색어는 200자 이내로 입력해 주세요.');
  if (filters.industry && !INDUSTRIES.some((item) => item.id === filters.industry)) throw new Error('업종 조건이 올바르지 않습니다.');
  if (filters.region && !Object.hasOwn(REGION_ALIASES, filters.region)) throw new Error('지역 조건이 올바르지 않습니다.');
  for (const name of ['from', 'to']) {
    if (filters[name] && (!/^\d{4}-\d{2}-\d{2}$/.test(filters[name]) || new Date(`${filters[name]}T00:00:00Z`).toISOString().slice(0, 10) !== filters[name])) throw new Error('조회 날짜가 올바르지 않습니다.');
  }
  if (filters.from && filters.to && filters.from > filters.to) throw new Error('시작일이 종료일보다 늦습니다.');
  for (const name of ['minAmount', 'maxAmount', 'page', 'pageSize']) {
    if (!params.has(name) || params.get(name) === '') continue;
    const value = Number(params.get(name));
    if (!Number.isSafeInteger(value) || value < (name.startsWith('page') ? 1 : 0)) throw new Error('금액 또는 페이지 값이 올바르지 않습니다.');
    filters[name] = value;
  }
  if (filters.minAmount !== undefined && filters.maxAmount !== undefined && filters.minAmount > filters.maxAmount) throw new Error('최소 금액이 최대 금액보다 큽니다.');
  filters.openOnly = params.get('openOnly') === 'true';
  return filters;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'POST' && url.searchParams.get('action') === 'sync') {
      return sendJson(res, 202, { success: true, data: await service.triggerCollection() });
    }
    if (req.method !== 'GET') {
      allowMethods(res, ['GET', 'POST']);
      return sendJson(res, 405, { success: false, message: 'Method not allowed' });
    }
    if (url.searchParams.get('action') === 'status') return sendJson(res, 200, { success: true, data: await service.status() });
    assertEnabled();
    if (url.searchParams.has('id')) {
      const data = await store.getNotice(url.searchParams.get('id'));
      return sendJson(res, data ? 200 : 404, { success: Boolean(data), data, ...(!data ? { message: '공고를 찾을 수 없습니다.' } : {}) });
    }
    let filters;
    try { filters = parseFilters(url.searchParams); } catch (error) { return sendJson(res, 400, { success: false, message: error.message }); }
    return sendJson(res, 200, { success: true, data: await store.listNotices(filters) });
  } catch (error) {
    // Do not serialize stack traces, SQL contents, or network request configuration.
    return sendJson(res, error.status || 500, { success: false, message: error.status ? error.message : '입찰공고 처리에 실패했습니다. 서버 상태를 확인해 주세요.' });
  }
};
