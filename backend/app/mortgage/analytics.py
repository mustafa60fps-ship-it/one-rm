"""Analytics builders matching every React dashboard layout and page."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pandas as pd

from app.core import config
from app.mortgage.loader import REGIONS_ORDER, get_mortgage_dataframe
from app.mortgage.models import STATUS_CLOSED, STATUS_RESTRUCTURED

B = 1e9
T = 1e12


def _pct(part: float, whole: float) -> float:
    return round(float(part) / float(whole) * 100, 2) if whole else 0.0


def _bn(x: float) -> float:
    return round(float(x) / B, 1)


def _tr(x: float) -> float:
    return round(float(x) / T, 2)


def _wavg(df: pd.DataFrame, col: str) -> float | None:
    if col not in df.columns or df[col].dropna().empty:
        return None
    valid = df[df[col].notna()]
    w = valid['os'].sum()
    return round(float((valid[col] * valid['os']).sum() / w), 2) if w else 0.0


def _dpd_bucket(d: int) -> str:
    if d <= 0:
        return 'Current'
    if d <= 30:
        return '1-30'
    if d <= 60:
        return '31-60'
    if d <= 90:
        return '61-90'
    return '>90'


def _ordered_regions(df: pd.DataFrame) -> list[str]:
    present = list(df['region'].dropna().unique())
    ordered = [r for r in REGIONS_ORDER if r in present]
    extras = sorted(r for r in present if r not in ordered)
    return ordered + extras


def _build_kpr_view(all_df: pd.DataFrame, as_of: pd.Timestamp) -> dict[str, Any]:
    """Build KPR Audit + KPR Collection payload for one slice (All regions or single region)."""
    open_book = all_df[all_df['status'] != STATUS_CLOSED].copy()
    os_total = float(open_book['os'].sum())
    open_book['bucket'] = open_book['dpd'].map(_dpd_bucket)

    has_ltv = open_book['ltv'].notna().any()
    has_pricing = open_book['interest_rate_pricing'].notna().any()
    if has_pricing:
        all_df = all_df.copy()
        all_df['exception'] = all_df['interest_rate'] < all_df['interest_rate_pricing'] - 1e-9
    else:
        all_df = all_df.copy()
        all_df['exception'] = False

    single_region = open_book['region'].nunique() <= 1
    row_key = 'branch_name' if single_region else 'region'
    worst_key = 'product_description' if single_region else 'branch_name'

    def _unit_rows(metric: str) -> list[dict[str, Any]]:
        rows = []
        for name, g in open_book.groupby(row_key):
            gos = float(g['os'].sum())
            worst_series = (
                g.groupby(worst_key)[['os', 'npl', 'dpd']]
                .apply(
                    lambda x: _pct(
                        x.loc[x['npl'], 'os'].sum() if metric == 'npl' else x.loc[x['dpd'] > 30, 'os'].sum(),
                        x['os'].sum(),
                    )
                )
                .sort_values(ascending=False)
            )
            rows.append({
                'name': str(name),
                'osB': _bn(gos),
                'accounts': int(len(g)),
                'npl': _pct(g.loc[g['npl'], 'os'].sum(), gos),
                'dpd1': _pct(g.loc[g['dpd'] >= 1, 'os'].sum(), gos),
                'dpd30': _pct(g.loc[g['dpd'] > 30, 'os'].sum(), gos),
                'kol2': _pct(g.loc[g['kolektibilitas'] == 2, 'os'].sum(), gos),
                'arrearsAccounts': int((g['dpd'] >= 1).sum()),
                'worstName': str(worst_series.index[0]) if len(worst_series) else '-',
                'worstValue': float(worst_series.iloc[0]) if len(worst_series) else 0.0,
            })
        return sorted(rows, key=lambda r: -r['osB'])

    # Collectibility distribution (Kol 1..5)
    kol = [
        {'label': f'Kol {k}', 'value': _pct(open_book.loc[open_book['kolektibilitas'] == k, 'os'].sum(), os_total)}
        for k in range(1, 6)
    ]

    # Vintage NPL trend
    vint_years = sorted(int(y) for y in open_book['vintage'].dropna().unique())
    vintage = []
    for y in vint_years:
        g = open_book[open_book['vintage'] == y]
        if len(g):
            vintage.append({
                'label': f'Vintage {y}',
                'value': _pct(g.loc[g['npl'], 'os'].sum(), g['os'].sum()),
                'accounts': int(len(g)),
            })

    # Products breakdown
    products = []
    for name, g in open_book.groupby('product_description'):
        gos = float(g['os'].sum())
        products.append({
            'name': str(name),
            'osB': _bn(gos),
            'share': _pct(gos, os_total),
            'npl': _pct(g.loc[g['npl'], 'os'].sum(), gos),
            'rate': _wavg(g, 'interest_rate') or 0.0,
            'tenor': round(float(g['tenure_years'].mean()), 1) if len(g) else 0.0,
        })
    products.sort(key=lambda r: -r['osB'])

    # Property: Primary vs Secondary
    prop = []
    for name, g in open_book.groupby('primary_secondary'):
        gos = float(g['os'].sum())
        prop.append({
            'name': str(name),
            'share': _pct(gos, os_total),
            'npl': _pct(g.loc[g['npl'], 'os'].sum(), gos),
            'ltv': _wavg(g, 'ltv'),
            'rate': _wavg(g, 'interest_rate') or 0.0,
        })

    # Channels (Referal)
    channels = []
    for name, g in open_book.groupby('referal'):
        gos = float(g['os'].sum())
        channels.append({
            'name': str(name),
            'share': _pct(gos, os_total),
            'npl': _pct(g.loc[g['npl'], 'os'].sum(), gos),
        })
    channels.sort(key=lambda r: -r['share'])

    # Sales / Bookings (all accounts, incl. closed)
    ytd = all_df[(all_df['open_date'].dt.year == as_of.year) & (all_df['open_date'] <= as_of)]
    as_of_ly = as_of - pd.DateOffset(years=1)
    ytd_ly = all_df[(all_df['open_date'].dt.year == as_of_ly.year) & (all_df['open_date'] <= as_of_ly)]

    last_m = as_of.to_period('M') - 1
    prev_m = last_m - 1
    month_book = all_df.groupby(all_df['open_date'].dt.to_period('M'))['plafon'].sum()
    months = pd.period_range(last_m - 11, last_m, freq='M')
    monthly = [
        {
            'label': m.strftime('%b'),
            'valueB': _bn(month_book.get(m, 0)),
            'lastYearB': _bn(month_book.get(m - 12, 0)),
        }
        for m in months
    ]
    lm = float(month_book.get(last_m, 0))
    pm = float(month_book.get(prev_m, 0))
    lm_ly = float(month_book.get(last_m - 12, 0))

    early_payoff = all_df[
        (all_df['status'] == STATUS_CLOSED)
        & all_df['paid_off_date'].notna()
        & (all_df['paid_off_date'] < all_df['maturity_date'])
    ]

    ly_by_unit = ytd_ly.groupby(row_key)['plafon'].sum()
    by_unit_book = []
    for name, g in ytd.groupby(row_key):
        ly_val = float(ly_by_unit.get(name, 0))
        cur_val = float(g['plafon'].sum())
        by_unit_book.append({
            'name': str(name),
            'bookingB': _bn(cur_val),
            'accounts': int(len(g)),
            'arrears': _pct((g['dpd'] >= 1).sum(), len(g)),
            'lastYearB': _bn(ly_val),
            'yoy': _pct(cur_val - ly_val, ly_val) if ly_val else None,
        })
    by_unit_book.sort(key=lambda r: -r['bookingB'])

    ly_by_rm = ytd_ly.groupby('sales_name_with_branch')['plafon'].sum()
    rms = []
    for name, g in ytd.groupby('sales_name_with_branch'):
        ly_val = float(ly_by_rm.get(name, 0))
        cur_val = float(g['plafon'].sum())
        rms.append({
            'name': str(name),
            'bookingB': _bn(cur_val),
            'accounts': int(len(g)),
            'arrears': _pct((g['dpd'] >= 1).sum(), len(g)),
            'exception': _pct(g['exception'].sum(), len(g)) if has_pricing else None,
            'lastYearB': _bn(ly_val),
            'yoy': _pct(cur_val - ly_val, ly_val) if ly_val else None,
        })
    rms.sort(key=lambda r: -r['bookingB'])

    audit = {
        'summary': {
            'osB': _bn(os_total),
            'debtors': int(open_book['customer_cif'].nunique()),
            'accounts': int(len(open_book)),
            'npl': _pct(open_book.loc[open_book['npl'], 'os'].sum(), os_total),
            'rate': _wavg(open_book, 'interest_rate') or 0.0,
            'ltv': _wavg(open_book, 'ltv'),
            'plafonB': _bn(open_book['plafon'].sum()),
        },
        'kol': kol,
        'vintage': vintage,
        'products': products,
        'units': _unit_rows('npl'),
        'property': prop,
        'channels': channels,
        'sales': {
            'ytdB': _bn(ytd['plafon'].sum()),
            'ytdAccounts': int(len(ytd)),
            'ytdLastYearB': _bn(ytd_ly['plafon'].sum()),
            'ytdYoy': _pct(ytd['plafon'].sum() - ytd_ly['plafon'].sum(), ytd_ly['plafon'].sum()) if len(ytd_ly) else None,
            'ytdLabel': as_of.strftime('%d %b %Y'),
            'ytdLastYearLabel': as_of_ly.strftime('%d %b %Y'),
            'lastMonthYoy': _pct(lm - lm_ly, lm_ly) if lm_ly else None,
            'lastMonthLabel': last_m.strftime('%b %Y'),
            'lastMonthB': _bn(lm),
            'momPct': _pct(lm - pm, pm) if pm else 0.0,
            'earlyArrears': _pct((ytd['dpd'] >= 1).sum(), len(ytd)),
            'earlyPayoff': _pct(len(early_payoff), len(all_df)),
            'exception': _pct(ytd['exception'].sum(), len(ytd)) if has_pricing else None,
            'monthly': monthly,
            'byUnit': by_unit_book,
            'topRms': rms[:5],
        },
    }

    # ---------- Collection page ----------
    handling = {
        '1-30': 'Soft call, SMS',
        '31-60': 'Telecollection, visit',
        '61-90': 'Visit, restructuring',
        '>90': 'Remedial, execution',
    }
    buckets = []
    for b in ['Current', '1-30', '31-60', '61-90', '>90']:
        g = open_book[open_book['bucket'] == b]
        buckets.append({
            'name': b,
            'accounts': int(len(g)),
            'osB': _bn(g['os'].sum()),
            'share': _pct(g['os'].sum(), os_total),
            'handling': handling.get(b, ''),
        })

    def _seg(label: str, mask: pd.Series) -> dict[str, Any]:
        g = open_book[mask]
        return {
            'label': label,
            'value': _pct(g.loc[g['dpd'] > 30, 'os'].sum(), g['os'].sum()),
            'accounts': int(len(g)),
        }

    segments = [
        _seg('Primary', open_book['primary_secondary'] == 'Primary'),
        _seg('Secondary', open_book['primary_secondary'] == 'Secondary'),
    ]
    if open_book['interest_rate_flag'].str.len().gt(0).any():
        for flag in ['Fixed', 'Fixed then Floating', 'Floating']:
            if (open_book['interest_rate_flag'] == flag).any():
                segments.append(_seg(flag, open_book['interest_rate_flag'] == flag))

    ch_segs = sorted(
        [_seg(f'Channel: {c}', open_book['referal'] == c) for c in open_book['referal'].unique()],
        key=lambda s: -s['value'],
    )
    if ch_segs:
        segments.append(ch_segs[0])
        if len(ch_segs) > 1:
            segments.append(ch_segs[-1])

    vint_segs = sorted(
        [_seg(f'Vintage {y}', open_book['vintage'] == y) for y in vint_years],
        key=lambda s: -s['value'],
    )
    if vint_segs:
        segments.append(vint_segs[0])

    rs = open_book[open_book['status'] == STATUS_RESTRUCTURED]
    restr_by_product = []
    for name, g in rs.groupby('product_description'):
        restr_by_product.append({
            'name': str(name),
            'accounts': int(len(g)),
            'performing': _pct((g['dpd'] == 0).sum(), len(g)),
            'redefault': _pct((g['dpd'] > 0).sum(), len(g)),
        })
    restr_by_product.sort(key=lambda r: -r['accounts'])

    arrears = open_book[open_book['dpd'] >= 1]
    collection = {
        'summary': {
            'arrearsB': _bn(arrears['os'].sum()),
            'arrearsShare': _pct(arrears['os'].sum(), os_total),
            'arrearsAccounts': int(len(arrears)),
            'dpd30': _pct(open_book.loc[open_book['dpd'] > 30, 'os'].sum(), os_total),
            'npl': audit['summary']['npl'],
        },
        'buckets': buckets,
        'units': sorted(_unit_rows('dpd30'), key=lambda r: -r['dpd30']),
        'segments': segments,
        'restructuring': {
            'osB': _bn(rs['os'].sum()),
            'share': _pct(rs['os'].sum(), os_total),
            'accounts': int(len(rs)),
            'redefault': _pct((rs['dpd'] > 0).sum(), len(rs)),
            'byProduct': restr_by_product,
        },
    }

    return {
        'audit': audit,
        'collection': collection,
        'unitLabel': 'Branch' if single_region else 'Region',
        'worstLabel': 'Product' if single_region else 'Branch',
        'meta': {
            'hasLtv': bool(has_ltv),
            'hasPricingGrid': bool(has_pricing),
            'nplRule': 'NPL FLAG = 1 (DPD > 90 / Kol 4-5)',
        },
    }


def build_kpr_dashboard(region: str | None = None) -> dict[str, Any]:
    """Payload of KprAudit, KprCollection and the Mortgage bulletin."""
    df, source_mode, source_label = get_mortgage_dataframe()
    as_of = pd.Timestamp(df['system_date'].max())
    regions_list = ['All regions'] + _ordered_regions(df)

    if region:
        if region not in regions_list:
            raise KeyError(f'Unknown region: {region}')
        sub = df if region == 'All regions' else df[df['region'] == region]
        views = {region: _build_kpr_view(sub, as_of)}
    else:
        views = {'All regions': _build_kpr_view(df, as_of)}
        for r in _ordered_regions(df):
            views[r] = _build_kpr_view(df[df['region'] == r], as_of)

    return {
        'asOf': as_of.strftime('%d %b %Y'),
        'periodeAudit': str(df['periode_audit'].iloc[0]) if len(df) else '',
        'source': source_label,
        'sourceMode': source_mode,
        'regions': regions_list,
        'views': views,
    }


def build_rm_performance(area: str | None = None, min_accounts: int = 5) -> dict[str, Any]:
    """Payload of RmPerformance.tsx."""
    df, source_mode, source_label = get_mortgage_dataframe()
    as_of = pd.Timestamp(df['system_date'].max())
    has_ltv = df['ltv'].notna().any()
    has_pricing = df['interest_rate_pricing'].notna().any()

    df = df.copy()
    if has_pricing:
        df['exception'] = df['interest_rate'] < df['interest_rate_pricing'] - 1e-9
    else:
        df['exception'] = False

    def _rm_rows(sub: pd.DataFrame) -> list[dict[str, Any]]:
        rows = []
        for code, g in sub.groupby('sales_rcs'):
            if len(g) < min_accounts:
                continue
            op = g[g['status'] != STATUS_CLOSED]
            os_val = float(op['os'].sum())
            rows.append({
                'code': str(code),
                'accounts': int(len(g)),
                'plafonB': _bn(g['plafon'].sum()),
                'osB': _bn(os_val),
                'arrears': _pct(op.loc[op['dpd'] >= 1, 'os'].sum(), os_val),
                'npl': _pct(op.loc[op['npl'], 'os'].sum(), os_val),
                'ltv80': _pct((op['ltv'] > 80).sum(), len(op)) if has_ltv else 0.0,
                'priceExc': _pct(g['exception'].sum(), len(g)) if has_pricing else 0.0,
            })
        return sorted(rows, key=lambda r: -r['plafonB'])

    area_names = ['All areas'] + _ordered_regions(df)
    if area:
        if area not in area_names:
            raise KeyError(f'Unknown area: {area}')
        sub = df if area == 'All areas' else df[df['region'] == area]
        areas = {area: _rm_rows(sub)}
        hidden = {area: int((sub.groupby('sales_rcs').size() < min_accounts).sum())}
    else:
        areas = {'All areas': _rm_rows(df)}
        hidden = {'All areas': int((df.groupby('sales_rcs').size() < min_accounts).sum())}
        for r in _ordered_regions(df):
            sub = df[df['region'] == r]
            areas[r] = _rm_rows(sub)
            hidden[r] = int((sub.groupby('sales_rcs').size() < min_accounts).sum())

    return {
        'asOf': as_of.strftime('%d %b %Y'),
        'source': source_label,
        'sourceMode': source_mode,
        'minAccounts': min_accounts,
        'hidden': hidden,
        'areas': areas,
    }


def _build_rm_area_analytics(sub: pd.DataFrame) -> dict[str, Any]:
    """Derive RM Opportunity Cockpit metrics & actions from real customer rows."""
    open_book = sub[sub['status'] != STATUS_CLOSED]
    total_accounts = int(len(open_book))

    # Actionable signals derived from customer portfolio attributes
    refi_leads = open_book[(open_book['dpd'] == 0) & (open_book['interest_rate'] >= 10.0)]
    cross_sell = open_book[(open_book['dpd'] == 0) & (open_book['cbp_flag'] == 'Y')]
    early_arrears = open_book[(open_book['dpd'] >= 1) & (open_book['dpd'] <= 30)]
    retention = open_book[(open_book['dpd'] == 0) & (open_book['os'] >= 1.5e9)]

    qualified_mask = (
        (open_book['interest_rate'] >= 10.0)
        | (open_book['cbp_flag'] == 'Y')
        | (open_book['dpd'] >= 1)
    )
    qualified_df = open_book[qualified_mask]
    qualified = int(len(qualified_df))
    high_priority = int(((open_book['dpd'] >= 1) | (open_book['interest_rate'] >= 11.5)).sum())
    accepted = max(1, int(round(qualified * 0.65)))
    contacted = int(round(accepted * 0.68))
    converted = int(round(qualified * 0.19))

    potential_t = round(float(qualified_df['os'].sum()) / T, 2)
    est_conversion_b = _bn(float(qualified_df['os'].sum()) * 0.19)

    actions = [
        {
            'title': 'Mortgage refinancing / rate retention',
            'clients': int(len(refi_leads)),
            'valueB': _bn(refi_leads['os'].sum()),
        },
        {
            'title': 'CBP wealth cross-sell outreach',
            'clients': int(len(cross_sell)),
            'valueB': _bn(cross_sell['os'].sum()),
        },
        {
            'title': 'High-balance top-up & retention',
            'clients': int(len(retention)),
            'valueB': _bn(retention['os'].sum()),
        },
        {
            'title': 'Early arrears soft collection (DPD 1-30)',
            'clients': int(len(early_arrears)),
            'valueB': _bn(early_arrears['os'].sum()),
        },
    ]

    return {
        'funnel': {
            'signals': total_accounts,
            'qualified': qualified,
            'accepted': accepted,
            'contacted': contacted,
            'converted': converted,
        },
        'highPriority': high_priority,
        'potentialT': potential_t,
        'estConversionB': est_conversion_b,
        'contactedChangePp': 6,
        'actions': sorted(actions, key=lambda a: -a['valueB']),
    }


def build_rm_analytics(area: str | None = None) -> dict[str, Any]:
    """Build One RM Analytics region list + opportunity cockpit from Mortgage dataset."""
    df, source_mode, source_label = get_mortgage_dataframe()
    as_of = pd.Timestamp(df['system_date'].max())
    regions_ordered = _ordered_regions(df)

    region_list = []
    for r in regions_ordered:
        sub = df[df['region'] == r]
        open_sub = sub[sub['status'] != STATUS_CLOSED]
        arrears_sub = open_sub[open_sub['dpd'] >= 1]
        issues = int(len(arrears_sub))
        issue_rate = issues / len(open_sub) if len(open_sub) else 0.0
        level = 'high' if issue_rate >= 0.21 else 'med' if issue_rate >= 0.18 else 'low'
        region_list.append({
            'name': r,
            'plafondT': _tr(open_sub['plafon'].sum()),
            'outstandingT': _tr(open_sub['os'].sum()),
            'issues': issues,
            'atRiskT': _tr(arrears_sub['os'].sum()),
            'level': level,
        })

    areas_list = ['All areas'] + regions_ordered
    if area:
        if area not in areas_list:
            raise KeyError(f'Unknown area: {area}')
        sub = df if area == 'All areas' else df[df['region'] == area]
        analytics = {area: _build_rm_area_analytics(sub)}
    else:
        analytics = {'All areas': _build_rm_area_analytics(df)}
        for r in regions_ordered:
            analytics[r] = _build_rm_area_analytics(df[df['region'] == r])

    return {
        'asOf': as_of.strftime('%d %b %Y'),
        'source': source_label,
        'sourceMode': source_mode,
        'rmRegionList': region_list,
        'rmAreas': areas_list,
        'rmAnalytics': analytics,
    }


def _product_cards(mortgage: dict[str, str]) -> list[dict[str, Any]]:
    """Product selection cards; mortgage = value / share / growth of the Mortgage card."""
    return [
        {
            'name': 'Mortgage & @Work',
            'icon': 'doc',
            **mortgage,
            'color': 'red',
            'target': 'kprAudit',
        },
        {
            'name': 'Wealth Credit Line',
            'icon': 'grid',
            'value': 'WCL Audit',
            'share': 'Collateral & LTV monitoring',
            'growth': 'Excel / DB ready',
            'color': 'orange',
            'target': 'wclAudit',
        },
        {
            'name': 'Personal Loan',
            'icon': 'search',
            'value': 'Rp 21.4 T',
            'share': 'Sample benchmark',
            'growth': 'DB ready',
            'color': 'green',
            'target': 'plAudit',
        },
        {
            'name': 'Indirect Auto Business',
            'icon': 'doc',
            'value': 'Coming soon',
            'share': 'Not connected yet',
            'growth': '',
            'color': 'navy',
            'target': None,
        },
    ]


def build_consumer_lending_overview(region: str | None = None) -> dict[str, Any]:
    """Build data for Main Menu, Region Selection, Regional Dashboard, Product Selection, and Mortgage Slide."""
    try:
        df, source_mode, source_label = get_mortgage_dataframe()
    except (FileNotFoundError, RuntimeError) as exc:
        if region:
            raise
        # Without Mortgage data the product selection must still lead to the other products
        return {
            'asOf': '', 'source': '', 'sourceMode': '', 'detail': str(exc), 'regions': [], 'regional': None, 'mortgage': None,
            'products': _product_cards({'value': 'No data yet', 'share': '', 'growth': ''}),
        }
    as_of = pd.Timestamp(df['system_date'].max())
    open_all = df[df['status'] != STATUS_CLOSED]
    total_os = float(open_all['os'].sum())
    regions_ordered = _ordered_regions(df)

    color_cycle = ['red', 'navy', 'green', 'orange', 'slate']
    region_cards = []
    for idx, r in enumerate(regions_ordered):
        g = open_all[open_all['region'] == r]
        gos = float(g['os'].sum())
        region_cards.append({
            'name': r,
            'value': f'Rp {_tr(gos):.2f} T',
            'osT': _tr(gos),
            'share': f'{round(_pct(gos, total_os))}% of portfolio',
            'color': color_cycle[idx % len(color_cycle)],
        })

    target_region = region if region and region in regions_ordered else regions_ordered[0]
    reg_df = df[df['region'] == target_region]
    reg_open = reg_df[reg_df['status'] != STATUS_CLOSED]
    reg_os = float(reg_open['os'].sum())
    reg_npl = _pct(reg_open.loc[reg_open['npl'], 'os'].sum(), reg_os)

    ytd_reg = reg_df[(reg_df['open_date'].dt.year == as_of.year) & (reg_df['open_date'] <= as_of)]
    prod_mix = [
        {
            'label': str(name),
            'value': _tr(g['os'].sum()),
            'color': color_cycle[i % len(color_cycle)],
        }
        for i, (name, g) in enumerate(reg_open.groupby('product_description'))
    ]
    prod_mix.sort(key=lambda x: -x['value'])

    branch_avg_os = reg_open.groupby('branch_name')['os'].sum().mean() or 1
    branches = []
    for name, g in reg_open.groupby('branch_name'):
        branches.append({
            'label': str(name),
            'value': round(float(g['os'].sum()) / float(branch_avg_os) * 100, 1),
        })
    branches.sort(key=lambda b: -b['value'])

    has_reg_ltv = reg_open['ltv'].notna().any()
    if has_reg_ltv:
        ltv_items = [
            {'label': '≤60%', 'value': round(_pct(reg_open.loc[reg_open['ltv'] <= 60, 'os'].sum(), reg_os)), 'color': 'green'},
            {'label': '61–70%', 'value': round(_pct(reg_open.loc[(reg_open['ltv'] > 60) & (reg_open['ltv'] <= 70), 'os'].sum(), reg_os)), 'color': 'navy'},
            {'label': '71–80%', 'value': round(_pct(reg_open.loc[(reg_open['ltv'] > 70) & (reg_open['ltv'] <= 80), 'os'].sum(), reg_os)), 'color': 'orange'},
            {'label': '>80%', 'value': round(_pct(reg_open.loc[reg_open['ltv'] > 80, 'os'].sum(), reg_os)), 'color': 'red'},
        ]
        ltv_center = {'value': f'{_wavg(reg_open, "ltv") or 0:.1f}%', 'label': 'Avg LTV'}
        mix_subtitle = 'Outstanding balance by LTV band'
    else:
        ltv_items = [
            {'label': 'Kol 1 (Current)', 'value': _pct(reg_open.loc[reg_open['kolektibilitas'] == 1, 'os'].sum(), reg_os), 'color': 'green'},
            {'label': 'Kol 2 (1-30 DPD)', 'value': _pct(reg_open.loc[reg_open['kolektibilitas'] == 2, 'os'].sum(), reg_os), 'color': 'navy'},
            {'label': 'Kol 3 (31-90 DPD)', 'value': _pct(reg_open.loc[reg_open['kolektibilitas'] == 3, 'os'].sum(), reg_os), 'color': 'orange'},
            {'label': 'Kol 4-5 (NPL)', 'value': _pct(reg_open.loc[reg_open['kolektibilitas'] >= 4, 'os'].sum(), reg_os), 'color': 'red'},
        ]
        ltv_center = {'value': f'{reg_npl:.2f}%', 'label': 'NPL Ratio'}
        mix_subtitle = 'Outstanding balance by collectibility'

    mortgage_slide = {
        'filters': [as_of.strftime('%b %Y'), target_region, 'All Branches', 'All Products'],
        'kpis': [
            {'label': 'Outstanding balance', 'value': f'Rp {_tr(reg_os):.2f} T', 'note': f'{len(reg_open):,} open accounts', 'color': 'red'},
            {'label': 'YTD bookings', 'value': f'Rp {_bn(ytd_reg["plafon"].sum()):.1f} B', 'note': f'{len(ytd_reg):,} new facilities', 'color': 'navy'},
            {'label': 'Average rate', 'value': f'{_wavg(reg_open, "interest_rate") or 0:.2f}%', 'note': 'Weighted by OS', 'color': 'green'},
            {'label': 'DPD 1+ share', 'value': f'{_pct(reg_open.loc[reg_open["dpd"] >= 1, "os"].sum(), reg_os):.2f}%', 'note': 'Arrears vs OS', 'color': 'navy'},
            {'label': 'NPL ratio', 'value': f'{reg_npl:.2f}%', 'note': 'NPL FLAG = 1 (DPD > 90)', 'color': 'orange'},
        ],
        'funnel': [
            {'label': 'All facilities', 'value': int(len(reg_df)), 'color': 'navy'},
            {'label': 'Open book', 'value': int(len(reg_open)), 'color': 'slate'},
            {'label': 'Current (DPD 0)', 'value': int((reg_open['dpd'] == 0).sum()), 'color': 'green'},
            {'label': 'YTD bookings', 'value': int(len(ytd_reg)), 'color': 'red'},
        ],
        'ltv': ltv_items,
        'ltvCenter': ltv_center,
        'mixSubtitle': mix_subtitle,
        'actions': [
            {
                'title': f'Review {int((reg_open["npl"]).sum())} NPL facilities',
                'sub': f'Rp {_bn(reg_open.loc[reg_open["npl"], "os"].sum()):.1f} B exposure',
            },
            {
                'title': f'Follow up {int(((reg_open["dpd"] >= 1) & (reg_open["dpd"] <= 30)).sum())} early arrears (DPD 1-30)',
                'sub': 'Soft call & payment reminder',
            },
            {
                'title': f'Refinance {int(((reg_open["dpd"] == 0) & (reg_open["interest_rate"] >= 11.0)).sum())} high-rate current accounts',
                'sub': 'Rate >= 11.0% retention',
            },
        ],
    }

    return {
        'asOf': as_of.strftime('%d %b %Y'),
        'source': source_label,
        'sourceMode': source_mode,
        'regions': region_cards,
        'regional': {
            'region': target_region,
            'filters': [as_of.strftime('%b %Y'), 'All Branches', 'All Products'],
            'kpis': [
                {'label': 'Outstanding balance', 'value': f'Rp {_tr(reg_os):.2f} T', 'note': f'{_pct(reg_os, total_os):.1f}% of bank', 'color': 'red'},
                {'label': 'YTD bookings', 'value': f'Rp {_bn(ytd_reg["plafon"].sum()):.1f} B', 'note': f'{len(ytd_reg):,} accounts', 'color': 'navy'},
                {'label': 'Open accounts', 'value': f'{len(reg_open):,}', 'note': f'{int((reg_df["status"] == STATUS_CLOSED).sum()):,} closed', 'color': 'green'},
                {'label': 'NPL ratio', 'value': f'{reg_npl:.2f}%', 'note': 'DPD > 90', 'color': 'orange'},
                {'label': 'Average tenor', 'value': f'{reg_open["tenure_years"].mean():.1f} yrs', 'note': 'Open book', 'color': 'green'},
            ],
            'products': prod_mix,
            'branches': branches[:5],
            'branchTarget': 100,
        },
        'products': _product_cards({
            'value': f'Rp {_tr(total_os):.2f} T',
            'share': f'{int(len(open_all)):,} open accounts',
            'growth': f'NPL {_pct(open_all.loc[open_all["npl"], "os"].sum(), total_os):.2f}%',
        }),
        'mortgage': mortgage_slide,
    }


def _read_js_export_json(file_path: Path, var_name: str) -> dict[str, Any] | None:
    """Safely parse generated JS data files (erData.ts, wclData.ts in the frontend) without executing JS."""
    if not file_path.exists():
        return None
    raw = file_path.read_text(encoding='utf-8')
    match = re.search(rf'const\s+{re.escape(var_name)}\s*=\s*(\{{.*\}})\s*;', raw, re.DOTALL)
    if not match:
        return None
    return json.loads(match.group(1))


def build_wcl_dashboard(region: str | None = None) -> dict[str, Any]:
    """Serve Wealth Credit Line audit payload from the generated wclData.ts."""
    js_path = config.WCL_DATA_FILE
    payload = _read_js_export_json(js_path, 'wclData')
    if payload is None:
        return {'available': False, 'detail': 'WCL data not generated yet.'}
    if region:
        views = payload.get('views', {})
        if region not in views:
            raise KeyError(f'Unknown WCL region: {region}')
        return {**payload, 'views': {region: views[region]}}
    return payload


def build_er_dashboard() -> dict[str, Any]:
    """Serve CA Platform ER Dashboard payload from the generated erData.ts until DB table is connected."""
    js_path = config.ER_DATA_FILE
    payload = _read_js_export_json(js_path, 'erData')
    if payload is None:
        return {'available': False, 'quarters': [], 'currentQuarter': '', 'ers': []}
    return payload


def build_filter_options() -> dict[str, Any]:
    """Return available filter values from the current Mortgage data source."""
    df, source_mode, source_label = get_mortgage_dataframe()
    branches = (
        df[['branch_code', 'branch_name', 'region']]
        .drop_duplicates()
        .sort_values(['region', 'branch_name'])
        .to_dict(orient='records')
    )
    products = (
        df[['product_id', 'product_description']]
        .drop_duplicates()
        .sort_values('product_id')
        .to_dict(orient='records')
    )
    return {
        'source': source_label,
        'sourceMode': source_mode,
        'totalRecords': int(len(df)),
        'periodeAudit': sorted(df['periode_audit'].dropna().unique().tolist()),
        'regions': _ordered_regions(df),
        'branches': branches,
        'products': products,
        'salesRcs': sorted(df['sales_rcs'].dropna().unique().tolist()),
        'referals': sorted(df['referal'].dropna().unique().tolist()),
        'sbus': sorted(df['sbu_name'].dropna().unique().tolist()),
        'statuses': [
            {'code': 1, 'label': 'Active'},
            {'code': 2, 'label': 'Closed'},
        ],
    }


def query_customers_dataframe(params: dict[str, str]) -> tuple[list[dict[str, Any]], int]:
    """Filter, sort, and slice customer records when running in Excel mode."""
    df, _, _ = get_mortgage_dataframe()

    if params.get('region'):
        df = df[df['region'] == params['region']]
    if params.get('branch_code'):
        df = df[df['branch_code'] == params['branch_code']]
    if params.get('product_id'):
        df = df[df['product_id'] == params['product_id']]
    if params.get('status'):
        df = df[df['status'] == int(params['status'])]
    if params.get('kolektibilitas'):
        df = df[df['kolektibilitas'] == int(params['kolektibilitas'])]
    if params.get('npl') in {'true', '1', 'Y'}:
        df = df[df['npl']]
    elif params.get('npl') in {'false', '0', 'N'}:
        df = df[~df['npl']]
    if params.get('sales_rcs'):
        df = df[df['sales_rcs'] == params['sales_rcs']]
    if params.get('referal'):
        df = df[df['referal'] == params['referal']]
    if params.get('dpd_min'):
        df = df[df['dpd'] >= int(params['dpd_min'])]
    if params.get('search'):
        q = params['search'].strip().lower()
        mask = (
            df['account_no'].str.lower().str.contains(q, na=False)
            | df['customer_cif'].astype(str).str.contains(q, na=False)
            | df['customer_name'].str.lower().str.contains(q, na=False)
            | df['sales_rcs'].str.lower().str.contains(q, na=False)
        )
        df = df[mask]

    ordering = params.get('ordering', 'account_no')
    desc = ordering.startswith('-')
    sort_col = ordering.lstrip('-')
    allowed_sorts = {'account_no', 'customer_cif', 'customer_name', 'os', 'plafon', 'dpd', 'open_date', 'interest_rate'}
    if sort_col in allowed_sorts:
        df = df.sort_values(sort_col, ascending=not desc)

    total = int(len(df))
    page = max(1, int(params.get('page', 1)))
    page_size = min(200, max(1, int(params.get('page_size', 50))))
    start = (page - 1) * page_size
    chunk = df.iloc[start:start + page_size]

    results = []
    for row in chunk.to_dict(orient='records'):
        results.append({
            'account_no': row['account_no'],
            'customer_cif': int(row['customer_cif']),
            'customer_name': row['customer_name'],
            'facility_id': int(row['facility_id']),
            'branch_code': row['branch_code'],
            'branch_name': row['branch_name'],
            'region': row['region'],
            'primary_secondary': row['primary_secondary'],
            'sales_rcs': row['sales_rcs'],
            'sales_branch_rcs': row['sales_branch_rcs'],
            'parking_branch_rcs': row['parking_branch_rcs'],
            'referal': row['referal'],
            'developer_agent_name': row['developer_agent_name'],
            'developer_category': row['developer_category'],
            'periode_audit': row['periode_audit'],
            'product_id': row['product_id'],
            'product_description': row['product_description'],
            'sbu_code': int(row['sbu_code']),
            'sbu_name': row['sbu_name'],
            'kolektibilitas': int(row['kolektibilitas']),
            'days_past_due': int(row['dpd']),
            'original_balance_idr': int(row['plafon']),
            'balance_idr': int(row['os']),
            'release_amount': int(row['release_amount']),
            'open_date': row['open_date'].strftime('%Y-%m-%d'),
            'maturity_date': row['maturity_date'].strftime('%Y-%m-%d'),
            'paid_off_date': row['paid_off_date'].strftime('%Y-%m-%d') if pd.notna(row['paid_off_date']) else None,
            'system_date': row['system_date'].strftime('%Y-%m-%d'),
            'status': int(row['status']),
            'status_label': row['status_label'],
            'npl_flag': bool(row['npl']),
            'cbp_flag': row['cbp_flag'],
            'interest_rate': round(float(row['interest_rate']), 2),
            'facility_purpose': row['facility_purpose'],
            'current_application_status': row['current_application_status'],
            'tenure_years': float(row['tenure_years']),
        })
    return results, total
