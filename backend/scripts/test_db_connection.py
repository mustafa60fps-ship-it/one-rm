"""
Checks the SQL Server connection step by step, before any dashboard file is rebuilt. Read-only: it only runs SELECTs.

    python scripts/test_db_connection.py

Each step prints OK or what to fix. Nothing in the frontend is changed.
"""
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1])]   # scripts/, backend/
import db_settings as S  # noqa: E402

RULE_COLUMNS = ['Result column', 'Rule used (assumptions marked)', 'Rows tested', 'ALERT count']


def step(n, text):
    print(f'\n[{n}] {text}')


def compare(label, have, need):
    missing = [c for c in need if c not in have]
    extra = [c for c in have if c not in need]
    if missing:
        print(f'    MISSING in {label} ({len(missing)}): {missing}')
        print('    -> the view must use exactly these column names (see the templates in sql/)')
    else:
        print(f'    OK: all {len(need)} columns the dashboard needs are there')
    if extra:
        print(f'    (extra columns, ignored: {len(extra)})')
    return not missing


def main():
    ok = True
    step(1, 'pyodbc (the Python library that talks to SQL Server)')
    try:
        import pyodbc
        print(f'    OK: pyodbc {pyodbc.version}')
    except ImportError:
        print('    NOT FOUND. In Anaconda Prompt:  conda install pyodbc   (ask IT first if installs need approval)')
        return 1

    import db_connection as D
    # the column lists come from the code that reads the views, so they never disagree
    from app.mortgage.loader import RAW_COLUMNS
    from build_onerm_data import ONERM_COLUMNS
    views = [('One RM', 'ONERM_VIEW', ONERM_COLUMNS), ('Mortgage', 'MORTGAGE_VIEW', RAW_COLUMNS)]

    step(2, 'ODBC driver on this laptop')
    drivers = D.installed_drivers()
    print('    Installed SQL Server drivers:', drivers or 'none')
    if not drivers:
        print('    -> ask IT to install "ODBC Driver 18 for SQL Server"')
        return 1
    print(f'    Will use: {D.pick_driver()}')

    step(3, 'Settings in scripts/db_settings.py')
    ready = []
    for v in views:
        try:
            D.check_settings(v[1])
            ready.append(v)
        except SystemExit as e:
            print(f'    {v[0]}: {e}')
            ok = False
    if not ready:
        return 1
    print(f'    SERVER={S.SERVER}  DATABASE={S.DATABASE}')
    print(f'    ONERM_VIEW={S.ONERM_VIEW}  MORTGAGE_VIEW={S.MORTGAGE_VIEW}  ALERT_RULES_VIEW={S.ALERT_RULES_VIEW}')

    step(4, 'Connect with your Windows login')
    try:
        conn = D.connect(ready[0][1])
    except Exception as e:  # noqa: BLE001  (show the driver's message as it is)
        print(f'    FAILED: {e}')
        msg = str(e).lower()
        if 'certificate' in msg:
            print('    -> certificate not trusted. Ask the DBA; only then set TRUST_SERVER_CERTIFICATE = True')
        elif 'login failed' in msg:
            print('    -> your Windows account has no access to this database. Ask the database owner for read access.')
        elif 'timeout' in msg or 'not found' in msg or 'network' in msg:
            print('    -> server name wrong or not reachable from this laptop (VPN / office network?)')
        return 1
    cur = conn.cursor()
    who, db = cur.execute('SELECT SUSER_SNAME(), DB_NAME()').fetchone()
    print(f'    OK: connected as {who} to {db}')

    for label, setting, need in ready:
        view = getattr(S, setting)
        step(5, f'{label} view {view}')
        try:
            ok &= compare(view, list(D.read_view(conn, view, top=5).columns), need)
            n = cur.execute(f'SELECT COUNT(*) FROM {view}').fetchone()[0]
            print(f'    Rows: {n:,}')
            ok &= n > 0
        except Exception as e:  # noqa: BLE001
            print(f'    FAILED: {e}')
            ok = False

    for n_, label, view, need in [(6, 'ER rule text (ALERT_RULES_VIEW)', S.ALERT_RULES_VIEW, RULE_COLUMNS)]:
        step(n_, f'Optional: {label}' + (f' {view}' if view else ''))
        if not view:
            print('    Not set: ER rule text will not be shown')
            continue
        try:
            ok &= compare(view, list(D.read_view(conn, view, top=5).columns), need)
        except Exception as e:  # noqa: BLE001
            print(f'    FAILED: {e}')
            ok = False
    conn.close()

    print('\nRESULT:', 'all good. Now run build_onerm_data.py (One RM) and start the API (Mortgage)'
          if ok else 'fix the items above, then run this test again')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
