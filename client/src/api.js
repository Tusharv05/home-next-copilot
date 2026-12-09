const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'X-Session-Key': 'default_aarav',
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getState: () => request('/state'),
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
