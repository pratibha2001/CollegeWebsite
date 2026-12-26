const TOKEN_KEY = 'token';
const USER_KEY = 'user';

export const getToken = () => localStorage.getItem(TOKEN_KEY);

export function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user ?? {}));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event('session-cleared'));
}

// Read the JWT payload (no verification; the server does that) to get roles and expiry.
export function tokenClaims(token = getToken()) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(escape(atob(part))));
  } catch {
    return null;
  }
}

export function loadSession() {
  const token = getToken();
  const claims = token && tokenClaims(token);
  if (!claims || (claims.exp && claims.exp * 1000 < Date.now())) {
    if (token) clearSession();
    return null;
  }
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(USER_KEY)) ?? {}; } catch { /* ignore */ }
  return {
    id: Number(claims.sub ?? saved.id),
    fullName: saved.fullName ?? saved.FullName ?? '',
    roles: claims.roles ?? saved.roles ?? [],
  };
}

function messageFrom(data, status) {
  if (data?.error && Array.isArray(data.missing)) return `${data.error}: ${data.missing.join(', ')}`;
  if (data?.error) return data.error;
  if (Array.isArray(data?.errors)) return data.errors.join(', ');
  if (status === 403) return 'You do not have permission for this.';
  if (status === 404) return 'Not found.';
  return `Request failed (${status})`;
}

// api('/admission/programmes') -> GET /api/admission/programmes
// api(path, { method, body })  -> JSON body
// api(path, { method, form })  -> FormData body (file uploads)
export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }

  if (res.status === 401 && token) clearSession();
  if (!res.ok) {
    const err = new Error(messageFrom(data, res.status));
    err.status = res.status;
    throw err;
  }
  return data;
}

// Read a field whether the backend sent PascalCase or camelCase.
export function pick(obj, ...names) {
  if (!obj) return undefined;
  for (const n of names) {
    if (obj[n] !== undefined && obj[n] !== null) return obj[n];
    const other = n[0] === n[0].toUpperCase() ? n[0].toLowerCase() + n.slice(1) : n[0].toUpperCase() + n.slice(1);
    if (obj[other] !== undefined && obj[other] !== null) return obj[other];
  }
  return undefined;
}

// Some list endpoints return an array, others { results: [...] } or { rows: [...] }.
export function asList(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  for (const k of ['results', 'rows', 'items', 'data', 'entries', 'list']) {
    if (Array.isArray(data[k])) return data[k];
  }
  const firstArray = Object.values(data).find(Array.isArray);
  return firstArray ?? [];
}
