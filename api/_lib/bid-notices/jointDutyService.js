const client = require('./client');
const store = require('./store');
const { reserveCall } = require('./quota');
const { dateWindows, noticeKey, regionTags, toNumber } = require('./model');

const BACKFILL_KEY = 'joint-duty-backfill-v1';

function applyJointDuty(row, rows, checkedAt = new Date().toISOString()) {
  const names = [...new Set(rows.map((item) => String(item.JntcontrctDutyRgnNm || item.jntcontrctDutyRgnNm || '').trim()).filter(Boolean))];
  const rates = [...new Set(rows.map((item) => toNumber(item.rgnDutyJntcontrctRt)).filter((rate) => rate !== null))];
  return {
    ...row,
    regionalJointDuty: row.regionalJointDuty || rows.length > 0,
    jointDutyRegions: names,
    jointDutyRegionTags: regionTags(names),
    // For multiple regions the API rate is their combined minimum, not a minimum per region.
    // Contradictory or missing rates remain unknown; preserve the source rows for review.
    jointDutyRate: rates.length === 1 ? rates[0] : null,
    jointDutyCheckedAt: checkedAt,
    jointDutyRaw: rows,
  };
}

async function syncJointDutyRegions({ begin, end, onProgress = () => {} }) {
  const targets = new Map((await store.getAllRows({ inScopeOnly: true })).map((row) => [row.id, row]));
  if (!targets.size) return 0;
  const groups = new Map();
  for (const window of dateWindows(begin, end)) {
    onProgress(`공동도급 의무지역 수집 · ${window.begin.slice(0, 8)}`);
    for await (const rows of client.pages('jointDuty', {
      inqryDiv: 1, inqryBgnDt: window.begin, inqryEndDt: window.end,
    }, { reserveCall })) {
      for (const raw of rows) {
        const id = noticeKey(raw);
        if (!targets.has(id)) continue;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(raw);
      }
    }
  }
  const checkedAt = new Date().toISOString();
  const updated = [...groups].map(([id, rows]) => applyJointDuty(targets.get(id), rows, checkedAt));
  if (updated.length) await store.saveRows(updated);
  return updated.length;
}

module.exports = { BACKFILL_KEY, applyJointDuty, syncJointDutyRegions };
