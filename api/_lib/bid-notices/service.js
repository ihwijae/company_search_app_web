const store = require('./store');
const client = require('./client');
const { INDUSTRIES, noticeKey, kstDate, dateWindows, normalizeNotice, regionTags, toNumber } = require('./model');
const { reserveCall } = require('./quota');
const { BACKFILL_KEY, syncJointDutyRegions } = require('./jointDutyService');
const { isEnabled, assertEnabled } = require('./config');

const INTERVAL_MS = 30 * 60 * 1000;
const FULL_INTERVAL_MS = 24 * 60 * 60 * 1000;
let running = false;
let progress = '';
let timer;

async function status() {
  if (!isEnabled()) return { paused: true, running: false, configured: Boolean(client.getServiceKey()), progress: '입찰공고 기능 일시 중지' };
  const saved = await store.getMeta('sync', {});
  return { ...saved, running, progress, configured: Boolean(client.getServiceKey()), intervalMinutes: 30, usage: await store.getMeta('usage', null) };
}

function daysAgo(days) {
  return kstDate(new Date(Date.now() - days * 86400000));
}

async function collect() {
  if (!isEnabled()) return;
  if (running) return;
  running = true;
  let state = {};
  try {
    state = await store.getMeta('sync', {});
    if (!client.getServiceKey()) throw new Error('서버에 나라장터 API 인증키를 설정해 주세요.');
    const full = !state.lastFullSyncAt || Date.now() - Date.parse(state.lastFullSyncAt) >= FULL_INTERVAL_MS;
    const begin = daysAgo(full ? 29 : 1);
    const end = kstDate();
    state = { ...state, startedAt: new Date().toISOString(), error: null, range: { begin, end } };
    await store.setMeta('sync', state);
    const previous = new Map((await store.getAllRows()).map((row) => [row.id, row]));
    const found = new Map();
    // Search separately by API industry name: OR across categories, including secondary industries.
    for (const industry of INDUSTRIES) {
      for (const window of dateWindows(begin, end)) {
        progress = `${industry.label} 공고 수집 · ${window.begin.slice(0, 8)}`;
        for await (const rows of client.pages('search', {
          inqryDiv: 1, inqryBgnDt: window.begin, inqryEndDt: window.end, indstrytyNm: industry.query,
        }, { reserveCall })) {
          for (const raw of rows) {
            if (!raw.bidNtceNo) throw new Error('공고번호가 없는 응답으로 수집을 중단했습니다.');
            const id = noticeKey(raw);
            const current = found.get(id);
            found.set(id, normalizeNotice(raw, [...(current?.industries || []), industry.id], previous.get(id)));
          }
        }
      }
    }
    // Empty regional metadata is common for unrestricted notices. Prove national
    // eligibility via the documented PPS region-code filter, rather than guessing.
    for (const industry of INDUSTRIES) {
      for (const window of dateWindows(begin, end)) {
        progress = `${industry.label} 전국 공고 확인 · ${window.begin.slice(0, 8)}`;
        for await (const rows of client.pages('search', {
          inqryDiv: 1, inqryBgnDt: window.begin, inqryEndDt: window.end,
          indstrytyNm: industry.query, prtcptLmtRgnCd: '00',
        }, { reserveCall })) {
          for (const raw of rows) {
            if (!raw.bidNtceNo) throw new Error('공고번호가 없는 응답으로 수집을 중단했습니다.');
            const id = noticeKey(raw);
            const row = found.get(id) || normalizeNotice(raw, [industry.id], previous.get(id));
            row.industries = [...new Set([...row.industries, industry.id])];
            row.regions = ['전국']; row.regionTags = ['전국'];
            row.regionSource = 'pps-region-code-00'; row.regionsCheckedAt = new Date().toISOString();
            found.set(id, row);
          }
        }
      }
    }
    await store.saveRows([...found.values()], { reconcileSince: full ? `${begin} 00:00:00` : undefined });
    state.collectedCount = found.size;
    await store.setMeta('sync', state);

    // Batched date lookups avoid one API call per notice. Revisit all 30 days on full sync
    // because base amounts and regional data can be published after the original notice.
    const allRows = await store.getAllRows({ inScopeOnly: true });
    const relevant = allRows.filter((row) => row.publishedAt.slice(0, 10) >= daysAgo(29));
    const targets = new Map(relevant.map((row) => [row.id, row]));
    for (const operation of ['regions', 'amounts']) {
      const groups = new Map();
      for (const window of dateWindows(begin, end)) {
        progress = `${operation === 'regions' ? '참가가능지역' : '기초금액'} 수집 · ${window.begin.slice(0, 8)}`;
        for await (const rows of client.pages(operation, { inqryDiv: 1, inqryBgnDt: window.begin, inqryEndDt: window.end }, { reserveCall })) {
          for (const raw of rows) {
            if (raw.bsnsDivNm && raw.bsnsDivNm !== '공사') continue;
            const id = noticeKey(raw);
            if (!targets.has(id)) continue;
            if (!groups.has(id)) groups.set(id, []);
            groups.get(id).push(raw);
          }
        }
      }
      const checkedAt = new Date().toISOString();
      const updated = [];
      for (const [id, row] of targets) {
        const rows = groups.get(id) || [];
        // A range query's absence is not proof of no restrictions or no amount.
        // Keep it unknown until an exact-number lookup or a positive batch match.
        if (!rows.length) continue;
        if (operation === 'regions') {
          if (row.regionSource === 'pps-region-code-00') continue;
          row.regions = [...new Set(rows.map((r) => r.prtcptPsblRgnNm).filter(Boolean))];
          row.regionTags = regionTags(row.regions);
          row.regionSource = 'region-metadata';
          row.regionsCheckedAt = checkedAt;
        } else {
          row.amountRaw = rows;
          const latest = [...rows].sort((a, b) => String(b.inptDt || '').localeCompare(String(a.inptDt || '')))[0];
          row.baseAmount = toNumber(latest.bssamt);
          row.baseAmountPublishedAt = latest.bssamtOpenDt || '';
          row.amountsCheckedAt = checkedAt;
        }
        updated.push(row);
      }
      if (updated.length) await store.saveRows(updated);
    }
    const needsJointDutyBackfill = !await store.getMeta(BACKFILL_KEY);
    const jointDutyUpdatedCount = await syncJointDutyRegions({
      begin: needsJointDutyBackfill ? daysAgo(29) : begin, end,
      onProgress: (message) => { progress = message; },
    });
    const jointDutyUpdatedAt = new Date().toISOString();
    if (needsJointDutyBackfill) await store.setMeta(BACKFILL_KEY, { completedAt: jointDutyUpdatedAt });
    state = { ...state, jointDutyUpdatedAt, jointDutyUpdatedCount };
    const completedAt = new Date().toISOString();
    state = { ...state, lastSuccessAt: completedAt, error: null, ...(full ? { lastFullSyncAt: completedAt } : {}) };
    await store.setMeta('sync', state);
  } catch (error) {
    // Client errors deliberately omit credentials and upstream URLs.
    await store.setMeta('sync', { ...state, error: error.message, failedAt: new Date().toISOString() });
  } finally {
    running = false;
    progress = '';
  }
}

async function refreshJointDutyRegions() {
  assertEnabled();
  if (running) return;
  running = true;
  try {
    const count = await syncJointDutyRegions({
      begin: daysAgo(29), end: kstDate(), onProgress: (message) => { progress = message; },
    });
    const completedAt = new Date().toISOString();
    await store.setMeta(BACKFILL_KEY, { completedAt });
    const state = await store.getMeta('sync', {});
    await store.setMeta('sync', { ...state, error: null, jointDutyUpdatedAt: completedAt, jointDutyUpdatedCount: count });
    return count;
  } catch (error) {
    const state = await store.getMeta('sync', {});
    await store.setMeta('sync', { ...state, error: error.message, failedAt: new Date().toISOString() });
    throw error;
  } finally {
    running = false;
    progress = '';
  }
}

async function triggerCollection() {
  assertEnabled();
  const current = await status();
  if (!current.configured) throw Object.assign(new Error('서버에 나라장터 API 인증키를 설정해 주세요.'), { status: 503 });
  if (running) return current;
  // Manual clicks do not bypass quota protection or continuously re-scan upstream.
  if (current.startedAt && Date.now() - Date.parse(current.startedAt) < 60000) {
    throw Object.assign(new Error('수집 요청 후 1분 뒤 다시 시도해 주세요.'), { status: 429 });
  }
  void collect().catch(() => console.error('[bid-notices] 수집 상태 저장 실패'));
  return { ...current, running: true };
}

function automaticCollectionDelay(saved = {}, now = Date.now()) {
  // Persisted attempts also protect against rapid restarts during a failed or
  // interrupted collection. A process restart must not reset the API cooldown.
  const times = [saved.lastSuccessAt, saved.startedAt, saved.failedAt]
    .map((value) => Date.parse(value)).filter(Number.isFinite);
  if (!times.length) return 0;
  return Math.max(0, INTERVAL_MS - Math.max(0, now - Math.max(...times)));
}

function startScheduler() {
  if (!isEnabled() || timer) return;
  const tick = async () => {
    if (!isEnabled()) { timer = null; return; }
    let delay = INTERVAL_MS;
    try {
      // Upgrade cached notices without re-fetching all public notices on deployment.
      if (!running && client.getServiceKey() && !await store.getMeta(BACKFILL_KEY)) {
        if ((await store.getAllRows({ inScopeOnly: true })).length) await refreshJointDutyRegions();
      }
      delay = automaticCollectionDelay(await store.getMeta('sync', {}));
      if (!running && client.getServiceKey() && delay === 0) {
        await collect();
        delay = automaticCollectionDelay(await store.getMeta('sync', {}));
      }
      if (running) delay = 30000;
      if (!client.getServiceKey()) delay = INTERVAL_MS;
    } catch {
      console.error('[bid-notices] 수집 일정 확인 실패');
      delay = INTERVAL_MS;
    } finally {
      timer = setTimeout(tick, Math.max(1000, delay));
      timer.unref();
    }
  };
  timer = setTimeout(tick, 0);
  timer.unref();
}

module.exports = { status, collect, triggerCollection, startScheduler, automaticCollectionDelay, refreshJointDutyRegions };
