// Run with: node scripts/verify-major-materials.js
// All settings are written to a fresh temporary data root.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Readable } = require('node:stream');
const { PDFDocument } = require('pdf-lib');

async function verifyPlan(initial, current) {
  const load = (file) => import(pathToFileURL(path.join(__dirname, '../src/shared', file)).href);
  const [{ createLhMajorMaterialsPdf }, { createLhSubmissionPdf }, { supportsMajorMaterialPlan }, { getDocument }] = await Promise.all([
    load('documents/lhMajorMaterialsPdf.js'), load('documents/lhOverviewPdf.js'), load('majorMaterials.js'),
    import('pdfjs-dist/legacy/build/pdf.mjs'),
  ]);
  const baseScope = { ownerId: 'LH', reviewType: 'qualification', rangeId: 'lh-50to100', industry: 'eung' };
  assert.equal(supportsMajorMaterialPlan(baseScope), true);
  assert.equal(supportsMajorMaterialPlan({ ...baseScope, rangeId: 'lh-under50' }), true);
  for (const scope of [{ industry: 'sobang' }, { reviewType: 'comprehensive' }, { ownerId: 'PPS' }]) {
    assert.equal(supportsMajorMaterialPlan({ ...baseScope, ...scope }), false);
  }

  const fonts = {};
  for (const [key, name] of [['regularFontBytes', 'Regular'], ['boldFontBytes', 'Bold']]) {
    fonts[key] = await fs.readFile(path.join(__dirname, `../src/assets/fonts/Pretendard-${name}.ttf`));
  }
  const inputs = {
    noticeTitle: '검증용 전기공사', writtenDate: '2026-12-16',
    companies: [{ name: '검증전기', representative: '김대표' }, { name: '검증구성사', representative: '이대표' }],
  };
  async function pageTexts(bytes) {
    const pdf = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: false }).promise;
    try {
      return await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
        const page = await pdf.getPage(index + 1);
        const { items } = await page.getTextContent();
        return items.map(({ str }) => str).join(' ');
      }));
    } finally {
      await pdf.destroy();
    }
  }

  const original = await createLhMajorMaterialsPdf(inputs, initial, fonts);
  assert.equal(original.pageCount, 1);
  const plan = await createLhMajorMaterialsPdf(inputs, current, fonts);
  assert.equal(plan.pageCount, 1);
  const [text] = await pageTexts(plan.bytes);
  assert.match(text.replace(/\s+/gu, ' '), /참여하는 검증전기, 검증구성사는 당해지구/u);
  for (const value of ['검증용 전기공사', '검증전기', '김대표', '이대표', '2026 년 12 월 16 일', '스위치류', '콘센트류', '선정업체 사용 확약서', '새 주소', '추가한 업체']) {
    assert.ok(text.includes(value), `Expected ${value} in the PDF`);
  }
  assert.equal((text.match(/[①②③④]/gu) || []).length, 7);
  assert.equal((text.match(/④/gu) || []).length, 1);
  assert.doesNotMatch(text, /○/u);
  assert.doesNotMatch(text, /구미 공단동|신신이앤씨/u);

  const empty = await createLhMajorMaterialsPdf(inputs, { switches: [], outlets: [] }, fonts);
  const [emptyText] = await pageTexts(empty.bytes);
  assert.doesNotMatch(emptyText, /[①②③④]|클리오/u);

  const long = await createLhMajorMaterialsPdf(inputs, {
    switches: [{ companyName: '가'.repeat(200), address: '나'.repeat(1000) }], outlets: [],
  }, fonts);
  const longText = (await pageTexts(long.bytes)).join(' ');
  assert.equal((longText.match(/나/gu) || []).length, 1000);
  assert.match(longText, /김대표/u);

  const application = await PDFDocument.create();
  application.addPage();
  const merged = await createLhSubmissionPdf(await application.save(), {
    rangeId: 'lh-under50', title: '총괄표', formLabel: '별지', rangeNote: '별표', noticeTitle: inputs.noticeTitle,
    scores: {}, complete: true,
  }, { ...fonts, majorMaterialsBytes: plan.bytes });
  const mergedPages = await pageTexts(merged);
  assert.equal(mergedPages.length, 3);
  assert.match(mergedPages.at(-1), /주요 마감자재 선정\(변경\) 계획서/u);
}

async function main() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'major-materials-check-'));
  process.env.COMPANY_SEARCH_APP_DATA_ROOT = root;
  try {
    const { createMajorMaterials, normalizeMajorMaterialItems } = await import(pathToFileURL(path.join(__dirname, '../src/shared/majorMaterials.js')).href);
    const store = require('../api/_lib/major-materials-store');
    const handler = require('../api/major-materials');
    const initial = await store.loadMajorMaterials();
    assert.equal(initial.revision, 0);
    assert.equal(initial.items.switches.length, 4);
    assert.equal(initial.items.outlets.length, 4);
    const changed = createMajorMaterials();
    changed.items.switches[0].companyName = '검증용 스위치 업체';
    changed.items.switches[0].address = '검증용 주소\n상세주소 101호';
    assert.equal(changed.items.outlets[0].companyName, initial.items.outlets[0].companyName);
    assert.notEqual(changed.items.switches[0], changed.items.outlets[0]);
    const saved = await store.saveMajorMaterials({ revision: 0, items: changed.items });
    assert.equal(saved.revision, 1);
    assert.deepEqual((await store.loadMajorMaterials()).items, changed.items);
    const file = JSON.parse(await fs.readFile(path.join(root, 'config/major-materials.json'), 'utf8'));
    assert.deepEqual(file, saved);
    delete require.cache[require.resolve('../api/_lib/major-materials-store')];
    assert.deepEqual(await require('../api/_lib/major-materials-store').loadMajorMaterials(), saved);
    await assert.rejects(store.saveMajorMaterials({ revision: 0, items: initial.items }), { status: 409 });
    assert.deepEqual(await store.loadMajorMaterials(), saved);

    const nextItems = structuredClone(saved.items);
    nextItems.outlets[3].address = '수정된 콘센트 업체주소';
    const concurrent = await Promise.allSettled([
      store.saveMajorMaterials({ revision: 1, items: nextItems }),
      store.saveMajorMaterials({ revision: 1, items: initial.items }),
    ]);
    assert.equal(concurrent[0].status, 'fulfilled');
    assert.equal(concurrent[1].reason.status, 409);
    const current = await store.loadMajorMaterials();
    assert.equal(current.revision, 2);
    assert.equal(current.items.outlets[3].address, '수정된 콘센트 업체주소');
    assert.equal(current.items.switches[0].address, '검증용 주소\n상세주소 101호');
    assert.throws(() => normalizeMajorMaterialItems({ switches: null, outlets: [] }));
    const invalid = structuredClone(current.items);
    invalid.switches[1].address = { unsupported: true };
    await assert.rejects(store.saveMajorMaterials({ revision: 2, items: invalid }), { status: 400 });
    await assert.rejects(store.saveMajorMaterials(null), { status: 400 });
    await assert.rejects(store.saveMajorMaterials({ revision: '2', items: current.items }), { status: 400 });
    assert.deepEqual(await store.loadMajorMaterials(), current);

    async function call(method, body) {
      const req = Readable.from(body === undefined ? [] : [typeof body === 'string' ? body : JSON.stringify(body)]);
      req.method = method;
      const res = { headers: {}, setHeader(key, value) { this.headers[key] = value; }, end(value) { this.payload = JSON.parse(value); } };
      await handler(req, res);
      return res;
    }
    const response = await call('GET');
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.payload.data.items, current.items);
    assert.equal((await call('POST', '{')).statusCode, 400);
    assert.equal((await call('POST', 'null')).statusCode, 400);
    assert.equal((await call('POST', { revision: 0, items: initial.items })).statusCode, 409);
    assert.equal((await call('DELETE')).statusCode, 405);
    const post = await call('POST', { revision: 2, items: nextItems });
    assert.equal(post.statusCode, 200);
    assert.equal(post.payload.data.revision, 3);

    const reduced = structuredClone(nextItems);
    const removedName = reduced.switches[1].companyName;
    reduced.switches.splice(1, 1);
    const reducedResponse = await call('POST', { revision: 3, items: reduced });
    assert.equal(reducedResponse.statusCode, 200);
    assert.equal(reducedResponse.payload.data.items.switches.length, 3);
    assert.equal(reducedResponse.payload.data.items.outlets.length, 4);
    const reducedLoad = await store.loadMajorMaterials();
    assert.deepEqual(reducedLoad.items, reduced);
    assert.equal(reducedLoad.items.switches.some((supplier) => supplier.companyName === removedName), false);
    assert.equal(reducedLoad.items.switches[1].companyName, nextItems.switches[2].companyName);
    const reducedFile = JSON.parse(await fs.readFile(path.join(root, 'config/major-materials.json'), 'utf8'));
    assert.equal(reducedFile.items.switches.length, 3, 'Deleted suppliers must not return as blank fourth rows');
    reduced.outlets.pop();
    const bothReduced = await store.saveMajorMaterials({ revision: 4, items: reduced });
    assert.equal(bothReduced.items.outlets.length, 3);
    reduced.switches.push({ companyName: '추가한 업체', address: '새 주소' });
    const restored = await store.saveMajorMaterials({ revision: 5, items: reduced });
    assert.equal(restored.items.switches.length, 4);
    assert.equal(restored.items.outlets.length, 3);
    const tooMany = structuredClone(restored.items);
    tooMany.switches.push({ companyName: '초과 업체', address: '' });
    await assert.rejects(store.saveMajorMaterials({ revision: 6, items: tooMany }), { status: 400 });
    assert.equal((await store.loadMajorMaterials()).revision, 6);
    await verifyPlan(initial.items, restored.items);
    console.log('PASS: major materials settings, LH electrical scope, PDF with 3/4 suppliers, long and empty lists, and merged submission');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
