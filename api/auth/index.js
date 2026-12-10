const { sendJson, allowMethods, readJsonBody } = require('../_lib/http');
const {
  SESSION_TTL_MS,
  createSession,
  invalidateSession,
  getSessionFromRequest,
  setSessionCookie,
  clearSessionCookie,
  authenticateUser,
} = require('../_lib/auth-store');
const { recordPresence, listOnlineUsers } = require('../_lib/presence-service');
const { recordAuthEvent, getHistory } = require('../_lib/auth-history-service');

function getAction(req) {
  const url = new URL(req.url, 'http://localhost');
  return String(url.searchParams.get('action') || '').trim().toLowerCase();
}

module.exports = async function handler(req, res) {
  const action = getAction(req);
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET' && action === 'history') {
    const session = getSessionFromRequest(req);
    if (!session) return sendJson(res, 401, { success: false, message: '로그인이 필요합니다.' });
    if (session.user.role !== 'admin') return sendJson(res, 403, { success: false, message: '관리자만 이용 내역을 볼 수 있습니다.' });
    const params = new URL(req.url, 'http://localhost').searchParams;
    const page = Number(params.get('page') || 1);
    const userId = String(params.get('userId') || '').trim();
    if (!Number.isSafeInteger(page) || page < 1 || page > 1_000_000 || userId.length > 200) {
      return sendJson(res, 400, { success: false, message: '조회 조건이 올바르지 않습니다.' });
    }
    try {
      return sendJson(res, 200, { success: true, ...await getHistory({ page, userId }) });
    } catch (error) {
      console.error('[api/auth:history] failed:', error);
      return sendJson(res, 500, { success: false, message: '이용 내역을 불러오지 못했습니다.' });
    }
  }

  if ((req.method === 'POST' && action === 'heartbeat')
    || (req.method === 'GET' && action === 'online-users')) {
    const session = getSessionFromRequest(req);
    if (!session) return sendJson(res, 401, { success: false, message: '로그인이 필요합니다.' });
    if (action === 'heartbeat') {
      recordPresence(session.sessionId);
      return sendJson(res, 200, { success: true });
    }
    if (session.user.role !== 'admin') {
      return sendJson(res, 403, { success: false, message: '관리자만 접속자 목록을 볼 수 있습니다.' });
    }
    return sendJson(res, 200, { success: true, ...listOnlineUsers() });
  }

  if (req.method === 'GET') {
    if (action === 'session' || !action) {
      const session = getSessionFromRequest(req);
      if (!session) {
        return sendJson(res, 200, {
          success: true,
          authenticated: false,
          sessionTtlMs: SESSION_TTL_MS,
        });
      }
      return sendJson(res, 200, {
        success: true,
        authenticated: true,
        user: session.user || null,
        sessionExpiresAt: session.expiresAt,
        sessionTtlMs: SESSION_TTL_MS,
      });
    }

    allowMethods(res, ['GET', 'POST']);
    return sendJson(res, 400, { success: false, message: 'Invalid action' });
  }

  if (req.method === 'POST') {
    if (action === 'login') {
      try {
        const body = await readJsonBody(req);
        const id = body?.id;
        const password = body?.password;
        const result = await authenticateUser(id, password);
        if (!result.success) {
          return sendJson(res, 401, { success: false, message: '아이디 또는 비밀번호가 올바르지 않습니다.' });
        }

        const session = createSession(result.user);
        try {
          await recordAuthEvent('login', result.user);
        } catch (error) {
          invalidateSession(session.sessionId);
          console.error('[api/auth:history] login recording failed:', error);
          return sendJson(res, 500, { success: false, message: '로그인 기록을 저장하지 못했습니다. 다시 시도해 주세요.' });
        }
        setSessionCookie(res, session.sessionId, session.maxAgeMs);
        return sendJson(res, 200, {
          success: true,
          authenticated: true,
          user: result.user,
          sessionExpiresAt: Date.now() + session.maxAgeMs,
          sessionTtlMs: SESSION_TTL_MS,
        });
      } catch (error) {
        console.error('[api/auth:login] failed:', error);
        return sendJson(res, 500, { success: false, message: error?.message || 'Login failed' });
      }
    }

    if (action === 'logout') {
      const session = getSessionFromRequest(req);
      if (session) {
        invalidateSession(session.sessionId);
      }
      clearSessionCookie(res);
      if (session) {
        try {
          await recordAuthEvent('logout', session.user);
        } catch (error) {
          console.error('[api/auth:history] logout recording failed:', error);
          return sendJson(res, 500, { success: false, authenticated: false, message: '로그아웃했지만 이용 내역을 저장하지 못했습니다.' });
        }
      }
      return sendJson(res, 200, { success: true, authenticated: false });
    }

    allowMethods(res, ['GET', 'POST']);
    return sendJson(res, 400, { success: false, message: 'Invalid action' });
  }

  allowMethods(res, ['GET', 'POST']);
  return sendJson(res, 405, { success: false, message: 'Method not allowed' });
};
