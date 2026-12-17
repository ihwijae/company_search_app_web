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
    for (const { companyKey, referenceDate, entries } of records) {
      const versions = companies[companyKey] ||= {};
      versions[referenceDate] = entries;
    }
    await fs.mkdir(directory, { recursive: true });
    const temporary = path.join(directory, `${randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporary, JSON.stringify(data), { mode: 0o600 });
      await fs.rename(temporary, filePath);
    } finally {
      await fs.rm(temporary, { force: true });
    }
  });
  writeQueue = task.catch(() => {});
  return task;
}

module.exports = { readIndustry, saveRecords };
