# Connecting the dashboard to SQL Server

Two steps. Step 1 works with Anaconda only. Step 2 is the FastAPI backend, which serves the same data over HTTP.
Both read SQL Server with **your Windows login**, so no password is stored anywhere. Both only run `SELECT`s.

| File | What it is |
|---|---|
| `scripts/db_settings.py` | **The only file you fill in:** server, database, view names, `DATA_SOURCE` switch |
| `scripts/test_db_connection.py` | Checks the connection and every column name, step by step. Changes nothing |
| `scripts/db_connection.py` | Opens the read-only connection (used by everything else) |
| `scripts/build_onerm_data.py` | Rebuilds the One RM data files from Excel **or** SQL Server |
| `sql/onerm_view_template.sql` | The view the database team creates: the exact column names the dashboard needs |
| `backend/app/` | FastAPI backend (step 2) |
| `frontend/src/lib/api.ts` | React connector to the API: `useApiData('/api/...')` (step 2) |

Only **One RM Analytics** is connected for now. The Mortgage, Personal Loan and WCL pages still read their Excel files.

---

## Step 1: rebuild the dashboard data from SQL Server (Anaconda only)

Run these in **Anaconda Prompt**, inside the `my-app/backend` folder.

**1. Check the tools** (all three come with Anaconda):
```
python -c "import pyodbc, pandas, openpyxl; print('ok')"
```

**2. Ask the database owner for:** the server name, the database name, and a view with the columns listed in
`sql/onerm_view_template.sql` (they can use the file as is and just fill in the `FROM` part).
Your Windows account needs **read (SELECT) access** to that view.

**3. Fill in `scripts/db_settings.py`:** `SERVER`, `DATABASE`, `ONERM_VIEW`. Leave the rest as it is.

**4. Test:**
```
python scripts/test_db_connection.py
```
It goes through 7 checks (library, ODBC driver, settings, login, view, columns, optional views) and says what to
fix. Run it again until it ends with `RESULT: all good`.

**5. Switch and rebuild:** in `db_settings.py` set `DATA_SOURCE = 'database'`, then:
```
python scripts/build_onerm_data.py
```
The files in `frontend/src/features/onerm/data/` (`rmRegionData.ts`, `rmErData.ts`, `rmSampleData.ts`) and `frontend/public/er-sheets/` are rebuilt from
SQL Server. Refresh the dashboard to see the new numbers. Run this command again whenever you want fresher data.

To go back to the dummy Excel: set `DATA_SOURCE = 'excel'` and run the same command.
To try the database once without changing the setting: `python scripts/build_onerm_data.py --source database`.

> **Real customer data.** Once built from SQL Server, `frontend/src/features/onerm/data/rmSampleData.ts` and `frontend/public/er-sheets/` contain real
> account numbers and customer names. Keep the project on the work laptop / internal systems only: don't zip,
> email, upload or commit it anywhere outside the bank. Switch back to `'excel'` before sharing the prototype.

---

## Step 2: FastAPI backend

The API serves the same data over HTTP, so the dashboard can read it live instead of from rebuilt files.
It calls the same `build_payloads()` as step 1, so both always give the same numbers.

**1. Install** (once, inside `my-app/backend`):
```
pip install -r requirements.txt
```
(ask IT first if installs need approval)

**2. Start it** (inside `my-app/backend`, or `npm run api` inside `my-app/frontend`):
```
python -m uvicorn app.main:app --port 8000 --reload
```
Open http://localhost:8000/api/health in the browser. `onerm.dataSource` shows which source it reads (`excel` or `database`).
All endpoints, with a "Try it out" button: http://localhost:8000/docs

| Endpoint | Returns (same as) |
|---|---|
| `GET /api/health` | is the API up, which source, when it last read the data |
| `GET /api/onerm/regions` | `ONERM` in `rmRegionData.ts` |
| `GET /api/onerm/er` | the `ER_*` values in `rmErData.ts` |
| `GET /api/onerm/accounts?region=Jakarta` | `SAMPLE_META` + `SAMPLE_ROWS` in `rmSampleData.ts` (region optional) |
| `POST /api/onerm/refresh` | read Excel / SQL Server again now |

The API keeps the data in memory for 10 minutes (`ONERM_CACHE_SECONDS`), so it doesn't query SQL Server on every click.

**3. Connecting React to it:** `frontend/vite.config.ts` forwards `/api/...` from localhost:3000 to localhost:8000, so with
`npm run dev` running the dashboard can call the API with `useApiData('/api/onerm/regions')` (`frontend/src/lib/api.ts`).
**The One RM pages don't use it yet**: they still import the generated files. Switching a page means loading its data with
`useApiData` instead of importing the file (the KPR, WCL and ER pages already work this way with `/api/v1/...`).

**4. Before it runs on a server (TADA team):** set `CORS_ALLOWED_ORIGINS` if the dashboard is served from another address,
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
| `MISSING in ... : [...]` | The view lacks those column names: compare with `sql/onerm_view_template.sql` |
| `Fill in SERVER, DATABASE ...` | `db_settings.py` still has the `<TODO ...>` placeholders |
