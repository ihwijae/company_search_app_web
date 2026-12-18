const store = require('./store');

const industries = new Set(['eung', 'tongsin', 'sobang']);
const grades = new Set(['', 'special', 'advanced', 'intermediate', 'entry']);
const careers = new Set(['none', '5plus', '9plus', '12plus']);
const managementLevels = new Set(['none', '3plus', '6plus', '9plus']);

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isCompanyKey(value) {
  return typeof value === 'string' && /^biz:\d{10}$/.test(value);
}

function isEntry(entry) {
  return entry && typeof entry.id === 'string'
    && grades.has(entry.grade) && careers.has(entry.careerCoeff)
    && managementLevels.has(entry.managementCoeff)
    && /^\d*$/.test(String(entry.count ?? ''));
}

function invalid(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

async function findTechnicianRecords({ industry, companyKeys, noticeDate }) {
  if (!industries.has(industry) || !isDate(noticeDate)
    || !Array.isArray(companyKeys) || !companyKeys.every(isCompanyKey)) {
    throw invalid('공종, 업체, 공고일을 확인해 주세요.');
  }
  const companies = await store.readIndustry(industry);
  const records = {};
  for (const companyKey of new Set(companyKeys)) {
    const versions = companies[companyKey];
    if (!versions) continue;
    const referenceDate = Object.keys(versions).filter((date) => date <= noticeDate).sort().at(-1);
    if (referenceDate) records[companyKey] = { referenceDate, entries: versions[referenceDate] };
  }
  return records;
}

async function saveTechnicianRecords({ industry, records }) {
  if (!industries.has(industry) || !Array.isArray(records) || records.length === 0) {
    throw invalid('저장할 업체와 공종을 확인해 주세요.');
  }
  if (!records.every((record) => record && isCompanyKey(record.companyKey)
    && isDate(record.referenceDate) && Array.isArray(record.entries) && record.entries.every(isEntry)
    && (record.onlyIfMissing === undefined || typeof record.onlyIfMissing === 'boolean'))) {
    throw invalid('업체, 기준일, 기술자 입력값을 확인해 주세요.');
  }
  return store.saveRecords(industry, records.map(({ companyKey, referenceDate, entries, onlyIfMissing }) => ({
    companyKey,
    referenceDate,
    onlyIfMissing,
    entries: entries.map(({ id, grade, careerCoeff, managementCoeff, count }) => ({
      id, grade, careerCoeff, managementCoeff, count: String(count ?? ''),
    })),
  })));
}

module.exports = { findTechnicianRecords, saveTechnicianRecords };
