"""Loads and normalizes the Mortgage dataset from SQL Server (the only source)."""
from __future__ import annotations

import threading
import time
from typing import Any

import pandas as pd

from app.core import config

import db_connection  # noqa: E402  (scripts/ is put on sys.path by config; pyodbc is only imported when connecting)
import db_settings  # noqa: E402

STATUS_ACTIVE = 1
STATUS_CLOSED = 2
STATUS_RESTRUCTURED = 3
STATUS_LABELS = {STATUS_ACTIVE: 'Active', STATUS_CLOSED: 'Closed', STATUS_RESTRUCTURED: 'Restructured'}
# Columns the SQL Server view must have (sql/mortgage_view_template.sql).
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
_SQL_CACHE: dict[str, Any] = {'at': 0.0, 'df': None}


def _parse_status_value(val: Any) -> int:
    """Normalize Status into 1 (Active), 2 (Closed), 3 (Restructured)."""
    if pd.isna(val):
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
    """Normalize NPL FLAG into bool."""
    if pd.isna(val):
        return False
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
    """Column names of the SQL Server view -> the dataframe the analytics use."""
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
        'open_date': pd.to_datetime(raw['Open_Date'], errors='coerce'),
        'maturity_date': pd.to_datetime(raw['Maturity_Date'], errors='coerce'),
        'paid_off_date': pd.to_datetime(raw['Paid_Off_Date'], errors='coerce'),
        'system_date': pd.to_datetime(raw['System_Date'], errors='coerce'),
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


def get_mortgage_dataframe() -> tuple[pd.DataFrame, str]:
    """Return (dataframe, source label)."""
    return load_mortgage_df_from_sqlserver(), f'{db_settings.DATABASE}.{db_settings.MORTGAGE_VIEW}'
