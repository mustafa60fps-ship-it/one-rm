"""
Checks the SQL Server connection step by step, before any dashboard file is rebuilt. Read-only: it only runs SELECTs.

    python scripts/test_db_connection.py

Each step prints OK or what to fix. Nothing in the frontend is changed.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import db_settings as S  # noqa: E402

ONERM_COLUMNS_FILE = Path(__file__).resolve().parent / 'build_onerm_data.py'
MAPPING_COLUMNS = ['Branch_Code', 'Branch_Name', 'City', 'Region']
RULE_COLUMNS = ['Result column', 'Rule used (assumptions marked)', 'Rows tested', 'ALERT count']


def step(n, text):
    print(f'\n[{n}] {text}')


def onerm_columns():
    # read the list from build_onerm_data.py so the two never disagree
    sys.argv = sys.argv[:1]
    import build_onerm_data as B
    return B.ONERM_COLUMNS


def compare(label, have, need):
    missing = [c for c in need if c not in have]
    extra = [c for c in have if c not in need]
    if missing:
        print(f'    MISSING in {label} ({len(missing)}): {missing}')
        print('    -> the view must use exactly these column names (see sql/onerm_view_template.sql)')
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

    step(2, 'ODBC driver on this laptop')
    drivers = D.installed_drivers()
    print('    Installed SQL Server drivers:', drivers or 'none')
    if not drivers:
        print('    -> ask IT to install "ODBC Driver 18 for SQL Server"')
        return 1
    print(f'    Will use: {D.pick_driver()}')

    step(3, 'Settings in scripts/db_settings.py')
    try:
        D.check_settings()
    except SystemExit as e:
        print(f'    {e}')
        return 1
    print(f'    SERVER={S.SERVER}  DATABASE={S.DATABASE}')
    print(f'    ONERM_VIEW={S.ONERM_VIEW}  BRANCH_MAPPING_VIEW={S.BRANCH_MAPPING_VIEW}  ALERT_RULES_VIEW={S.ALERT_RULES_VIEW}')

    step(4, 'Connect with your Windows login')
    try:
        conn = D.connect()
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

    step(5, f'One RM view {S.ONERM_VIEW}')
    try:
        head = D.read_view(conn, S.ONERM_VIEW, top=5)
        ok &= compare(S.ONERM_VIEW, list(head.columns), onerm_columns())
        n = cur.execute(f'SELECT COUNT(*) FROM {S.ONERM_VIEW}').fetchone()[0]
        print(f'    Rows: {n:,}')
    except Exception as e:  # noqa: BLE001
        print(f'    FAILED: {e}')
        ok = False

    for n_, label, view, need in [(6, 'branch mapping (BRANCH_MAPPING_VIEW)', S.BRANCH_MAPPING_VIEW, MAPPING_COLUMNS),
                                  (7, 'ER rule text (ALERT_RULES_VIEW)', S.ALERT_RULES_VIEW, RULE_COLUMNS)]:
        step(n_, f'Optional: {label}' + (f' {view}' if view else ''))
        if not view:
            print('    Not set: ' + ('using data/OneRM_Branch_Region_Mapping.xlsx' if need is MAPPING_COLUMNS
                                      else 'ER rule text will not be shown'))
            continue
        try:
            ok &= compare(view, list(D.read_view(conn, view, top=5).columns), need)
        except Exception as e:  # noqa: BLE001
            print(f'    FAILED: {e}')
            ok = False
    conn.close()

    print('\nRESULT:', 'all good. Set DATA_SOURCE = \'database\' in db_settings.py and run build_onerm_data.py'
          if ok else 'fix the items above, then run this test again')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
