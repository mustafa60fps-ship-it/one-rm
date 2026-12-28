# Connecting the dashboard to SQL Server

Two steps. Step 1 works with Anaconda only. Step 2 is the Django API for later, when the TADA team takes it over.
Both read SQL Server with **your Windows login**, so no password is stored anywhere. Both only run `SELECT`s.

| File | What it is |
|---|---|
| `scripts/db_settings.py` | **The only file you fill in:** server, database, view names |
| `scripts/test_db_connection.py` | Checks the connection and every column name, step by step. Changes nothing |
| `scripts/db_connection.py` | Opens the read-only connection (used by everything else) |
| `scripts/build_onerm_data.py` | Rebuilds the One RM Analytics data files |
| `scripts/build_kpr_data.py`, `build_rm_data.py` | Rebuild the Mortgage data files |
| `sql/onerm_view_template.sql`, `sql/mortgage_view_template.sql` | The views the database team creates: the exact column names needed |
| `backend/` | Django API (step 2) |
| `src/api.js` | React connector to the API (step 2) |

**One RM Analytics** and **Mortgage** read SQL Server and ship without data: their pages say "No data yet" until step 1
is done. The Personal Loan, WCL and ER Dashboard pages still show dummy data.

---

## Step 1: build the dashboard data from SQL Server

Run these in **Anaconda Prompt**, inside the project folder.

**1. Check the tools** (all three come with Anaconda):
```
python -c "import pyodbc, pandas, openpyxl; print('ok')"
```

**2. Ask the database owner for:** the server name, the database name, and two views with the columns listed in
`sql/onerm_view_template.sql` and `sql/mortgage_view_template.sql` (they fill in the `FROM` part).
Your Windows account needs **read (SELECT) access** to both.

**3. Fill in `scripts/db_settings.py`:** `SERVER`, `DATABASE`, `ONERM_VIEW`, `MORTGAGE_VIEW`. Leave the rest as it is.
Each page can be connected on its own; the other one keeps saying "No data yet".

**4. Test:**
```
python scripts/test_db_connection.py
```
It says what to fix. Run it again until it ends with `RESULT: all good`.

**5. Build:**
```
python scripts/build_onerm_data.py
python scripts/build_kpr_data.py
python scripts/build_rm_data.py
npm run build
```
This fills `rmRegionData.js`, `rmErData.js`, `rmSampleData.js`, `kprData.js` and `rmPerfData.js` in `src/`, then makes the
website in `build/`. (With `npm start` instead of a server, skip `npm run build` and refresh the page.) Run the commands
again whenever you want fresher data. If a read fails, nothing falls back to Excel or dummy data.

An Excel file with the same column names can still be used, for that run only:
`python scripts/build_kpr_data.py --source excel "data/File.xlsx"`.

> **Real customer data.** Once built from SQL Server, `src/rmSampleData.js` **and the website in `build/`** contain real
> account numbers and customer names, readable by anyone who can open the site. Restrict access to the site, and don't
> zip, email, upload or commit these files anywhere outside the bank. In a git clone on the server, run this once so
> the filled files can't be committed by accident:
> `git update-index --skip-worktree src/rmRegionData.js src/rmErData.js src/rmSampleData.js src/kprData.js src/rmPerfData.js`

---

## Step 2: Django API (for later)

The API serves the same data over HTTP, so the dashboard can read it live instead of from rebuilt files.
It uses the same calculations as step 1, so both always give the same numbers.

**1. Check Django:**
```
python -c "import django; print(django.get_version())"
```
If it says *No module named 'django'*: `conda install django` (ask IT first if installs need approval).

**2. Start it:**
```
python backend/manage.py runserver 8000
```
Open http://localhost:8000/api/health in the browser. It shows which source it reads and what is loaded.

| Endpoint | Returns (same as) |
|---|---|
| `GET /api/health` | is the API up, which source, when it last read the data |
| `GET /api/onerm/regions` | `ONERM` in `src/rmRegionData.js` |
| `GET /api/onerm/er` | the `ER_*` values in `src/rmErData.js` |
| `GET /api/onerm/accounts?region=Jakarta` | `SAMPLE_META` + `SAMPLE_ROWS` in `src/rmSampleData.js` (region optional) |
| `GET /api/mortgage` | `kprData` in `src/kprData.js` |
| `POST /api/onerm/refresh`, `POST /api/mortgage/refresh` | read SQL Server again now |

The API keeps the data in memory for 10 minutes (`ONERM_CACHE_SECONDS`), so it doesn't query SQL Server on every click.

**3. Connecting React to it:** `package.json` has `"proxy": "http://localhost:8000"`, so with `npm start` running,
the dashboard can call `/api/...`. `src/api.js` has one function per endpoint. **The pages don't use it yet**:
switching a page means loading its data with these functions instead of importing the generated file. That's the
next development step, done together with the TADA team.

**4. Before it runs on a server (TADA team):** set the environment variables `CA_BACKEND_SECRET_KEY`,
`CA_BACKEND_DEBUG=0` and `CA_BACKEND_ALLOWED_HOSTS`, and **add sign-in**: the accounts endpoint returns
customer-level rows. See the notes at the top of `backend/ca_backend/settings.py`.

---

## When something goes wrong

| Message | What to do |
|---|---|
| `No module named 'pyodbc'` | `conda install pyodbc` (with IT approval) |
| `No SQL Server ODBC driver found` | Ask IT for "ODBC Driver 18 for SQL Server" |
| `Login failed for user ...` | Your Windows account has no access: ask the database owner for SELECT on the view |
| Certificate / SSL error | Ask the DBA. Only if they agree, set `TRUST_SERVER_CERTIFICATE = True` |
| Timeout / server not found | Wrong server name, or not on the office network / VPN |
| `MISSING in ... : [...]` | The view lacks those column names: compare with the templates in `sql/` |
| `... rows have an Area not listed in AREA_TO_REGION` | Add the listed area names to `AREA_TO_REGION` in `scripts/build_kpr_data.py` |
| `Fill in SERVER, DATABASE ...` | `db_settings.py` still has the `<TODO ...>` placeholders |
