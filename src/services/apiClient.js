import { auth } from '../firebase/config';

export class ApiClientError extends Error {
  constructor(message, code = 'API_ERROR', status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const getCache = new Map();
const inFlightGets = new Map();

export function invalidateApiCache(prefix = '') {
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const key of getCache.keys()) {
    if (key.startsWith(prefix)) {
      getCache.delete(key);
    }
  }
}

function buildUrl(path, params) {
  let url = `/api${path}`;
  if (params) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const str = qs.toString();
    if (str) url += `?${str}`;
  }
  return url;
}

export async function apiRequest(path, { method = 'GET', body = null, params = null, cacheTtlMs = 0 } = {}) {
  const user = auth.currentUser;
  if (!user) {
    throw new ApiClientError('You must be signed in to perform this action.', 'UNAUTHORIZED', 401);
  }

  const upperMethod = method.toUpperCase();
  const url = buildUrl(path, params);

  if (upperMethod === 'GET' && cacheTtlMs > 0) {
    const cached = getCache.get(url);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }
  }

  if (upperMethod === 'GET' && inFlightGets.has(url)) {
    return inFlightGets.get(url);
  }

  const exec = async () => {
    const token = await user.getIdToken();
    const res = await fetch(url, {
      method: upperMethod,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      const message = json?.error?.message || `Request failed (${res.status})`;
      const code = json?.error?.code || 'API_ERROR';
      throw new ApiClientError(message, code, res.status);
    }

    if (upperMethod === 'GET') {
      if (cacheTtlMs > 0) {
        getCache.set(url, { data: json.data, expiresAt: Date.now() + cacheTtlMs });
      }
    } else {
      // Invalidate cached reads whenever a mutation succeeds
      invalidateApiCache();
    }

    return json.data;
  };

  if (upperMethod === 'GET') {
    const p = exec().finally(() => inFlightGets.delete(url));
    inFlightGets.set(url, p);
    return p;
  }

  return exec();
}
