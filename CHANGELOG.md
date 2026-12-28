# Changelog

## 2026-12-28: One RM Analytics and Mortgage move from Excel to SQL Server

These two modules now contain no data. They say "No data yet" until SQL Server is connected
(steps in `docs/SQL_CONNECTION.md`).

> **Branch `sql-source`: do not merge into `main` or `development` as is.** It is a snapshot of the local
> React + Django project. Those branches have since moved to FastAPI + Vite/TypeScript, and the local project never
> had the database-backed Mortgage backend from the repo (`backend/mortgage/`), so a merge would delete or undo that
> work. To bring these changes there, port them.

**Removed**
- The One RM and Mortgage Excel files, the numbers generated from them, and the ER download sheets.
- Hand-typed Mortgage figures. Where the source has no figure (roll rates, cure and PTP rates, recovery,
  the "Performance (slide view)" tab), the page says "Not in data".
- "Dummy data" labels on One RM and Mortgage bulletins and Excel exports.

**Added**
- Mortgage reads SQL Server: `MORTGAGE_VIEW` in `scripts/db_settings.py`, `sql/mortgage_view_template.sql`, and
  its own check in `scripts/test_db_connection.py`.
- API: `GET /api/mortgage` and `POST /api/mortgage/refresh`. The pages do not call the API yet.
- `scripts/test_sql_source.py` checks the SQL path without a server. `npm test` uses the made-up rows in `src/testData/`.

**Changed**
- SQL Server is the default source. A failed read stops with a message and never falls back to Excel.
  Excel still works for a single run with `--source excel "data/File.xlsx"`.
- ER sheets are not written from SQL data, because files in `public/` can be downloaded by anyone who can open the site.
- Mortgage regions without open accounts are left out, and unknown area names are listed when the build stops.

**Not changed:** Wealth Credit Line, Personal Loan and the ER Dashboard still use dummy data.

**Before using real data**
- Not yet tested against a real SQL Server.
- After a build, customer names and account numbers are inside the website files: restrict access to the site, and
  never commit the filled `src/*Data.js` files (see the note in `docs/SQL_CONNECTION.md`).
- The API has no sign-in yet.
- Mortgage by-year (vintage) charts cover 2020 to 2026 only.
