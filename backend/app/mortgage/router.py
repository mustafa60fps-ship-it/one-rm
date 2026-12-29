"""REST endpoints for One RM Analytics & Consumer Lending dashboards (/api/v1/...).

Same paths and JSON as the former Django REST Framework views. Endpoints are plain `def`, so FastAPI runs the
pandas work in a thread pool and the server stays responsive.
"""
from typing import Any

from fastapi import APIRouter, HTTPException, Request

from app.mortgage.analytics import (
    build_consumer_lending_overview,
    build_filter_options,
    build_kpr_dashboard,
    build_rm_performance,
    query_customers_dataframe,
)

router = APIRouter(prefix='/api/v1', tags=['consumer lending'])


def _run(builder, *args, **kwargs) -> Any:
    """Unknown region = 404; SQL Server not readable = 503, as {'detail': ...}."""
    try:
        return builder(*args, **kwargs)
    except KeyError as exc:
        raise HTTPException(404, str(exc).strip("'")) from exc
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc


@router.get('/kpr/dashboard/')
def kpr_dashboard(region: str | None = None):
    """KPR Audit & KPR Collection Monitoring payload (all regions or ?region=...)."""
    return _run(build_kpr_dashboard, region=region)


@router.get('/rm/performance/')
def rm_performance(area: str | None = None, min_accounts: int = 5):
    """One RM Performance scatter & peer benchmark (?area=..., ?min_accounts=5)."""
    return _run(build_rm_performance, area=area, min_accounts=min_accounts)


@router.get('/consumer-lending/overview/')
def consumer_lending_overview(region: str | None = None):
    """Main Menu / Region Selection / Regional Dashboard / Product Selection / Mortgage slide."""
    return _run(build_consumer_lending_overview, region=region)


@router.get('/mortgage/filters/')
def mortgage_filters():
    """Filter options for customer drill-down."""
    return _run(build_filter_options)


# ---------- customer drill-down ----------

def _check_int(params, key: str) -> None:
    try:
        int(params.get(key) or 0)
    except ValueError as exc:
        raise HTTPException(400, f'{key} must be an integer') from exc


@router.get('/mortgage/customers/')
def mortgage_customer_list(request: Request):
    """Paginated customer/facility list.

    Filters: region, branch_code, product_id, status, kolektibilitas, npl, sales_rcs, referal, dpd_min, search;
    ordering (os, plafon, dpd, open_date, interest_rate, account_no; '-' for descending); page, page_size (max 200).
    """
    params = request.query_params
    for key in ('status', 'kolektibilitas', 'dpd_min', 'page', 'page_size'):
        _check_int(params, key)
    page = max(1, int(params.get('page') or 1))
    page_size = min(200, max(1, int(params.get('page_size') or 50)))
    results, total = _run(query_customers_dataframe, {**params, 'page': page, 'page_size': page_size})
    return {'count': total, 'page': page, 'page_size': page_size, 'results': results}


@router.get('/mortgage/customers/{account_no}/')
def mortgage_customer_detail(account_no: str):
    """Single customer/facility detail by Account_No."""
    results, _ = _run(query_customers_dataframe, {'account_no': account_no})
    if not results:
        raise HTTPException(404, 'Account not found')
    return results[0]
