// Connector to the Django API in backend/ (step 2 of the SQL Server plan; see docs/SQL_CONNECTION.md).
//
// Today the dashboard reads the generated files (src/rmRegionData.js, rmErData.js, rmSampleData.js, kprData.js), which
// scripts/build_onerm_data.py and build_kpr_data.py rebuild from SQL Server. Nothing imports this file yet.
//
// Each endpoint returns exactly the same data as its file, so moving a page to the API means loading
// with these functions instead of importing the file:
//   rmRegionData.js -> getOneRmRegions()     rmErData.js -> getOneRmEr()     rmSampleData.js -> getOneRmAccounts()
//   kprData.js -> getMortgage()
//
// Locally: start the API (python backend/manage.py runserver 8000) and the dashboard (npm start);
// the "proxy" line in package.json forwards /api/... from localhost:3000 to localhost:8000.
// On a server, set REACT_APP_API_BASE to the API's address before npm run build.

export const API_BASE = process.env.REACT_APP_API_BASE || '/api';

async function get(path) {
  const res = await fetch(`${API_BASE}${path}`, { headers: { Accept: 'application/json' } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // The API sends { error, detail } when SQL Server could not be read
    throw new Error(body.detail ? `${body.error}: ${body.detail}` : `API ${res.status} on ${path}`);
  }
  return body;
}

/** { ok, dataSource: 'excel' | 'database', loaded, source, rows, loadedAt, mortgage: { loaded, ... } } */
export const getHealth = () => get('/health');

/** Same as ONERM in rmRegionData.js */
export const getOneRmRegions = () => get('/onerm/regions');

/** { ER_SOURCE, ER_AUDIT_PERIOD, ER_LIST, ER_PRODUCTS, ER_BRANCHES, ER_POTENTIAL } as in rmErData.js */
export const getOneRmEr = () => get('/onerm/er');

/** { SAMPLE_META, SAMPLE_ROWS } as in rmSampleData.js; region = one Area only (smaller download) */
export const getOneRmAccounts = (region) =>
  get(`/onerm/accounts${region && region !== 'All areas' ? `?region=${encodeURIComponent(region)}` : ''}`);

/** Same as kprData.js */
export const getMortgage = () => get('/mortgage');
