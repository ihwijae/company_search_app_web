const { sendJson, allowMethods, readJsonBody } = require('../_lib/http');
const { loadFixedCompanies, saveFixedCompanyGroup, saveFixedCompanyGroups } = require('../_lib/fixed-companies-store');

module.exports = async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) {
    allowMethods(res, ['GET', 'POST']);
    return sendJson(res, 405, { success: false, message: 'Method not allowed' });
  }
  try {
    if (req.method === 'GET') {
      return sendJson(res, 200, { success: true, data: await loadFixedCompanies() });
    }
    const payload = await readJsonBody(req);
    const data = payload?.kind === 'fixed-batch'
      ? await saveFixedCompanyGroups(payload.changes)
      : await saveFixedCompanyGroup(payload);
    return sendJson(res, 200, { success: true, data });
  } catch (error) {
    return sendJson(res, error.status || (error instanceof SyntaxError ? 400 : 500), {
      success: false, message: error.message || '고정업체 설정을 처리하지 못했습니다.',
    });
  }
};
