"""
Opens a read-only connection to SQL Server with the settings in db_settings.py (Windows login).
Used by build_onerm_data.py, test_db_connection.py and the FastAPI app in backend/app/ (One RM and Mortgage).

Needs pyodbc (included in Anaconda; check with:  python -c "import pyodbc")
and an "ODBC Driver 17/18 for SQL Server" on the laptop (usually installed with SQL Server Management Studio).
"""
import re
import sys
import warnings
from decimal import Decimal

import pandas as pd

import db_settings as S

_NAME = re.compile(r'^[A-Za-z0-9_\[\]. ]+$')   # schema.view names only; no SQL in the settings


def installed_drivers():
    import pyodbc
    return [d for d in pyodbc.drivers() if 'SQL Server' in d]


def pick_driver():
    if S.ODBC_DRIVER:
        return S.ODBC_DRIVER
    drivers = installed_drivers()
    numbered = sorted((d for d in drivers if re.search(r'ODBC Driver \d+ for SQL Server', d)),
                      key=lambda d: int(re.search(r'\d+', d).group()), reverse=True)
    if numbered:
        return numbered[0]
    if drivers:
        return drivers[0]          # the old built-in "SQL Server" driver still works for a basic connection
    raise SystemExit('No SQL Server ODBC driver found on this laptop. Ask IT for "ODBC Driver 18 for SQL Server".')


def check_settings(view_setting):
    """view_setting: 'ONERM_VIEW' or 'MORTGAGE_VIEW', so each page can be connected on its own."""
    todo = [k for k in ('SERVER', 'DATABASE', view_setting) if '<TODO' in str(getattr(S, k))]
    if todo:
        raise SystemExit(f'Fill in {", ".join(todo)} in scripts/db_settings.py first.')
    for k in (view_setting, 'ALERT_RULES_VIEW'):
        v = getattr(S, k)
        if v and not _NAME.match(v):
            raise SystemExit(f'{k} should be a view name like dbo.vw_Name, got: {v!r}')


def connection_string():
    driver = pick_driver()
    parts = [f'DRIVER={{{driver}}}', f'SERVER={S.SERVER}', f'DATABASE={S.DATABASE}', 'Trusted_Connection=yes',
             'ApplicationIntent=ReadOnly']
    if 'ODBC Driver' in driver:   # Encrypt options exist only on the newer drivers
        parts.append(f'Encrypt={"yes" if S.ENCRYPT else "no"}')
        if S.TRUST_SERVER_CERTIFICATE:
            parts.append('TrustServerCertificate=yes')
    return ';'.join(parts) + ';'


def connect(view_setting):
    import pyodbc
    check_settings(view_setting)
    return pyodbc.connect(connection_string(), timeout=S.CONNECT_TIMEOUT_SECONDS, readonly=True)


def read_view(conn, view, top=None):
    """SELECT * from a view named in db_settings.py (the name is checked, never built from user input)."""
    if not _NAME.match(view):
        raise ValueError(f'Not a view name: {view!r}')
    sql = f'SELECT {"TOP " + str(int(top)) + " " if top is not None else ""}* FROM {view}'
    with warnings.catch_warnings():   # pandas prefers SQLAlchemy but works fine with a pyodbc connection
        warnings.simplefilter('ignore', UserWarning)
        return pd.read_sql(sql, conn)


def normalize_db_types(df, text_columns, numeric_columns):
    """SQL Server returns DECIMAL/NUMERIC columns as Python Decimal objects; turn them into plain numbers,
    and keep the ID columns as text (same types as the Excel read)."""
    for c in text_columns:
        df[c] = df[c].map(lambda v: v if v is None or isinstance(v, str) else
                          (str(int(v)) if isinstance(v, (int, Decimal)) or float(v).is_integer() else str(v)))
        df[c] = df[c].astype(str).str.strip()
    is_text = pd.api.types.is_string_dtype   # works for pandas 2 (object) and pandas 3 (str)
    for c in df.columns:
        if df[c].dtype == object and df[c].map(lambda v: isinstance(v, Decimal)).any():
            df[c] = pd.to_numeric(df[c], errors='coerce')
        elif df[c].dtype == object or is_text(df[c]):  # char(n) columns come back padded with spaces
            df[c] = df[c].map(lambda v: v.strip() if isinstance(v, str) else v)
    for c in numeric_columns:                         # e.g. Kolektibilitas is char(2) in SQL
        df[c] = pd.to_numeric(df[c], errors='coerce')
    return df


def read_accounts(conn, view, required, text_columns, numeric_columns):
    """One account view, checked and with the same types as the Excel read."""
    df = read_view(conn, view)
    df.columns = [str(c).strip() for c in df.columns]
    missing = [c for c in required if c not in df.columns]
    if missing:
        raise SystemExit(f'Missing columns in {view}: {missing}')
    if df.empty:
        raise SystemExit(f'{view} returned no rows, so nothing was rebuilt.')
    return normalize_db_types(df, text_columns, numeric_columns)


def pick_source(source=None):
    """source: 'excel' | 'database' | None (= DATA_SOURCE in db_settings.py)."""
    source = source or S.DATA_SOURCE
    if source not in ('excel', 'database'):
        raise SystemExit(f"DATA_SOURCE must be 'excel' or 'database', got {source!r}")
    return source


def cli_args():
    """(--source excel|database, the other arguments) from the command line."""
    args = sys.argv[1:]
    source = None
    if '--source' in args:
        i = args.index('--source')
        source = args[i + 1] if i + 1 < len(args) else ''
        if not source:
            raise SystemExit("--source needs 'excel' or 'database'")
        args = args[:i] + args[i + 2:]
    return source, args
