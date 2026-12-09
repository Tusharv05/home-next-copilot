const API_BASE = '/api';
const SESSION_STORAGE_KEY = 'homenext_session_id';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getSessionId() {
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && UUID_REGEX.test(existing)) return existing;
    const fresh = generateUuid();
    window.localStorage.setItem(SESSION_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return generateUuid();
  }
}

async function request(path, options = {}) {
  const sessionId = getSessionId();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'x-session-id': sessionId,
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data;
}

export const api = {
  getState: () => request('/state'),
  getReviewerState: () => request('/reviewer'),
  createPassport: (payload) =>
    request('/passports', { method: 'POST', body: JSON.stringify(payload) }),
  togglePassportReminder: (id, enabled) =>
    request(`/passports/${encodeURIComponent(id)}/reminder`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled })
    }),
  togglePill: (itemKey) =>
    request('/pills/toggle', { method: 'POST', body: JSON.stringify({ itemKey }) }),
  answerQuestion: (payload) =>
    request('/questions/answer', { method: 'POST', body: JSON.stringify(payload) }),
  nudgeFeedback: (payload) =>
    request('/nudge/feedback', { method: 'POST', body: JSON.stringify(payload) }),
  saveProfile: (payload) =>
    request('/profile', { method: 'PUT', body: JSON.stringify(payload) }),
  logSalon: (action) =>
    request('/salon', { method: 'POST', body: JSON.stringify({ action }) }),
  runAgent: () => request('/agent/run', { method: 'POST' }),
  reviewerAction: (payload) =>
    request('/reviewer', { method: 'POST', body: JSON.stringify(payload) })
};
