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

// Connector to the Django API in backend/ (step 2 of the SQL Server plan; see docs/SQL_CONNECTION.md).
//
// Today the dashboard reads the generated files (src/rmRegionData.js, rmErData.js, rmSampleData.js), which
// scripts/build_onerm_data.py rebuilds from Excel or SQL Server. Nothing imports this file yet.
//
// Each endpoint returns exactly the same data as its file, so moving a page to the API means loading
// with these functions instead of importing the file:
//   rmRegionData.js -> getOneRmRegions()     rmErData.js -> getOneRmEr()     rmSampleData.js -> getOneRmAccounts()
//
// Locally: start the API (python backend/manage.py runserver 8000) and the dashboard (npm start);
// the "proxy" line in package.json forwards /api/... from localhost:3000 to localhost:8000.
// On a server, set REACT_APP_API_BASE to the API's address before npm run build.

export const API_BASE = process.env.REACT_APP_API_BASE || '/api';

async function get(path) {
  const res = await fetch(`${API_BASE}${path}`, { headers: { Accept: 'application/json' } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // The API sends { error, detail } when Excel / SQL Server could not be read
    throw new Error(body.detail ? `${body.error}: ${body.detail}` : `API ${res.status} on ${path}`);
  }
  return body;
}

/** { ok, dataSource: 'excel' | 'database', loaded, source, rows, loadedAt } */
export const getHealth = () => get('/health');

/** Same as ONERM in rmRegionData.js */
export const getOneRmRegions = () => get('/onerm/regions');

/** { ER_SOURCE, ER_AUDIT_PERIOD, ER_LIST, ER_PRODUCTS, ER_BRANCHES, ER_POTENTIAL } as in rmErData.js */
export const getOneRmEr = () => get('/onerm/er');

/** { SAMPLE_META, SAMPLE_ROWS } as in rmSampleData.js; region = one Area only (smaller download) */
export const getOneRmAccounts = (region) =>
  get(`/onerm/accounts${region && region !== 'All areas' ? `?region=${encodeURIComponent(region)}` : ''}`);
