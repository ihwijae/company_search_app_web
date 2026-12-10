const JSON_HEADERS = { 'Content-Type': 'application/json' };

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload?.message || `Request failed: ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

const authClient = {
  async heartbeat() {
    return requestJson('/api/auth?action=heartbeat', { method: 'POST' });
  },

  async getOnlineUsers() {
    return requestJson('/api/auth?action=online-users', { cache: 'no-store' });
  },

  async getAuthHistory({ userId = '', page = 1 } = {}) {
    const params = new URLSearchParams({ action: 'history', userId, page: String(page) });
    return requestJson(`/api/auth?${params}`, { cache: 'no-store' });
  },

  async getSession() {
    return requestJson('/api/auth?action=session');
  },

  async login({ id, password }) {
    return requestJson('/api/auth?action=login', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ id, password }),
    });
  },

  async logout() {
    return requestJson('/api/auth?action=logout', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });
  },
};

export default authClient;
