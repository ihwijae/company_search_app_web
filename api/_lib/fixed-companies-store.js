const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const path = require('path');
const { pathToFileURL } = require('url');
const { ROOTS, readJsonFile, writeJsonFile } = require('./local-storage');

const DOCUMENT_PATH = path.join(ROOTS.config, 'fixed-companies.json');
const LEGACY_RANGES = ['under50', '50to100'];
let sharedModulePromise;
let writeQueue = Promise.resolve();
const loadSharedModule = () => {
  if (!sharedModulePromise) {
    sharedModulePromise = import(pathToFileURL(path.join(__dirname, '../../src/shared/fixedCompanies.js')).href);
  }
  return sharedModulePromise;
};

function mergeLegacyCompanies(preferred, other, { normalizeFixedCompanyList, getFixedCompanyKey }) {
  const companies = new Map();
  for (const company of [...normalizeFixedCompanyList(preferred), ...normalizeFixedCompanyList(other)]) {
    const key = getFixedCompanyKey(company);
    const existing = companies.get(key);
    if (existing) {
      existing.note = [...new Set([existing.note, company.note].filter(Boolean))].join('\n');
    } else {
      companies.set(key, company);
    }
  }
  return [...companies.values()];
}

function mergeLegacyGroups(storedGroups, shared) {
  const groups = { ...storedGroups };
  const legacyScopes = new Map();
  for (const [key, group] of Object.entries(storedGroups)) {
    const [industry, range, region] = key.split(':');
    if (!LEGACY_RANGES.includes(range)) continue;
    delete groups[key];
    if (!group) continue;
    const scope = { industry, range: 'under100', region };
    const mergedKey = shared.getFixedCompanyScopeKey(scope);
    if (!legacyScopes.has(mergedKey)) legacyScopes.set(mergedKey, { scope });
    legacyScopes.get(mergedKey)[range] = group;
  }

  for (const [key, { scope, under50, '50to100': fiftyToHundred }] of legacyScopes) {
    if (Object.hasOwn(groups, key)) continue;
    const preferUpper = !under50 || Date.parse(fiftyToHundred?.updatedAt) > Date.parse(under50.updatedAt);
    const [preferred, other] = preferUpper ? [fiftyToHundred, under50] : [under50, fiftyToHundred];
    groups[key] = {
      ...scope,
      companies: mergeLegacyCompanies(preferred.companies, other?.companies, shared),
      revision: Math.max(Number(preferred.revision || 0), Number(other?.revision || 0)) + 1,
      updatedAt: preferred.updatedAt,
    };
  }
  return groups;
}

async function loadFixedCompanies() {
  const doc = await readJsonFile(DOCUMENT_PATH, { version: 1, groups: {} });
  if (!doc || doc.version !== 1 || !doc.groups || typeof doc.groups !== 'object' || Array.isArray(doc.groups)) {
    throw new Error('고정업체 설정 파일의 형식이 올바르지 않습니다.');
  }
  if (doc.ownCorporations !== undefined
    && (!doc.ownCorporations || typeof doc.ownCorporations !== 'object' || Array.isArray(doc.ownCorporations))) {
    throw new Error('우리 법인 설정 파일의 형식이 올바르지 않습니다.');
  }
  const shared = await loadSharedModule();
  return { ...doc, groups: mergeLegacyGroups(doc.groups, shared), ownCorporations: doc.ownCorporations || {} };
}

function createRevisionConflict() {
  const error = new Error('다른 화면에서 이 설정을 변경했습니다. 최신 설정을 다시 불러온 뒤 수정해 주세요.');
  error.status = 409;
  return error;
}

function saveFixedCompanyGroup(payload = {}) {
  const task = writeQueue.then(async () => {
    const { normalizeFixedCompanyScope, getFixedCompanyScopeKey, normalizeFixedCompanyList, normalizeCompanyIndustry } = await loadSharedModule();
    const isOwn = payload.kind === 'own-corporations';
    const collection = isOwn ? 'ownCorporations' : 'groups';
    if (!isOwn && LEGACY_RANGES.includes(payload.scope?.range)) throw createRevisionConflict();
    let scope;
    try {
      if (payload.kind && !['fixed', 'own-corporations'].includes(payload.kind)) throw new Error('설정 구분이 올바르지 않습니다.');
      scope = isOwn ? { industry: normalizeCompanyIndustry(payload.industry) } : normalizeFixedCompanyScope(payload.scope);
      if (!Array.isArray(payload.companies)) throw new Error('업체 목록이 올바르지 않습니다.');
    } catch (error) {
      error.status = 400;
      throw error;
    }
    const key = isOwn ? scope.industry : getFixedCompanyScopeKey(scope);
    const doc = await loadFixedCompanies();
    const current = doc[collection][key];
    const revision = Number(current?.revision || 0);
    if (Number(payload.revision || 0) !== revision) {
      throw createRevisionConflict();
    }
    const group = {
      ...scope,
      companies: normalizeFixedCompanyList(payload.companies),
      revision: revision + 1,
      updatedAt: new Date().toISOString(),
    };
    const next = { ...doc, [collection]: { ...doc[collection], [key]: group } };
    const temporaryPath = `${DOCUMENT_PATH}.${randomUUID()}.tmp`;
    try {
      await writeJsonFile(temporaryPath, next);
      await fs.rename(temporaryPath, DOCUMENT_PATH);
    } catch (error) {
      await fs.rm(temporaryPath, { force: true }).catch(() => {});
      throw error;
    }
    return { key, group };
  });
  writeQueue = task.catch(() => undefined);
  return task;
}

module.exports = { loadFixedCompanies, saveFixedCompanyGroup };
