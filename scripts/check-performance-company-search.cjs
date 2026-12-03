// Run with: node scripts/check-performance-company-search.cjs
// Exercise the real candidate scoring and filtering with in-memory web data.
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const company = (id, region, performance) => ({
  '검색된 회사': `업체${id}`,
  '사업자번호': id,
  '대표지역': region,
  '시평': 50000000000,
  '5년 실적': performance,
  '부채비율': 10,
  '유동비율': 500,
  '영업기간': 20,
  '요약상태': '최신',
});
const companies = [
  company('1', '서울', 50000000000),
  company('2', '경기', 50000000000),
  company('3', '부산', 40000000000),
  company('4', '대구', 20000000000),
  company('5', '서울', 10000000),
];

const compiled = esbuild.buildSync({
  stdin: {
    contents: `export * from './src/shared/agreements/regionCandidateService.js';
      export { default as fetchAgreementCandidates } from './src/shared/agreements/candidateFetchService.js';`,
    resolveDir: root,
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  external: ['../searchClient.js', '../agreementsRulesClient.js'],
});
const testModule = new Module(__filename);
testModule.paths = Module._nodeModulePaths(root);
testModule.require = (name) => {
  if (name === '../searchClient.js') {
    return { searchCompanies: async () => ({ success: true, data: companies }) };
  }
  if (name === '../agreementsRulesClient.js') {
    return { load: async () => ({ success: true, data: {} }) };
  }
  return Module.prototype.require.call(testModule, name);
};
testModule._compile(compiled.outputFiles[0].text, __filename);
const service = testModule.exports;

async function main() {
  // Different owners use the same candidate calculation path in both modes.
  for (const [ownerId, menuKey] of [
    ['LH', 'lh-under50'], ['MOIS', 'mois-under30'], ['PPS', 'pps-under50'],
  ]) {
    const context = {
      ownerId, menuKey, fileType: 'eung', entryMode: 'ratio',
      perfectPerformanceAmount: 1000000000, noticeDate: '2026-12-03',
    };
    const params = {
      ...service.buildInitialRegionSearchParams({
        ...context, entryAmount: '1000000000', baseAmount: '1000000000',
        dutyRegions: ['서울', '경기'],
      }),
    };
    const performanceContext = { ...context, searchMode: 'performance' };
    const raw = await service.fetchAgreementCandidates({ ...context, ...params, filterByRegion: false });
    const results = await service.fetchRegionCandidates(performanceContext, params);
    assert.deepEqual(results.map((item) => item.id), ['3', '4']);
    assert(results.every((item) => !item.singleBidEligible && item.regionOk === false));
    for (const result of results) {
      const original = raw.data.find((item) => item.id === result.id);
      assert.equal(result.managementScore, original.managementScore);
      assert.deepEqual(result.singleBidDetails, original.singleBidDetails);
    }
    const visible = service.filterRegionCandidates(results, { params, searchMode: 'performance' });
    assert.equal(visible.length, 2, 'local-region display filtering must not remove performance companies');
    const sorted = service.sortRegionCandidates(visible, 'perf5y', 'desc');
    assert.deepEqual(sorted.map((item) => item.id), ['3', '4']);

    const regional = await service.fetchRegionCandidates(context, { ...params, excludeSingleBidEligible: false });
    assert.deepEqual(regional.map((item) => item.id), ['1', '2', '5']);
    const all = await service.fetchRegionCandidates(performanceContext, {
      ...params, dutyRegions: [], excludeSingleBidEligible: false,
    });
    assert.equal(all.length, companies.length, 'without duty regions the search covers all regions');
    const regionFilterOff = await service.fetchRegionCandidates(performanceContext, { ...params, filterByRegion: false });
    assert.deepEqual(regionFilterOff.map((item) => item.id), ['3', '4']);
  }
  console.log('Performance company search: region exclusion, large companies, shared scores, sorting, and existing regional search passed.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
