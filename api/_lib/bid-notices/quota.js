const store = require('./store');
const { kstDate } = require('./model');

async function reserveCall(operation) {
  const date = kstDate();
  const usage = await store.getMeta('usage', { date, counts: {} });
  if (usage.date !== date) { usage.date = date; usage.counts = {}; }
  if ((usage.counts[operation] || 0) >= 900) throw new Error('오늘의 안전 호출 한도(기능별 900회)에 도달했습니다. 다음 날 수집을 재개합니다.');
  usage.counts[operation] = (usage.counts[operation] || 0) + 1;
  await store.setMeta('usage', usage);
  await new Promise((resolve) => setTimeout(resolve, 150));
}

module.exports = { reserveCall };
