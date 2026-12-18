const { allowMethods, readJsonBody, sendJson } = require('../_lib/http');
const { findTechnicianRecords, saveTechnicianRecords } = require('../_lib/technician-records/service');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    allowMethods(res, ['POST']);
    return sendJson(res, 405, { success: false, message: 'Method not allowed' });
  }
  try {
    const body = await readJsonBody(req);
    if (body?.action === 'lookup') {
      const data = await findTechnicianRecords(body);
      return sendJson(res, 200, { success: true, data });
    }
    if (body?.action === 'save') {
      const data = await saveTechnicianRecords(body);
      return sendJson(res, 200, { success: true, data });
    }
    return sendJson(res, 400, { success: false, message: 'Invalid action' });
  } catch (error) {
    if (error.statusCode === 400 || error instanceof SyntaxError) {
      return sendJson(res, 400, { success: false, message: error.message });
    }
    console.error('[technician-records]', error);
    return sendJson(res, 500, { success: false, message: '기술자 내역을 처리하지 못했습니다.' });
  }
};
