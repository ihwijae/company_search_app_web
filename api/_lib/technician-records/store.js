const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { APP_DATA_ROOT, readJsonFile } = require('../local-storage');

const directory = path.join(APP_DATA_ROOT, 'technician-records');
const filePath = path.join(directory, 'records.json');
let writeQueue = Promise.resolve();

async function readIndustry(industry) {
  await writeQueue;
  const records = await readJsonFile(filePath, {});
  return records[industry] || {};
}

function saveRecords(industry, records) {
  const task = writeQueue.then(async () => {
    const data = await readJsonFile(filePath, {});
    const companies = data[industry] ||= {};
    const saved = {};
    let changed = false;
    for (const { companyKey, referenceDate, entries, onlyIfMissing } of records) {
      const versions = companies[companyKey] ||= {};
      const existingDate = onlyIfMissing && Object.keys(versions).filter((date) => date <= referenceDate).sort().at(-1);
      if (existingDate) {
        saved[companyKey] = { referenceDate: existingDate, entries: versions[existingDate] };
        continue;
      }
      versions[referenceDate] = entries;
      saved[companyKey] = { referenceDate, entries };
      changed = true;
    }
    if (!changed) return saved;
    await fs.mkdir(directory, { recursive: true });
    const temporary = path.join(directory, `${randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporary, JSON.stringify(data), { mode: 0o600 });
      await fs.rename(temporary, filePath);
    } finally {
      await fs.rm(temporary, { force: true });
    }
    return saved;
  });
  writeQueue = task.catch(() => {});
  return task;
}

module.exports = { readIndustry, saveRecords };
