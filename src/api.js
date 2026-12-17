// Shared API client & React hook for connecting to the Django backend.
import { useCallback, useEffect, useState } from 'react';

export const API_BASE_URL = (process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

const CACHE = new Map();

export async function fetchApiJson(path, { force = false, signal } = {}) {
  const url = `${API_BASE_URL}${path}`;
  if (!force && CACHE.has(url)) {
    return CACHE.get(url);
  }
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body && body.detail) detail = body.detail;
    } catch {
      // ignore JSON parse error
    }
    throw new Error(detail);
  }
  const data = await res.json();
  CACHE.set(url, data);
  return data;
}

export function useApiData(path) {
  const [data, setData] = useState(() => (path ? CACHE.get(`${API_BASE_URL}${path}`) ?? null : null));
  const [loading, setLoading] = useState(() => Boolean(path && !CACHE.has(`${API_BASE_URL}${path}`)));
  const [error, setError] = useState(null);
  const [reloadSeq, setReloadSeq] = useState(0);

  const reload = useCallback(() => {
    if (path) CACHE.delete(`${API_BASE_URL}${path}`);
    setReloadSeq((n) => n + 1);
  }, [path]);

  useEffect(() => {
    if (!path) return undefined;
    const url = `${API_BASE_URL}${path}`;
    if (reloadSeq === 0 && CACHE.has(url)) {
      setData(CACHE.get(url));
      setLoading(false);
      setError(null);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchApiJson(path, { force: reloadSeq > 0, signal: controller.signal })
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message || 'Failed to connect to Django API');
        setLoading(false);
      });

    return () => controller.abort();
  }, [path, reloadSeq]);

  return { data, loading, error, reload };
}
