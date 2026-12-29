# Connecting the dashboard to SQL Server

**One RM Analytics** and **Mortgage** (KPR audit, collection, slide view, bulletin) read SQL Server live through the API
and ship **without data**. When SQL Server or the API cannot be read, the pages show the reason, never stored, sample or
Excel data. SQL Server is read with **your Windows login**, so no password is stored anywhere, and only with `SELECT`s.

| | One RM Analytics | Mortgage |
|---|---|---|
| View template | `backend/sql/onerm_view_template.sql` | `backend/sql/mortgage_view_template.sql` |
| View name goes in | `ONERM_VIEW` in `backend/scripts/db_settings.py` | `MORTGAGE_VIEW` in the same file |
| Calculated by | `backend/scripts/build_onerm_data.py` | `backend/app/mortgage/` |

**Not connected yet:** the ER Dashboard, Personal Loan and Wealth Credit Line say "Not Connected Yet" and hold no figures.
Their page layouts are ready (`ErDashboard.tsx`, `MortgagePages.tsx`, `WclPage.tsx`) and call `/api/v1/er/dashboard/`,
`/api/v1/pl/dashboard/` and `/api/v1/wcl/dashboard/`. To connect one: add that endpoint to `backend/app/`, then delete its line
in `NOT_CONNECTED` in `frontend/src/app/App.tsx`. The `development` branch shows the shape each page expects (made-up figures):
`frontend/src/features/er/data/erData.ts`, `mortgage/data/sampleData.ts` (plus `npl`, `asOf` and `source`), `wcl/data/wclData.ts`.

| Other files | |
|---|---|
| `backend/scripts/test_db_connection.py` | Checks the connection and every column name, step by step. Changes nothing |
| `backend/scripts/db_connection.py` | Opens the read-only connection (used by everything else) |
| `backend/app/` | FastAPI backend (step 2) |
| `frontend/src/lib/api.ts` | React connector to the API: `useApiData('/api/...')` |

---

## Step 1: connect

Run these in **Anaconda Prompt**, inside the `backend` folder.

**1. Install** (once; ask IT first if installs need approval):
```
pip install -r requirements.txt
```

**2. Ask the database owner for:** the server name, the database name, and the two views from the templates in
`backend/sql/` (they fill in the `FROM` part). The Windows account that runs this needs **SELECT** on both.

**3. Fill in `scripts/db_settings.py`:** `SERVER`, `DATABASE`, `ONERM_VIEW`, `MORTGAGE_VIEW`. Leave the rest as it is.
Each module can be connected on its own.

**4. Test:**
```
python scripts/test_db_connection.py
```
It says what to fix. Run it again until it ends with `RESULT: all good`.

**5. Compare the One RM totals with the database** (optional; prints them, writes nothing):
```
python scripts/build_onerm_data.py
```

> **Real customer data.** The API returns real figures, account numbers and customer names to anyone who can reach it.
> Restrict access to it and to the website.

---

## Step 2: FastAPI backend

The pages read this API, so it must be running wherever the dashboard is used.

**1. Start it** (inside `backend`, or `npm run api` inside `frontend`):
```
python -m uvicorn app.main:app --port 8000 --reload
```
Open http://localhost:8000/api/health in the browser to see that it is up.
All endpoints, with a "Try it out" button: http://localhost:8000/docs

| Endpoint | Returns |
|---|---|
| `GET /api/health` | is the API up, when it last read One RM |
| `GET /api/onerm/regions` | region list and dashboard figures |
| `GET /api/onerm/er` | ER list, results per branch |
| `GET /api/onerm/accounts?region=Jakarta` | account rows (region optional) |
| `POST /api/onerm/refresh` | read One RM from SQL Server again now |
| `GET /api/v1/...` | Mortgage figures, see `backend/README.md` |

The API keeps the data in memory for 10 minutes (`ONERM_CACHE_SECONDS`), so it doesn't query SQL Server on every click.

**2. Connecting React to it:** `frontend/vite.config.ts` forwards `/api/...` from localhost:3000 to localhost:8000 when
`npm run dev` is running. On a server, send `/api` to the API in the web server, or set `VITE_API_BASE_URL` before
`npm run build`.

**3. Before it runs on a server (TADA team):** set `CORS_ALLOWED_ORIGINS` if the dashboard is served from another address,
and **add sign-in**: the accounts endpoint returns customer-level rows. See `backend/.env.example` and the notes at the top
of `backend/app/core/config.py`.

---

## When something goes wrong

| Message | What to do |
|---|---|
| `No module named 'pyodbc'` | `conda install pyodbc` (with IT approval) |
| `No SQL Server ODBC driver found` | Ask IT for "ODBC Driver 18 for SQL Server" |
| `Login failed for user ...` | Your Windows account has no access: ask the database owner for SELECT on the view |
| Certificate / SSL error | Ask the DBA. Only if they agree, set `TRUST_SERVER_CERTIFICATE = True` |
| Timeout / server not found | Wrong server name, or not on the office network / VPN |
| `MISSING in ... : [...]` | The view lacks those column names: compare with the templates in `backend/sql/` |
| `Fill in SERVER, DATABASE ...` | `db_settings.py` still has the `<TODO ...>` placeholders |
