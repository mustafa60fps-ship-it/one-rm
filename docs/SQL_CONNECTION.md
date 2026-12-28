# Connecting the dashboard to SQL Server

**One RM Analytics** and **Mortgage** (KPR audit, collection, slide view, bulletin) read SQL Server and ship **without
data**: until it is connected, their pages say so. Personal Loan, WCL and the ER Dashboard still show dummy data.
SQL Server is read with **your Windows login**, so no password is stored anywhere, and only with `SELECT`s.

| | One RM Analytics | Mortgage |
|---|---|---|
| View template | `backend/sql/onerm_view_template.sql` | `backend/sql/mortgage_view_template.sql` |
| View name goes in | `ONERM_VIEW` in `backend/scripts/db_settings.py` | `MORTGAGE_VIEW` in the same file |
| How the pages get it | `build_onerm_data.py` writes the data files, then build the frontend | live, through the API |
| Switch | `DATA_SOURCE` in `db_settings.py` (`database`) | `DATA_SOURCE` in `backend/.env` (`sqlserver`) |

A failed read never falls back to Excel or dummy data; the message is shown instead.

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

**5. One RM: build its data files** (again whenever you want fresher data), then the frontend:
```
python scripts/build_onerm_data.py
cd ../frontend
npm run build
```
Mortgage needs no build: start the API (step 2).

> **Real customer data.** Once built from SQL Server, `frontend/src/features/onerm/data/rmSampleData.ts` **and the website
> in `frontend/build/`** contain real account numbers and customer names, readable by anyone who can open the site.
> Restrict access to the site, and don't zip, email, upload or commit these files anywhere outside the bank. In a git
> clone on the server, run this once so the filled files can't be committed by accident:
> `git update-index --skip-worktree frontend/src/features/onerm/data/rmRegionData.ts frontend/src/features/onerm/data/rmErData.ts frontend/src/features/onerm/data/rmSampleData.ts`

---

## Step 2: FastAPI backend

The API serves the same data over HTTP, so the dashboard can read it live instead of from rebuilt files.
It calls the same `build_payloads()` as step 1, so both always give the same numbers.

**1. Start it** (inside `backend`, or `npm run api` inside `frontend`):
```
python -m uvicorn app.main:app --port 8000 --reload
```
Open http://localhost:8000/api/health in the browser. `dataSource` is the Mortgage source, `onerm.dataSource` the One RM source.
All endpoints, with a "Try it out" button: http://localhost:8000/docs

| Endpoint | Returns (same as) |
|---|---|
| `GET /api/health` | is the API up, which source, when it last read the data |
| `GET /api/onerm/regions` | `ONERM` in `rmRegionData.ts` |
| `GET /api/onerm/er` | the `ER_*` values in `rmErData.ts` |
| `GET /api/onerm/accounts?region=Jakarta` | `SAMPLE_META` + `SAMPLE_ROWS` in `rmSampleData.ts` (region optional) |
| `POST /api/onerm/refresh` | read Excel / SQL Server again now |

The API keeps the data in memory for 10 minutes (`ONERM_CACHE_SECONDS`), so it doesn't query SQL Server on every click.

**2. Connecting React to it:** `frontend/vite.config.ts` forwards `/api/...` from localhost:3000 to localhost:8000, so with
`npm run dev` running the dashboard can call the API with `useApiData('/api/onerm/regions')` (`frontend/src/lib/api.ts`).
**The One RM pages don't use it yet**: they still import the generated files. Switching a page means loading its data with
`useApiData` instead of importing the file (the KPR, WCL and ER pages already work this way with `/api/v1/...`).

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
