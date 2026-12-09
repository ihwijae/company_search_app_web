// Offline regression checks by default; --live performs a real initial collection
// into an isolated temporary data root. Never prints the service key.
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert/strict');

process.env.COMPANY_SEARCH_APP_DATA_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'bid-notices-check-'));
const model = require('../api/_lib/bid-notices/model');
const store = require('../api/_lib/bid-notices/store');
const client = require('../api/_lib/bid-notices/client');

async function verifyOffline() {
  process.env.BID_NOTICES_ENABLED = 'true';
  const windows = model.dateWindows('2026-11-04', '2026-12-03');
  assert.equal(windows.length, 5);
  assert.equal(windows[0].begin, '202611040000');
  assert.equal(windows.at(-1).end, '202612032359');
  for (const window of windows) {
    const parse = (s) => Date.parse(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T00:00:00Z`);
    assert.ok(parse(window.end) - parse(window.begin) <= 6 * 86400000);
  }
  assert.equal(model.toNumber(''), null);
  assert.equal(model.toNumber('0'), 0);
  assert.equal(model.toNumber('123,000'), 123000);
  assert.deepEqual(model.regionTags(['경기도 광주시', '서울특별시']), ['경기', '서울']);
  const raw = { bidNtceNo: 'R26TEST000001', bidNtceOrd: '000', bidNtceNm: '학교 증축공사', bidNtceDt: '2026-12-01 09:00:00', bidClseDt: '2099-12-31 10:00:00', presmptPrce: '100000', ntceInsttNm: '테스트 기관' };
  const first = model.normalizeNotice(raw, ['electrical', 'fire']);
  first.regions = ['경기도']; first.regionTags = ['경기']; first.baseAmount = 0;
  const newer = model.normalizeNotice({ ...raw, bidNtceOrd: '001', bidNtceNm: '학교 증축공사 변경' }, ['communication']);
  const canceled = model.normalizeNotice({ ...raw, bidNtceNo: 'R26TEST000002', ntceKindNm: '취소공고' }, ['electrical']);
  const literal = model.normalizeNotice({ ...raw, bidNtceNo: 'R26TEST000003', bidNtceNm: '100% 조명_개선' }, ['electrical']);
  await store.saveRows([first, newer, canceled, literal]);
  assert.equal((await store.listNotices()).totalCount, 3); // latest order only
  assert.equal((await store.listNotices({ industry: 'fire' })).totalCount, 0); // don't resurrect older orders
  assert.equal((await store.listNotices({ industry: 'communication' })).totalCount, 1);
  assert.equal((await store.listNotices({ keyword: '%' })).totalCount, 1); // literal wildcard
  assert.equal((await store.listNotices({ keyword: "' OR 1=1 --" })).totalCount, 0);
  assert.equal((await store.listNotices({ openOnly: true })).totalCount, 2);
  assert.equal((await store.listNotices({ minAmount: 100001 })).totalCount, 0);
  assert.equal((await store.getNotice(first.id)).baseAmount, 0);
  await store.setMeta('test', { saved: true });
  assert.deepEqual(await store.getMeta('test'), { saved: true });
  assert.equal(client.parseResponse(JSON.stringify({ response: { header: { resultCode: '00' }, body: { items: [], totalCount: 0 } } })).items.length, 0);
  assert.throws(() => client.parseResponse('<xml>failure</xml>'));
  assert.throws(() => client.parseResponse(JSON.stringify({ response: { header: { resultCode: '30' } } })));
  process.env.DATA_GO_KR_SERVICE_KEY = 'offline-test-key';
  const requests = [];
  const fetched = [];
  for await (const batch of client.pages('search', { inqryDiv: 1 }, {
    fetchImpl: async (url) => {
      requests.push(url.searchParams.get('pageNo'));
      return new Response(JSON.stringify({ response: { header: { resultCode: '00' }, body: { items: [{ id: requests.length }], totalCount: 2 } } }));
    },
  })) fetched.push(...batch);
  assert.deepEqual(requests, ['1', '2']); // handles upstream page-size clamping
  assert.equal(fetched.length, 2);
  await store.saveRows([newer], { reconcileSince: '2026-12-01' });
  assert.equal((await store.listNotices()).totalCount, 1);
  assert.equal((await store.getAllRows({ inScopeOnly: true })).length, 1);
  const changed = model.normalizeNotice({ ...raw, chgDt: '2026-12-02 12:00:00' }, ['electrical'], first);
  assert.deepEqual(changed.regions, []);
  assert.equal(changed.baseAmount, null);
  const handler = require('../api/bid-notices');
  const invoke = async (url, method = 'GET') => {
    let payload;
    const response = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
    await handler({ url, method }, response);
    return { status: response.statusCode, ...payload };
  };
  assert.equal((await invoke('/api/bid-notices?industry=not-an-industry')).status, 400);
  assert.equal((await invoke('/api/bid-notices?from=2026-02-31')).status, 400);
  assert.equal((await invoke('/api/bid-notices?minAmount=100&maxAmount=1')).status, 400);
  assert.equal((await invoke('/api/bid-notices', 'DELETE')).status, 405);
  assert.equal((await invoke('/api/bid-notices?id=missing')).status, 404);
  assert.equal((await invoke('/api/bid-notices?industry=communication')).data.totalCount, 1);
  assert.equal((await invoke('/api/bid-notices?action=status')).data.configured, true);
  const service = require('../api/_lib/bid-notices/service');
  const now = Date.parse('2026-12-03T08:00:00Z');
  assert.equal(service.automaticCollectionDelay({}, now), 0);
  assert.equal(service.automaticCollectionDelay({ lastSuccessAt: '2026-12-03T07:50:00Z' }, now), 20 * 60000);
  assert.equal(service.automaticCollectionDelay({ lastSuccessAt: '2026-12-03T07:30:00Z' }, now), 0);
  assert.equal(service.automaticCollectionDelay({ lastSuccessAt: '2026-12-02T07:30:00Z' }, now), 0);
  assert.equal(service.automaticCollectionDelay({ startedAt: '2026-12-03T07:55:00Z' }, now), 25 * 60000);
  assert.equal(service.automaticCollectionDelay({ failedAt: '2026-12-03T07:59:00Z' }, now), 29 * 60000);
  const actualFetch = global.fetch;
  const nationalRaw = { ...raw, bidNtceNo: 'MOCK000001', bidNtceNm: '제목에는 업종이 없는 공사', bidNtceDt: `${model.kstDate()} 09:00:00`, rgnDutyJntcontrctYn: 'Y', rgnDutyJntcontrctRt: '49' };
  const regionalRaw = { ...nationalRaw, bidNtceNo: 'MOCK000002', rgnDutyJntcontrctYn: 'N', rgnDutyJntcontrctRt: '' };
  global.fetch = async (url) => {
    let items = [];
    const params = url.searchParams;
    if (url.pathname.includes('PPSSrch')) {
      if (params.get('indstrytyNm') === '전기공사업') items = [nationalRaw];
      if (params.get('indstrytyNm') === '정보통신공사업' && params.get('prtcptLmtRgnCd') !== '00') items = [regionalRaw];
      if (params.get('indstrytyNm') === '소방' && params.get('prtcptLmtRgnCd') !== '00') items = [nationalRaw];
    } else if (url.pathname.includes('PrtcptPsblRgn')) {
      items = [{ ...regionalRaw, bsnsDivNm: '공사', prtcptPsblRgnNm: '경기도 광주시' }];
    } else if (url.pathname.includes('BsisAmount')) {
      items = [{ ...regionalRaw, bssamt: '0' }];
    } else if (url.pathname.includes('JntcontrctDutyRgn')) {
      items = [{ ...nationalRaw, JntcontrctDutyRgnNm: '부산광역시', rgnDutyJntcontrctRt: '49' }];
    }
    return new Response(JSON.stringify({ response: { header: { resultCode: '00' }, body: { items, totalCount: items.length } } }));
  };
  try {
    await service.collect();
    assert.equal((await service.status()).error, null);
    assert.equal((await store.listNotices()).totalCount, 2);
    assert.equal((await store.listNotices({ region: '전국' })).totalCount, 1);
    assert.equal((await store.listNotices({ region: '경기' })).totalCount, 1);
    assert.equal((await store.listNotices({ region: '부산' })).totalCount, 1);
    assert.equal((await store.listNotices({ region: '광주' })).totalCount, 0); // Gyeonggi Gwangju is not Gwangju city
    assert.deepEqual((await store.getNotice('MOCK000001:000')).industries, ['electrical', 'fire']);
    assert.equal((await store.getNotice('MOCK000002:000')).baseAmount, 0);
    const dutyNotice = await store.getNotice('MOCK000001:000');
    assert.deepEqual(dutyNotice.regions, ['전국']);
    assert.deepEqual(dutyNotice.jointDutyRegions, ['부산광역시']);
    assert.equal(dutyNotice.jointDutyRate, 49);
    const preserved = model.normalizeNotice(nationalRaw, ['electrical'], dutyNotice);
    assert.equal(preserved.jointDutyRate, 49);
    assert.deepEqual(preserved.jointDutyRegions, ['부산광역시']);
    const revised = model.normalizeNotice({ ...nationalRaw, chgDt: 'changed' }, ['electrical'], dutyNotice);
    assert.deepEqual(revised.jointDutyRegions, []); // never retain obsolete duty regions after a change
    assert.equal(revised.jointDutyCheckedAt, null);
    const { applyJointDuty, BACKFILL_KEY } = require('../api/_lib/bid-notices/jointDutyService');
    const format = await import('../src/view/features/bid-notices/services/noticeFormat.js');
    assert.equal(format.regionLabel(dutyNotice), '전국 / 부산 의무 49%');
    const multiple = applyJointDuty(dutyNotice, [
      { JntcontrctDutyRgnNm: '부산광역시', rgnDutyJntcontrctRt: '49' },
      { JntcontrctDutyRgnNm: '울산광역시', rgnDutyJntcontrctRt: '49' },
    ]);
    assert.equal(format.regionLabel(multiple), '전국 / 부산·울산 의무 합계 49%');
    const missingRate = applyJointDuty(dutyNotice, [{ JntcontrctDutyRgnNm: '부산광역시', rgnDutyJntcontrctRt: '' }]);
    assert.equal(missingRate.jointDutyRate, null);
    assert.ok(format.regionLabel(missingRate).includes('비율 확인 중'));
    const conflictingRate = applyJointDuty(dutyNotice, [
      { JntcontrctDutyRgnNm: '부산광역시', rgnDutyJntcontrctRt: '49' },
      { JntcontrctDutyRgnNm: '울산광역시', rgnDutyJntcontrctRt: '30' },
    ]);
    assert.equal(conflictingRate.jointDutyRate, null);
    assert.ok(await store.getMeta(BACKFILL_KEY));
    const successAt = (await service.status()).lastSuccessAt;
    global.fetch = async () => new Response('<invalid response>');
    await service.collect();
    assert.ok((await service.status()).error);
    assert.equal((await service.status()).lastSuccessAt, successAt);
    assert.equal((await store.listNotices()).totalCount, 2); // failed sync preserves durable rows
    await assert.rejects(service.refreshJointDutyRegions());
    assert.deepEqual((await store.getNotice('MOCK000001:000')).jointDutyRegions, ['부산광역시']);
  } finally { global.fetch = actualFetch; }
  console.log('PASS: restart cooldown, date windows, industry classification, latest order, filters, missing/zero values, safe SQL, pagination, persistence, reconciliation and upstream errors');
}

async function verifyLiveJointDuty() {
  process.loadEnvFile(path.join(__dirname, '../.env.bid-notices.local'));
  // Snapshot the existing cache into the isolated test root before opening the store.
  // No writes to the running server's database are performed here.
  const source = path.join(os.homedir(), 'app-data/company-search/bid-notices/notices.sqlite');
  const target = path.join(process.env.COMPANY_SEARCH_APP_DATA_ROOT, 'bid-notices/notices.sqlite');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  const service = require('../api/_lib/bid-notices/service');
  const count = await service.refreshJointDutyRegions();
  const notice = await store.getNotice('R26BK01876591:000');
  assert.ok(notice, 'Expected Songdo elementary school notice in snapshot');
  assert.deepEqual(notice.regions, ['전국']);
  assert.deepEqual(notice.jointDutyRegions, ['부산광역시']);
  assert.equal(notice.jointDutyRate, 49);
  const filtered = await store.listNotices({ keyword: '송도초등학교 공간재구조화 교사개축 전기공사', region: '부산' });
  assert.ok(filtered.items.some((row) => row.id === notice.id));
  const format = await import('../src/view/features/bid-notices/services/noticeFormat.js');
  assert.equal(format.regionLabel(notice), '전국 / 부산 의무 49%');
  console.log('PASS live joint duty:', JSON.stringify({ updatedNotices: count, id: notice.id, label: format.regionLabel(notice), busanFilterMatches: filtered.totalCount }));
}

async function verifyLive() {
  process.loadEnvFile(path.join(__dirname, '../.env.bid-notices.local'));
  const service = require('../api/_lib/bid-notices/service');
  const progress = setInterval(async () => {
    const state = await service.status();
    console.log('Progress:', state.progress, 'calls:', state.usage?.counts);
  }, 15000);
  try {
    await service.collect();
    const state = await service.status();
    if (state.error) throw new Error(state.error);
    const rows = await store.getAllRows();
    const summary = {
      total: rows.length,
      industries: Object.fromEntries(model.INDUSTRIES.map(({ id }) => [id, rows.filter((row) => row.industries.includes(id)).length])),
      withRegions: rows.filter((row) => row.regions.length).length,
      nationwide: rows.filter((row) => row.regionTags.includes('전국')).length,
      withBaseAmount: rows.filter((row) => row.baseAmount !== null).length,
      regionExamples: [...new Set(rows.flatMap((row) => row.regions))].slice(0, 25),
      usage: state.usage,
    };
    assert.ok(summary.total > 0, 'Expected construction notices from live API');
    console.log('LIVE RESULT:', JSON.stringify(summary));
    console.log('Temporary database:', process.env.COMPANY_SEARCH_APP_DATA_ROOT);
  } finally { clearInterval(progress); }
}

async function verifyRegions() {
  process.loadEnvFile(path.join(__dirname, '../.env.bid-notices.local'));
  const today = model.kstDate().replace(/-/g, '');
  const yesterday = model.kstDate(new Date(Date.now() - 86400000)).replace(/-/g, '');
  for (const industry of model.INDUSTRIES) {
    const found = await client.requestPage('search', { inqryDiv: 1, inqryBgnDt: `${yesterday}0000`, inqryEndDt: `${today}2359`, indstrytyNm: industry.query, prtcptLmtRgnCd: '00', numOfRows: 1, pageNo: 1 });
    console.log(industry.label, 'nationwide count:', found.totalCount);
    if (found.items[0]) {
      const row = found.items[0];
      const regions = await client.requestPage('regions', { inqryDiv: 2, bidNtceNo: row.bidNtceNo, bidNtceOrd: row.bidNtceOrd, numOfRows: 999, pageNo: 1 });
      console.log('Nationwide sample region response:', { number: row.bidNtceNo, regions: regions.items.map((item) => item.prtcptPsblRgnNm), totalCount: regions.totalCount });
    }
  }
}

(process.argv.includes('--live-joint-duty') ? verifyLiveJointDuty() : process.argv.includes('--live') ? verifyLive() : process.argv.includes('--probe-regions') ? verifyRegions() : verifyOffline()).catch((error) => {
  console.error('FAIL:', error.message);
  process.exitCode = 1;
});
