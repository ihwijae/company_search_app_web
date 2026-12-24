// Run with: node scripts/check-fixed-companies.cjs
// Uses a temporary data root; never reads or writes application data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pathToFileURL } = require('node:url');

const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fixed-companies-check-'));
process.env.COMPANY_SEARCH_APP_DATA_ROOT = testRoot;
const handler = require('../api/fixed-companies');
const store = require('../api/_lib/fixed-companies-store');

async function request(method, body) {
  const req = Readable.from(body ? [JSON.stringify(body)] : []);
  req.method = method;
  const res = {
    setHeader() {},
    end(value) { this.payload = JSON.parse(value); },
  };
  await handler(req, res);
  return { status: res.statusCode, ...res.payload };
}

(async () => {
  const shared = await import(pathToFileURL(path.resolve(__dirname, '../src/shared/fixedCompanies.js')).href);
  const boardImport = await import(pathToFileURL(path.resolve(__dirname, '../src/shared/agreements/fixedCompanyImport.js')).href);
  const navigation = await import(pathToFileURL(path.resolve(__dirname, '../src/shared/navigation.js')).href);
  for (const menu of navigation.AGREEMENT_MENU_ITEMS) {
    const expected = menu.key.endsWith('-100to300') ? '100to300' : 'under100';
    assert.equal(boardImport.resolveFixedCompanyRange({ ownerId: menu.ownerId, menuKey: menu.key }), expected, menu.key);
  }
  assert.equal(boardImport.resolveFixedCompanyRange({ ownerId: 'MOIS', rangeId: 'mois-30to50' }), 'under100');
  assert.equal(boardImport.resolveFixedCompanyRange({ ownerId: 'LH', menuKey: 'unknown' }), null);
  const scope = { industry: 'eung', range: 'under100', region: '서울' };
  const company = { name: '검증용 업체', bizNo: '123-45-67890', note: '연락 후 사용\n담당자 확인', snapshot: { 대표지역: '서울', 시평: '100' } };
  assert.equal((await request('GET')).data.version, 1);
  assert.deepEqual((await store.loadFixedCompanies()).groups, {});
  assert.equal(shared.FIXED_COMPANY_REGIONS.length, 17);
  assert.deepEqual(shared.FIXED_COMPANY_RANGES.map(({ label }) => label), ['100억 미만', '100억~300억']);
  assert.equal(shared.getFixedCompanyScopeKey({ ...scope, region: '서울특별시' }), 'eung:under100:서울');
  assert.throws(() => shared.getFixedCompanyScopeKey({ ...scope, range: 'invalid' }));
  const saved = await request('POST', { scope, companies: [company, { ...company, bizNo: '1234567890' }], revision: 0 });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.group.companies.length, 1, 'deduplicate business numbers');
  assert.equal(saved.data.group.companies[0].note, company.note, 'preserve multiline notes');
  assert.equal(saved.data.group.companies[0].snapshot.시평, '100');
  const revisions = await Promise.all([
    request('POST', { scope: { ...scope, region: '경기' }, companies: [company], revision: 0 }),
    request('POST', { scope: { ...scope, industry: 'sobang', range: '100to300' }, companies: [company], revision: 0 }),
  ]);
  assert.ok(revisions.every((item) => item.success), 'concurrent saves to different scopes succeed');
  const groups = (await request('GET')).data.groups;
  assert.equal(Object.keys(groups).length, 3, 'scope saves preserve other groups');
  assert.equal(groups['eung:under100:서울'].companies[0].note, company.note);
  const context = { ownerId: 'MOIS', menuKey: 'mois-under30', fileType: 'eung', dutyRegions: ['서울특별시', '경기도', '서울'] };
  const selected = boardImport.selectFixedCompaniesForBoard({ groups }, context);
  assert.equal(selected.length, 1, 'merge multiple regions and deduplicate the same company');
  assert.equal(selected[0].snapshot.시평, '100', 'retain source company fields for common scoring');
  assert.equal(selected[0].region, '서울');
  assert.equal(boardImport.selectFixedCompaniesForBoard({ groups }, { ...context, menuKey: 'mois-30to50' }).length, 1);
  assert.deepEqual(boardImport.selectFixedCompaniesForBoard({ groups }, { ...context, menuKey: 'mois-50to100' }), selected);
  assert.equal(boardImport.selectFixedCompaniesForBoard({ groups }, { ...context, fileType: 'tongsin' }).length, 0);
  assert.equal(boardImport.selectFixedCompaniesForBoard({ groups }, { ...context, dutyRegions: ['부산'] }).length, 0);
  assert.equal(boardImport.selectFixedCompaniesForBoard({ groups }, { ...context, ownerId: 'LH', menuKey: 'lh-100to300', fileType: 'sobang' }).length, 1);
  assert.throws(() => boardImport.resolveFixedCompanyImportScopes({ ...context, dutyRegions: [] }), /의무지역/);
  assert.throws(() => boardImport.resolveFixedCompanyImportScopes({ ...context, fileType: 'all' }), /공종/);
  assert.equal((await request('POST', { scope, companies: [], revision: 0 })).status, 409, 'reject stale writes');
  const deleted = await request('POST', { scope, companies: [], revision: 1 });
  assert.equal(deleted.data.group.companies.length, 0);
  assert.equal(Object.keys((await request('GET')).data.groups).length, 3);
  assert.equal((await request('POST', { scope: { ...scope, industry: 'invalid' }, companies: [] })).status, 400);
  assert.equal((await request('POST', { scope, companies: 'invalid' })).status, 400);
  assert.equal((await request('DELETE')).status, 405);
  assert.equal(fs.existsSync(path.join(testRoot, 'config', 'fixed-companies.json')), true);
  // Old files without ownCorporations load with an empty collection.
  assert.deepEqual((await request('GET')).data.ownCorporations, {});
  const ownImport = await import(pathToFileURL(path.resolve(__dirname, '../src/shared/agreements/ownCorporationImport.js')).href);
  const ownEung = await request('POST', { kind: 'own-corporations', industry: 'eung', companies: [company, company], revision: 0 });
  assert.equal(ownEung.status, 200);
  assert.equal(ownEung.data.key, 'eung');
  assert.equal(ownEung.data.group.companies.length, 1);
  assert.equal(ownEung.data.group.range, undefined);
  assert.equal(ownEung.data.group.region, undefined);
  assert.equal((await request('POST', { kind: 'own-corporations', industry: 'tongsin', companies: [{ ...company, name: '통신법인' }], revision: 0 })).status, 200);
  const parallel = await Promise.all([
    request('POST', { kind: 'own-corporations', industry: 'sobang', companies: [company], revision: 0 }),
    request('POST', { scope: { ...scope, region: '충북' }, companies: [company], revision: 0 }),
  ]);
  assert.ok(parallel.every((response) => response.success));
  const ownDoc = (await request('GET')).data;
  assert.equal(Object.keys(ownDoc.groups).length, 4, 'own saves preserve fixed company groups');
  assert.equal(Object.keys(ownDoc.ownCorporations).length, 3, 'fixed saves preserve all own corporation industries');
  assert.equal(ownDoc.ownCorporations.eung.companies[0].note, company.note);
  for (const industry of ['eung', 'tongsin', 'sobang']) {
    const ownCandidates = ownImport.selectOwnCorporationsForBoard(ownDoc, { fileType: industry });
    assert.equal(ownCandidates.length, 1, 'own import requires only industry');
    assert.equal(ownCandidates[0].snapshot.시평, '100');
    assert.equal(ownImport.selectOwnCorporationsForBoard(ownDoc, { fileType: industry, dutyRegions: ['부산'], menuKey: 'unknown' }).length, 1, 'region and amount do not filter own corporations');
  }
  assert.equal((await request('POST', { kind: 'own-corporations', industry: 'eung', companies: [], revision: 0 })).status, 409);
  assert.equal((await request('POST', { kind: 'own-corporations', industry: 'eung', companies: [], revision: 1 })).status, 200);
  assert.equal((await request('GET')).data.ownCorporations.tongsin.companies.length, 1);
  assert.equal((await request('POST', { kind: 'own-corporations', industry: 'invalid', companies: [] })).status, 400);
  assert.equal((await request('POST', { kind: 'invalid', scope, companies: [] })).status, 400);

  const documentPath = path.join(testRoot, 'config', 'fixed-companies.json');
  const lowerCompany = { ...company, bizNo: '1111111111' };
  const upperCompany = { ...company, bizNo: '2222222222' };
  const lowerScope = { ...scope, range: 'under50' };
  const upperScope = { ...scope, range: '50to100' };
  const legacyDoc = {
    version: 1,
    ownCorporations: ownDoc.ownCorporations,
    groups: {
      'eung:under50:서울': {
        ...lowerScope, revision: 4, updatedAt: '2026-01-01T00:00:00.000Z',
        companies: [lowerCompany, { ...company, note: '이전 메모' }],
      },
      'eung:50to100:서울': {
        ...upperScope, revision: 2, updatedAt: '2026-02-01T00:00:00.000Z',
        companies: [upperCompany, { ...company, note: '최근 메모', snapshot: { 시평: '200' } }],
      },
      'eung:50to100:부산': {
        ...upperScope, region: '부산', revision: 1, companies: [upperCompany],
      },
      'sobang:100to300:서울': ownDoc.groups['sobang:100to300:서울'],
    },
  };
  fs.writeFileSync(documentPath, JSON.stringify(legacyDoc));
  const mergedDoc = (await request('GET')).data;
  const mergedKey = 'eung:under100:서울';
  const merged = mergedDoc.groups[mergedKey];
  assert.equal(merged.revision, 5);
  assert.equal(merged.companies.length, 3);
  const duplicate = merged.companies.find(({ bizNo }) => bizNo === '1234567890');
  assert.equal(duplicate.note, '최근 메모\n이전 메모');
  assert.equal(duplicate.snapshot.시평, '200');
  assert.equal(mergedDoc.groups['eung:under100:부산'].companies.length, 1);
  assert.deepEqual(mergedDoc.groups['sobang:100to300:서울'], legacyDoc.groups['sobang:100to300:서울']);
  assert.deepEqual(mergedDoc.ownCorporations, legacyDoc.ownCorporations);
  assert.deepEqual(JSON.parse(fs.readFileSync(documentPath, 'utf8')), legacyDoc, 'GET leaves the old file intact');
  const lhContext = { ownerId: 'LH', fileType: 'eung', dutyRegions: ['서울'] };
  const lowerCandidates = boardImport.selectFixedCompaniesForBoard(mergedDoc, { ...lhContext, menuKey: 'lh-under50' });
  assert.equal(lowerCandidates.length, 3);
  assert.deepEqual(boardImport.selectFixedCompaniesForBoard(mergedDoc, { ...lhContext, menuKey: 'lh-50to100' }), lowerCandidates);
  assert.equal((await request('POST', { scope: lowerScope, companies: [], revision: 4 })).status, 409);
  assert.equal((await request('POST', { scope, companies: [], revision: 4 })).status, 409);
  const remaining = merged.companies.filter(({ bizNo }) => bizNo !== duplicate.bizNo);
  const migrated = await request('POST', { scope, companies: remaining, revision: merged.revision });
  assert.equal(migrated.status, 200);
  assert.equal(migrated.data.group.revision, 6);
  const persisted = JSON.parse(fs.readFileSync(documentPath, 'utf8'));
  assert.deepEqual(Object.keys(persisted.groups).sort(), ['eung:under100:부산', mergedKey, 'sobang:100to300:서울'].sort());
  assert.deepEqual((await request('GET')).data.groups[mergedKey].companies, remaining, 'deleted companies stay deleted after migration');
  console.log('PASS: legacy range migration, duplicate notes, shared board lists, stale writes, persistent deletion');

  const batchChanges = [
    ...['eung', 'tongsin', 'sobang'].map((industry) => ({
      scope: { ...scope, region: '충남', industry },
      companies: [{ ...company, note: industry }],
      revision: 0,
    })),
    { scope: { ...scope, region: '경기', range: '100to300' }, companies: [company], revision: 0 },
    { scope, companies: [], revision: migrated.data.group.revision },
  ];
  const saveBatch = (changes) => request('POST', { kind: 'fixed-batch', changes });
  const beforeBatch = fs.readFileSync(documentPath, 'utf8');
  assert.equal((await saveBatch([...batchChanges.slice(0, -1), { ...batchChanges.at(-1), revision: 0 }])).status, 409);
  assert.equal((await saveBatch([batchChanges[0], { ...batchChanges[0], scope: { ...batchChanges[0].scope, region: '충청남도' } }])).status, 400);
  assert.equal((await saveBatch([batchChanges[0], { ...batchChanges[1], companies: 'invalid' }])).status, 400);
  assert.equal((await saveBatch([])).status, 400);
  assert.equal(fs.readFileSync(documentPath, 'utf8'), beforeBatch, 'invalid or stale batch leaves the entire document intact');
  const savedBatch = await saveBatch(batchChanges);
  assert.equal(savedBatch.status, 200);
  assert.equal(savedBatch.data.length, batchChanges.length);
  const batchDoc = (await request('GET')).data;
  for (const [index, { key, group }] of savedBatch.data.entries()) {
    assert.equal(group.revision, batchChanges[index].revision + 1);
    assert.deepEqual(batchDoc.groups[key], group);
    assert.deepEqual(group.companies, shared.normalizeFixedCompanyList(batchChanges[index].companies));
  }
  assert.deepEqual(batchDoc.groups['sobang:100to300:서울'], persisted.groups['sobang:100to300:서울']);
  assert.deepEqual(batchDoc.ownCorporations, persisted.ownCorporations);
  assert.equal((await saveBatch(batchChanges)).status, 409, 'reject retry using old revisions');
  console.log('PASS: batch save across industries, regions and ranges, batch deletion, and all-or-nothing conflict handling');
  console.log('PASS: own corporation industry-only storage and import, fixed/own data preservation, concurrent writes, duplicates, revisions, deletion');
  console.log('PASS: all owner range mappings (including both MOIS ranges), multi-region board selection, industry/range/region isolation, fixed company API, 17 regions, scope isolation, persistence, notes, deduplication, concurrent saves, stale writes, deletion, validation');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  fs.rmSync(testRoot, { recursive: true, force: true });
});
