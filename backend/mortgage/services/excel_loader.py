"""Loads and normalizes Mortgage dataset from Excel or Django ORM (PostgreSQL/SQLite)."""
from __future__ import annotations

import datetime as dt
import threading
from pathlib import Path
from typing import Any

import pandas as pd
from django.conf import settings

from mortgage.models import MortgageCustomer

EXCEL_SHEET_NAME = 'Dummy_Customers'
REGIONS_ORDER = [
    'Jakarta',
    'Indonesia Timur & Kalimantan',
    'Sumatera',
    'Jawa Timur & Bali Nusra',
    'Jabar & Jateng',
]

_CACHE_LOCK = threading.Lock()
_EXCEL_CACHE: dict[str, Any] = {'key': None, 'df': None}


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
        return MortgageCustomer.STATUS_ACTIVE
    if isinstance(val, (dt.datetime, pd.Timestamp)):
        if val.year == 1900 and val.month == 1:
            return int(val.day)
        return MortgageCustomer.STATUS_ACTIVE
    if isinstance(val, (int, float)):
        return int(val)
    text = str(val).strip().lower()
    if text in {'2', 'closed', 'close'}:
        return MortgageCustomer.STATUS_CLOSED
    if text in {'3', 'restructured', 'restructure'}:
        return MortgageCustomer.STATUS_RESTRUCTURED
    return MortgageCustomer.STATUS_ACTIVE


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
    return {
        MortgageCustomer.STATUS_ACTIVE: 'Active',
        MortgageCustomer.STATUS_CLOSED: 'Closed',
        MortgageCustomer.STATUS_RESTRUCTURED: 'Restructured',
    }.get(int(code), 'Active')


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
    path = Path(excel_path or settings.MORTGAGE_EXCEL_PATH).expanduser()
    if not path.exists():
        raise FileNotFoundError(f'Mortgage Excel file not found: {path}')

    mtime = path.stat().st_mtime
    cache_key = (str(path), mtime)
    with _CACHE_LOCK:
        if _EXCEL_CACHE['key'] == cache_key and _EXCEL_CACHE['df'] is not None:
            return _EXCEL_CACHE['df'].copy()

    raw = pd.read_excel(path, sheet_name=EXCEL_SHEET_NAME, dtype={'Account_No': str})
    raw.columns = [str(c).strip() for c in raw.columns]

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

    df = _enrich_dataframe(df)
    with _CACHE_LOCK:
        _EXCEL_CACHE['key'] = cache_key
        _EXCEL_CACHE['df'] = df

    return df.copy()


def load_mortgage_df_from_db() -> pd.DataFrame:
    """Load MortgageCustomer rows from PostgreSQL/SQLite via Django ORM."""
    qs = MortgageCustomer.objects.values(
        'account_no', 'customer_cif', 'customer_name', 'facility_id',
        'branch_code', 'branch_name', 'region', 'primary_secondary',
        'sales_rcs', 'sales_branch_rcs', 'parking_branch_rcs',
        'referal', 'developer_agent_name', 'developer_category',
        'periode_audit', 'updated_dpd', 'product_id', 'product_description',
        'sbu_code', 'sbu_name', 'kolektibilitas', 'days_past_due',
        'original_balance_idr', 'balance_idr', 'release_amount',
        'open_date', 'maturity_date', 'paid_off_date', 'system_date',
        'status', 'npl_flag', 'cbp_flag', 'interest_rate',
        'facility_purpose', 'current_application_status',
        'ltv', 'interest_rate_pricing', 'interest_rate_flag',
    )
    rows = list(qs)
    if not rows:
        return pd.DataFrame()
    df = pd.DataFrame(rows).rename(columns={
        'days_past_due': 'dpd',
        'original_balance_idr': 'plafon',
        'balance_idr': 'os',
        'npl_flag': 'npl',
    })
    df['interest_rate'] = df['interest_rate'].astype(float)
    return _enrich_dataframe(df)


def get_mortgage_dataframe() -> tuple[pd.DataFrame, str, str]:
    """Return (dataframe, source_mode, source_label) based on settings.DATA_SOURCE."""
    mode = settings.DATA_SOURCE
    if mode == 'db':
        df = load_mortgage_df_from_db()
        if df.empty:
            raise RuntimeError('DATA_SOURCE=db but mortgage_customers table is empty. Run import_mortgage_excel first.')
        return df, 'db', f'Database ({settings.DB_ENGINE})'

    if mode == 'auto':
        try:
            if MortgageCustomer.objects.exists():
                return load_mortgage_df_from_db(), 'db', f'Database ({settings.DB_ENGINE})'
        except Exception:
            pass

    path = Path(settings.MORTGAGE_EXCEL_PATH).expanduser()
    return load_mortgage_df_from_excel(path), 'excel', path.name
