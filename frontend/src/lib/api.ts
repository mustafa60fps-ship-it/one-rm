// Shared API client & React hook for the FastAPI backend (responses are cached per URL for the session).
import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '../config/env';

const CACHE = new Map<string, unknown>();

export async function fetchApiJson<T = unknown>(
  path: string,
  { force = false, signal }: { force?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  if (!force && CACHE.has(url)) return CACHE.get(url) as T;
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal });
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
  const data = (await res.json()) as T;
  CACHE.set(url, data);
  return data;
}

export interface ApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

// Payloads are typed `any` by default: they are built by backend/app/*/analytics.py.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useApiData<T = any>(path: string | null): ApiState<T> {
  const key = path ? `${API_BASE_URL}${path}` : null;
  const [data, setData] = useState<T | null>(() => (key ? ((CACHE.get(key) as T) ?? null) : null));
  const [loading, setLoading] = useState(() => Boolean(key && !CACHE.has(key)));
  const [error, setError] = useState<string | null>(null);
  const [reloadSeq, setReloadSeq] = useState(0);

  const reload = useCallback(() => {
    if (key) CACHE.delete(key);
    setReloadSeq((n) => n + 1);
  }, [key]);

  useEffect(() => {
    if (!path || !key) return undefined;
    if (reloadSeq === 0 && CACHE.has(key)) {
      setData(CACHE.get(key) as T);
      setLoading(false);
      setError(null);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchApiJson<T>(path, { force: reloadSeq > 0, signal: controller.signal })
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch((err: Error) => {
        if (err.name === 'AbortError') return;
        setError(err.message || 'Failed to connect to the API');
        setLoading(false);
      });

    return () => controller.abort();
  }, [path, key, reloadSeq]);

  return { data, loading, error, reload };
}
