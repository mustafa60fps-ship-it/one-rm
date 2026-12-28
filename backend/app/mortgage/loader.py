"""Loads and normalizes the Mortgage dataset from SQL Server, Excel or the mortgage_customers table (SQLAlchemy)."""
from __future__ import annotations

import datetime as dt
import threading
import time
from pathlib import Path
from typing import Any

import pandas as pd
from sqlalchemy import func, select

from app.core import config
from app.core.db import SessionLocal
from app.mortgage.models import (
    DF_COLUMNS, STATUS_ACTIVE, STATUS_CLOSED, STATUS_LABELS, STATUS_RESTRUCTURED, MortgageCustomer,
)

import db_connection  # noqa: E402  (scripts/ is put on sys.path by config; pyodbc is only imported when connecting)
import db_settings  # noqa: E402

EXCEL_SHEET_NAME = 'Dummy_Customers'
# Columns the SQL Server view must have (sql/mortgage_view_template.sql); the Excel sheet has the same names.
# Optional extras: LTV, Interest Rate from Pricing, Interest Rate Flag.
RAW_COLUMNS = [
    'Account_No', 'Customer_CIF', 'Customer_Name', 'Facility_ID', 'Branch_Code', 'Branch_Name', 'Region',
    'Primary_Secondary', 'Sales RCS', 'Sales Branch RCS', 'Parking Branch RCS', 'Referal',
    'Developer/Property Agent Name', 'Developer Category', 'Periode Audit/ As of', 'Updated DPD', 'Product_ID',
    'Product_Description', 'SBU_Code', 'SBU_Name', 'Kolektibilitas', 'Days_Past_Due',
    'Original_Balance_Equivalent_IDR', 'Balance_Equivalent_IDR', 'RELEASE_AMOUNT', 'Open_Date', 'Maturity_Date',
    'Paid_Off_Date', 'System_Date', 'Status', 'NPL FLAG', 'CBP Flag', 'Interest Rate', 'Facility_Purpose',
    'Current_Application_Status',
]
REGIONS_ORDER = [
    'Jakarta',
    'Indonesia Timur & Kalimantan',
    'Sumatera',
    'Jawa Timur & Bali Nusra',
    'Jabar & Jateng',
]

_CACHE_LOCK = threading.Lock()
_EXCEL_CACHE: dict[str, Any] = {'key': None, 'df': None}
_SQL_CACHE: dict[str, Any] = {'at': 0.0, 'df': None}


def _parse_excel_date_series(series: pd.Series) -> pd.Series:
    """Parse mixed Excel serial integers (e.g. 44271) or datetime/string values into Timestamps."""
    if pd.api.types.is_datetime64_any_dtype(series):
        return pd.to_datetime(series, errors='coerce')
    if pd.api.types.is_numeric_dtype(series):
        return pd.to_datetime(series, origin='1899-12-30', unit='D', errors='coerce')

    def _convert(val: Any):
        if pd.isna(val):
            return pd.NaT
        if isinstance(val, (int, float)):
            return pd.to_datetime(val, origin='1899-12-30', unit='D', errors='coerce')
        return pd.to_datetime(val, errors='coerce')

    return series.map(_convert)


def _parse_status_value(val: Any) -> int:
    """Normalize Status into 1 (Active), 2 (Closed), 3 (Restructured).

    In OCTOBank_Mortgage_Dummy_Customers_10000.xlsx, numeric 1/2 were formatted as
    Excel dates 1900-01-01 and 1900-01-02.
    """
    if pd.isna(val):
        return STATUS_ACTIVE
    if isinstance(val, (dt.datetime, pd.Timestamp)):
        if val.year == 1900 and val.month == 1:
            return int(val.day)
        return STATUS_ACTIVE
    if isinstance(val, (int, float)):
        return int(val)
    text = str(val).strip().lower()
    if text in {'2', 'closed', 'close'}:
        return STATUS_CLOSED
    if text in {'3', 'restructured', 'restructure'}:
        return STATUS_RESTRUCTURED
    return STATUS_ACTIVE


def _parse_npl_flag(val: Any) -> bool:
    """Normalize NPL FLAG into bool.

    In OCTOBank_Mortgage_Dummy_Customers_10000.xlsx, 0/1 were formatted as
    Excel time/date: 00:00:00 (0 -> False) and 1900-01-01 (1 -> True).
    """
    if pd.isna(val):
        return False
    if isinstance(val, bool):
        return val
    if isinstance(val, dt.time):
        return False
    if isinstance(val, (dt.datetime, pd.Timestamp)):
        return val.year == 1900 and val.month == 1 and val.day >= 1
    if isinstance(val, (int, float)):
        return bool(int(val))
    return str(val).strip().upper() in {'Y', 'YES', '1', 'TRUE'}


def _status_label(code: int) -> str:
    return STATUS_LABELS.get(int(code), 'Active')


def _enrich_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """Add canonical analytical columns shared across all dashboard builders."""
    df['open_date'] = pd.to_datetime(df['open_date'])
    df['maturity_date'] = pd.to_datetime(df['maturity_date'])
    df['paid_off_date'] = pd.to_datetime(df['paid_off_date'], errors='coerce')
    df['system_date'] = pd.to_datetime(df['system_date'])
    df['status_label'] = df['status'].map(_status_label)
    df['vintage'] = df['open_date'].dt.year
    df['tenure_years'] = ((df['maturity_date'] - df['open_date']).dt.days / 365.25).round(1)
    df['area'] = df['branch_name']
    df['sales_name_with_branch'] = df['sales_rcs'] + ' - ' + df['branch_name']
    return df


def load_mortgage_df_from_excel(excel_path: Path | None = None) -> pd.DataFrame:
    """Read Dummy_Customers from Excel and normalize all columns."""
    path = Path(excel_path or config.MORTGAGE_EXCEL_PATH).expanduser()
    if not path.exists():
        raise FileNotFoundError(f'Mortgage Excel file not found: {path}')

    mtime = path.stat().st_mtime
    cache_key = (str(path), mtime)
    with _CACHE_LOCK:
        if _EXCEL_CACHE['key'] == cache_key and _EXCEL_CACHE['df'] is not None:
            return _EXCEL_CACHE['df'].copy()

    raw = pd.read_excel(path, sheet_name=EXCEL_SHEET_NAME, dtype={'Account_No': str})
    raw.columns = [str(c).strip() for c in raw.columns]
    df = _normalize_raw(raw)
    with _CACHE_LOCK:
        _EXCEL_CACHE['key'] = cache_key
        _EXCEL_CACHE['df'] = df

    return df.copy()


def load_mortgage_df_from_sqlserver() -> pd.DataFrame:
    """Read the view MORTGAGE_VIEW in scripts/db_settings.py (Windows login, read-only), kept for ONERM_CACHE_SECONDS."""
    with _CACHE_LOCK:
        if _SQL_CACHE['df'] is None or time.time() - _SQL_CACHE['at'] > config.ONERM_CACHE_SECONDS:
            try:
                conn = db_connection.connect('MORTGAGE_VIEW')
                try:
                    raw = db_connection.read_accounts(conn, db_settings.MORTGAGE_VIEW, RAW_COLUMNS, ['Account_No'], [])
                finally:
                    conn.close()
                _SQL_CACHE['df'] = _normalize_raw(raw)
            except (Exception, SystemExit) as e:  # noqa: BLE001  SystemExit = the messages of db_connection
                raise RuntimeError(f'Could not read the Mortgage data from SQL Server: {e}') from e
            _SQL_CACHE['at'] = time.time()
        return _SQL_CACHE['df'].copy()


def _normalize_raw(raw: pd.DataFrame) -> pd.DataFrame:
    """Source column names (Excel sheet / SQL Server view) -> the dataframe the analytics use."""
    df = pd.DataFrame({
        'account_no': raw['Account_No'].astype(str).str.strip(),
        'customer_cif': pd.to_numeric(raw['Customer_CIF'], errors='coerce').astype('int64'),
        'customer_name': raw['Customer_Name'].astype(str).str.strip(),
        'facility_id': pd.to_numeric(raw['Facility_ID'], errors='coerce').astype('int64'),
        'branch_code': raw['Branch_Code'].astype(str).str.strip(),
        'branch_name': raw['Branch_Name'].astype(str).str.strip(),
        'region': raw['Region'].astype(str).str.strip(),
        'primary_secondary': raw['Primary_Secondary'].astype(str).str.strip(),
        'sales_rcs': raw['Sales RCS'].astype(str).str.strip(),
        'sales_branch_rcs': raw['Sales Branch RCS'].astype(str).str.strip(),
        'parking_branch_rcs': raw['Parking Branch RCS'].astype(str).str.strip(),
        'referal': raw['Referal'].astype(str).str.strip(),
        'developer_agent_name': raw['Developer/Property Agent Name'].astype(str).str.strip(),
        'developer_category': raw['Developer Category'].astype(str).str.strip(),
        'periode_audit': raw['Periode Audit/ As of'].astype(str).str.strip(),
        'updated_dpd': pd.to_numeric(raw['Updated DPD'], errors='coerce').fillna(0).astype(int),
        'product_id': raw['Product_ID'].astype(str).str.strip(),
        'product_description': raw['Product_Description'].astype(str).str.strip(),
        'sbu_code': pd.to_numeric(raw['SBU_Code'], errors='coerce').fillna(0).astype(int),
        'sbu_name': raw['SBU_Name'].astype(str).str.strip(),
        'kolektibilitas': pd.to_numeric(raw['Kolektibilitas'], errors='coerce').fillna(1).astype(int),
        'dpd': pd.to_numeric(raw['Days_Past_Due'], errors='coerce').fillna(0).astype(int),
        'plafon': pd.to_numeric(raw['Original_Balance_Equivalent_IDR'], errors='coerce').fillna(0).astype('int64'),
        'os': pd.to_numeric(raw['Balance_Equivalent_IDR'], errors='coerce').fillna(0).astype('int64'),
        'release_amount': pd.to_numeric(raw['RELEASE_AMOUNT'], errors='coerce').fillna(0).astype('int64'),
        'open_date': _parse_excel_date_series(raw['Open_Date']),
        'maturity_date': _parse_excel_date_series(raw['Maturity_Date']),
        'paid_off_date': _parse_excel_date_series(raw['Paid_Off_Date']),
        'system_date': _parse_excel_date_series(raw['System_Date']),
        'status': raw['Status'].map(_parse_status_value).astype(int),
        'npl': raw['NPL FLAG'].map(_parse_npl_flag).astype(bool),
        'cbp_flag': raw['CBP Flag'].astype(str).str.strip().str[:1],
        'interest_rate': pd.to_numeric(raw['Interest Rate'], errors='coerce').fillna(0.0).astype(float),
        'facility_purpose': raw['Facility_Purpose'].astype(str).str.strip(),
        'current_application_status': raw['Current_Application_Status'].astype(str).str.strip(),
        'ltv': pd.to_numeric(raw['LTV'], errors='coerce') if 'LTV' in raw.columns else pd.Series([None] * len(raw)),
        'interest_rate_pricing': (
            pd.to_numeric(raw['Interest Rate from Pricing'], errors='coerce')
            if 'Interest Rate from Pricing' in raw.columns
            else pd.Series([None] * len(raw))
        ),
        'interest_rate_flag': (
            raw['Interest Rate Flag'].astype(str).str.strip()
            if 'Interest Rate Flag' in raw.columns
            else pd.Series([''] * len(raw))
        ),
    })

    return _enrich_dataframe(df)


def load_mortgage_df_from_db() -> pd.DataFrame:
    """Load MortgageCustomer rows from PostgreSQL/SQLite."""
    cols = [c for c in MortgageCustomer.__table__.columns if c.name not in {'id', 'created_at', 'updated_at'}]
    with SessionLocal() as session:
        rows = session.execute(select(*cols)).mappings().all()
    if not rows:
        return pd.DataFrame()
    df = pd.DataFrame(rows).rename(columns=DF_COLUMNS)
    df['interest_rate'] = df['interest_rate'].astype(float)
    return _enrich_dataframe(df)


def db_row_count() -> int | None:
    """Rows in mortgage_customers, or None when the database cannot be reached."""
    try:
        with SessionLocal() as session:
            return session.scalar(select(func.count()).select_from(MortgageCustomer))
    except Exception:  # noqa: BLE001  table missing / server down
        return None


def get_mortgage_dataframe() -> tuple[pd.DataFrame, str, str]:
    """Return (dataframe, source_mode, source_label) based on config.DATA_SOURCE."""
    mode = config.DATA_SOURCE
    if mode == 'sqlserver':
        return load_mortgage_df_from_sqlserver(), 'sqlserver', f'{db_settings.DATABASE}.{db_settings.MORTGAGE_VIEW}'

    if mode == 'db':
        df = load_mortgage_df_from_db()
        if df.empty:
            raise RuntimeError('DATA_SOURCE=db but mortgage_customers table is empty. Run import_mortgage_excel first.')
        return df, 'db', f'Database ({config.DB_ENGINE})'

    if mode == 'auto':
        if db_row_count():
            return load_mortgage_df_from_db(), 'db', f'Database ({config.DB_ENGINE})'

    path = Path(config.MORTGAGE_EXCEL_PATH).expanduser()
    return load_mortgage_df_from_excel(path), 'excel', path.name
