"""REST endpoints for One RM Analytics & Consumer Lending dashboards (/api/v1/...).

Same paths and JSON as the former Django REST Framework views. Endpoints are plain `def`, so FastAPI runs the
pandas work in a thread pool and the server stays responsive.
"""
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import or_, select, func, String, cast
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.mortgage.analytics import (
    build_consumer_lending_overview,
    build_er_dashboard,
    build_filter_options,
    build_kpr_dashboard,
    build_rm_analytics,
    build_rm_performance,
    build_wcl_dashboard,
    query_customers_dataframe,
)
from app.mortgage.loader import get_mortgage_dataframe
from app.mortgage.models import STATUS_LABELS, MortgageCustomer

router = APIRouter(prefix='/api/v1', tags=['consumer lending'])


def _run(builder, *args, **kwargs) -> Any:
    """Unknown region = 404; missing Excel / empty table = 503, as {'detail': ...}."""
    try:
        return builder(*args, **kwargs)
    except KeyError as exc:
        raise HTTPException(404, str(exc).strip("'")) from exc
    except (FileNotFoundError, RuntimeError) as exc:
        raise HTTPException(503, str(exc)) from exc


@router.get('/kpr/dashboard/')
def kpr_dashboard(region: str | None = None):
    """KPR Audit & KPR Collection Monitoring payload (all regions or ?region=...)."""
    return _run(build_kpr_dashboard, region=region)


@router.get('/rm/performance/')
def rm_performance(area: str | None = None, min_accounts: int = 5):
    """One RM Performance scatter & peer benchmark (?area=..., ?min_accounts=5)."""
    return _run(build_rm_performance, area=area, min_accounts=min_accounts)


@router.get('/rm/analytics/')
def rm_analytics(area: str | None = None):
    """One RM Analytics region list & opportunity cockpit (?area=...)."""
    return _run(build_rm_analytics, area=area)


@router.get('/consumer-lending/overview/')
def consumer_lending_overview(region: str | None = None):
    """Main Menu / Region Selection / Regional Dashboard / Product Selection / Mortgage slide."""
    return _run(build_consumer_lending_overview, region=region)


@router.get('/wcl/dashboard/')
def wcl_dashboard(region: str | None = None):
    """Wealth Credit Line audit dashboard (?region=...)."""
    return _run(build_wcl_dashboard, region=region)


@router.get('/er/dashboard/')
def er_dashboard():
    """CA Platform ER dashboard."""
    return _run(build_er_dashboard)


@router.get('/mortgage/filters/')
def mortgage_filters():
    """Filter options for customer drill-down."""
    return _run(build_filter_options)


# ---------- customer drill-down ----------

_ORDERING = {
    'os': MortgageCustomer.balance_idr, 'plafon': MortgageCustomer.original_balance_idr,
    'dpd': MortgageCustomer.days_past_due, 'open_date': MortgageCustomer.open_date,
    'interest_rate': MortgageCustomer.interest_rate, 'account_no': MortgageCustomer.account_no,
}


def _customer_dict(c: MortgageCustomer) -> dict[str, Any]:
    d = {col.name: getattr(c, col.name) for col in MortgageCustomer.__table__.columns
         if col.name not in {'id', 'created_at', 'updated_at'}}
    for k in ('interest_rate', 'ltv', 'interest_rate_pricing'):
        d[k] = float(d[k]) if d[k] is not None else None
    d['status_label'] = STATUS_LABELS.get(c.status, 'Active')
    d['tenure_years'] = round((c.maturity_date - c.open_date).days / 365.25, 1) if c.open_date and c.maturity_date else 0.0
    return d


def _int(params, key: str) -> int | None:
    try:
        return int(params[key]) if params.get(key) else None
    except ValueError as exc:
        raise HTTPException(400, f'{key} must be an integer') from exc


@router.get('/mortgage/customers/')
def mortgage_customer_list(request: Request, session: Session = Depends(get_session)):
    """Paginated customer/facility list from DB (when active) or Excel.

    Filters: region, branch_code, product_id, status, kolektibilitas, npl, sales_rcs, referal, dpd_min, search;
    ordering (os, plafon, dpd, open_date, interest_rate, account_no; '-' for descending); page, page_size (max 200).
    """
    _, source_mode, _ = _run(get_mortgage_dataframe)
    params = request.query_params
    page = max(1, _int(params, 'page') or 1)
    page_size = min(200, max(1, _int(params, 'page_size') or 50))

    if source_mode != 'db':
        results, total = query_customers_dataframe(params)
        return {'count': total, 'page': page, 'page_size': page_size, 'results': results}

    M = MortgageCustomer
    q = select(M)
    for key in ('region', 'branch_code', 'product_id', 'sales_rcs', 'referal'):
        if params.get(key):
            q = q.where(getattr(M, key) == params[key])
    for key in ('status', 'kolektibilitas'):
        if (v := _int(params, key)) is not None:
            q = q.where(getattr(M, key) == v)
    if params.get('npl') in {'true', '1', 'Y'}:
        q = q.where(M.npl_flag.is_(True))
    elif params.get('npl') in {'false', '0', 'N'}:
        q = q.where(M.npl_flag.is_(False))
    if (v := _int(params, 'dpd_min')) is not None:
        q = q.where(M.days_past_due >= v)
    if params.get('search'):
        s = f"%{params['search'].strip()}%"
        q = q.where(or_(M.account_no.ilike(s), cast(M.customer_cif, String).ilike(s),
                        M.customer_name.ilike(s), M.sales_rcs.ilike(s)))

    total = session.scalar(select(func.count()).select_from(q.subquery()))
    ordering = params.get('ordering', 'account_no')
    col = _ORDERING.get(ordering.lstrip('-'), M.account_no)
    q = q.order_by(col.desc() if ordering.startswith('-') else col.asc())
    rows = session.scalars(q.offset((page - 1) * page_size).limit(page_size)).all()

    link = lambda p: str(request.url.include_query_params(page=p))  # noqa: E731
    return {
        'count': total,
        'next': link(page + 1) if page * page_size < total else None,
        'previous': link(page - 1) if page > 1 else None,
        'results': [_customer_dict(c) for c in rows],
    }


@router.get('/mortgage/customers/{account_no}/')
def mortgage_customer_detail(account_no: str, session: Session = Depends(get_session)):
    """Single customer/facility detail by Account_No."""
    _, source_mode, _ = _run(get_mortgage_dataframe)
    if source_mode == 'db':
        obj = session.scalar(select(MortgageCustomer).where(MortgageCustomer.account_no == account_no))
        if obj is None:
            raise HTTPException(404, 'Account not found')
        return _customer_dict(obj)

    results, _ = query_customers_dataframe({'search': account_no, 'page': '1', 'page_size': '50'})
    exact = next((r for r in results if r['account_no'] == account_no), None)
    if exact is None:
        raise HTTPException(404, 'Account not found')
    return exact
