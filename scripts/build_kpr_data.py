"""
Builds src/kprData.js from the mortgage (KPR) audit extract.

Usage (from the my-app folder):
    npm run data:kpr                      (or: py scripts/build_kpr_data.py)
Reads the SQL Server view MORTGAGE_VIEW in scripts/db_settings.py (columns: sql/mortgage_view_template.sql).
An Excel file with the same columns still works:  py scripts/build_kpr_data.py --source excel "data/File.xlsx"
The Django API in backend/ calls build_payload() below, so both use the same calculations.

Needs: pandas and openpyxl  (py -m pip install --user pandas openpyxl)

Definitions used (change them here, the dashboard follows):
  - Open book          : Status is not 'Closed' (Active + Restructured)
  - Outstanding (OS)   : sum of Balance_Equivalent_IDR, open book
  - NPL                : NPL Flag = 'Y' (Kol 3-5), as % of OS
  - Arrears / DPD 1+   : Days_Past_Due >= 1
  - DPD 30+            : Days_Past_Due > 30
  - Vintage            : year of Open_Date
  - Pricing exception  : Interest Rate below Interest Rate from Pricing
  - YTD / YoY          : bookings (Open_Date, plafond) from 1 Jan to the as-of date,
                         compared with the same period one year earlier
  - Region             : the 6 CA Platform regions, mapped from Area (see AREA_TO_REGION).
                         Accounts at Syariah branches count under 'Syariah' only.
All money is stored in Rp billion (B). Percentages are stored as numbers (2.31 = 2.31%).
"""
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import db_connection as D  # noqa: E402  (pyodbc itself is only imported when connecting)
import db_settings as S  # noqa: E402
from excel_finder import find_excel  # noqa: E402

# Columns this script and build_rm_data.py read (view and Excel must have them all)
KPR_COLUMNS = [
    'Balance_Equivalent_IDR', 'Original_Balance_Equivalent_IDR/ Plafon', 'Days_Past_Due', 'Area',
    'Branch (Syariah/Konvensional)', 'Branch_Name', 'Customer_CIF', 'Facility_Tenure', 'Interest Rate',
    'Interest Rate Flag', 'Interest Rate from Pricing', 'Kolektibilitas', 'Maturity_Date', 'NPL Flag', 'Open_Date',
    'Paid_Off_Date', 'Periode Audit/As of', 'Primary/Secondary', 'Product_Description', 'Referal',
    'Sales Name_With Branch', 'Status', 'LTV', 'Sales RCS',
]
NUMERIC_COLUMNS = ['Balance_Equivalent_IDR', 'Original_Balance_Equivalent_IDR/ Plafon', 'Days_Past_Due',
                   'Facility_Tenure', 'Interest Rate', 'Interest Rate from Pricing', 'Kolektibilitas', 'LTV']
DATE_COLUMNS = ['Open_Date', 'Maturity_Date', 'Paid_Off_Date', 'Periode Audit/As of']
AREA_TO_REGION = {
    'Area Jakarta': 'Jakarta', 'Area Tangerang': 'Jakarta', 'Area Bekasi': 'Jakarta',
    'Area Bandung': 'Jabar & Jateng', 'Area Semarang': 'Jabar & Jateng', 'Area Yogyakarta': 'Jabar & Jateng',
    'Area Surabaya': 'Jawa Timur & Bali Nusra', 'Area Malang': 'Jawa Timur & Bali Nusra', 'Area Bali': 'Jawa Timur & Bali Nusra',
    'Area Medan': 'Sumatera', 'Area Palembang': 'Sumatera', 'Area Pekanbaru': 'Sumatera',
    'Area Makassar': 'Indonesia Timur & Kalimantan',
}
REGIONS = ['Jakarta', 'Indonesia Timur & Kalimantan', 'Sumatera', 'Jawa Timur & Bali Nusra', 'Jabar & Jateng', 'Syariah']
B = 1e9


def pct(part, whole):
    return round(float(part) / float(whole) * 100, 2) if whole else 0.0


def bn(x):
    return round(float(x) / B, 1)


def wavg(df, col):
    w = df['os'].sum()
    return round(float((df[col] * df['os']).sum() / w), 2) if w else 0.0


def load_source(source=None, path=None):
    """(prepared accounts, source name). source: 'excel' | 'database' | None (= DATA_SOURCE in db_settings.py)."""
    if D.pick_source(source) == 'excel':
        src, sheet = find_excel(KPR_COLUMNS, 'Mortgage (KPR)', path)
        return prepare(pd.read_excel(src, sheet_name=sheet)), src.name
    conn = D.connect('MORTGAGE_VIEW')
    try:
        print(f'Mortgage: reading {S.MORTGAGE_VIEW} on {S.SERVER}/{S.DATABASE}')
        df = D.read_accounts(conn, S.MORTGAGE_VIEW, KPR_COLUMNS, ['Customer_CIF'], NUMERIC_COLUMNS)
    finally:
        conn.close()
    return prepare(df), f'{S.DATABASE}.{S.MORTGAGE_VIEW}'


def prepare(df):
    df.columns = [str(c).strip() for c in df.columns]
    for c in DATE_COLUMNS:
        df[c] = pd.to_datetime(df[c])
    df = df.rename(columns={
        'Balance_Equivalent_IDR': 'os',
        'Original_Balance_Equivalent_IDR/ Plafon': 'plafon',
        'Days_Past_Due': 'dpd',
    })
    df['region'] = df['Area'].map(AREA_TO_REGION)
    df.loc[df['Branch (Syariah/Konvensional)'] == 'Syariah', 'region'] = 'Syariah'
    missing = df.loc[df['region'].isna(), 'Area']
    if len(missing):
        raise SystemExit(f'{len(missing)} rows have an Area not listed in AREA_TO_REGION: {sorted(missing.astype(str).unique())}')
    df['area'] = df['Area'].str.replace('Area ', '', regex=False)
    df['npl'] = df['NPL Flag'].eq('Y')
    df['vintage'] = df['Open_Date'].dt.year
    df['exception'] = df['Interest Rate'] < df['Interest Rate from Pricing'] - 1e-9
    return df


def bucket(d):
    if d == 0:
        return 'Current'
    if d <= 30:
        return '1-30'
    if d <= 60:
        return '31-60'
    if d <= 90:
        return '61-90'
    return '>90'


def breakdown_unit(sub):
    """Rows shown in the 'Region & area' tables: regions for the whole bank,
    areas inside one region, branches inside Syariah."""
    if sub['region'].nunique() > 1:
        return 'region', 'area'
    if sub['region'].iloc[0] == 'Syariah':
        return 'Branch_Name', 'Branch_Name'
    return 'area', 'Branch_Name'


def build(all_df, as_of):
    df = all_df[all_df['Status'] != 'Closed']
    os_total = df['os'].sum()
    book = df.copy()
    book['bucket'] = book['dpd'].map(bucket)
    row_key, worst_key = breakdown_unit(book)

    # ---------- shared pieces ----------
    def unit_rows(metric):
        rows = []
        for name, g in book.groupby(row_key):
            gos = g['os'].sum()
            worst = (g.groupby(worst_key)[['os', 'npl', 'dpd']]
                      .apply(lambda x: pct(x.loc[x[metric], 'os'].sum() if metric == 'npl'
                                           else x.loc[x['dpd'] > 30, 'os'].sum(), x['os'].sum()))
                      .sort_values(ascending=False))
            rows.append({
                'name': name,
                'osB': bn(gos),
                'accounts': int(len(g)),
                'npl': pct(g.loc[g['npl'], 'os'].sum(), gos),
                'dpd1': pct(g.loc[g['dpd'] >= 1, 'os'].sum(), gos),
                'dpd30': pct(g.loc[g['dpd'] > 30, 'os'].sum(), gos),
                'kol2': pct(g.loc[g['Kolektibilitas'] == 2, 'os'].sum(), gos),
                'arrearsAccounts': int((g['dpd'] >= 1).sum()),
                'worstName': str(worst.index[0]),
                'worstValue': float(worst.iloc[0]),
            })
        return sorted(rows, key=lambda r: -r['osB'])

    # ---------- audit page ----------
    kol = [{'label': f'Kol {k}', 'value': pct(book.loc[book['Kolektibilitas'] == k, 'os'].sum(), os_total)} for k in range(1, 6)]

    vint = []
    for y in range(2020, 2027):
        g = book[book['vintage'] == y]
        if len(g):
            vint.append({'label': f'Vintage {y}', 'value': pct(g.loc[g['npl'], 'os'].sum(), g['os'].sum()), 'accounts': int(len(g))})

    products = []
    for name, g in book.groupby('Product_Description'):
        gos = g['os'].sum()
        products.append({
            'name': name, 'osB': bn(gos), 'share': pct(gos, os_total),
            'npl': pct(g.loc[g['npl'], 'os'].sum(), gos),
            'rate': wavg(g, 'Interest Rate'),
            'tenor': round(float(g['Facility_Tenure'].mean()), 1),
        })
    products.sort(key=lambda r: -r['osB'])

    prop = []
    for name, g in book.groupby('Primary/Secondary'):
        gos = g['os'].sum()
        prop.append({'name': name, 'share': pct(gos, os_total), 'npl': pct(g.loc[g['npl'], 'os'].sum(), gos),
                     'ltv': wavg(g, 'LTV'), 'rate': wavg(g, 'Interest Rate')})

    channels = []
    for name, g in book.groupby('Referal'):
        gos = g['os'].sum()
        channels.append({'name': name, 'share': pct(gos, os_total), 'npl': pct(g.loc[g['npl'], 'os'].sum(), gos)})
    channels.sort(key=lambda r: -r['share'])

    # sales: bookings use all accounts (closed ones were still booked)
    ad = all_df
    asof = pd.Timestamp(as_of)
    ytd = ad[(ad['Open_Date'].dt.year == asof.year) & (ad['Open_Date'] <= asof)]
    # Same period last year: 1 Jan to the same day/month, one year earlier
    asof_ly = asof - pd.DateOffset(years=1)
    ytd_ly = ad[(ad['Open_Date'].dt.year == asof_ly.year) & (ad['Open_Date'] <= asof_ly)]
    last_m = (asof.to_period('M') - 1)
    prev_m = last_m - 1
    month_book = ad.groupby(ad['Open_Date'].dt.to_period('M'))['plafon'].sum()
    months = pd.period_range(last_m - 11, last_m, freq='M')
    monthly = [{'label': m.strftime('%b'), 'valueB': bn(month_book.get(m, 0)),
                'lastYearB': bn(month_book.get(m - 12, 0))} for m in months]
    lm, pm = month_book.get(last_m, 0), month_book.get(prev_m, 0)
    lm_ly = month_book.get(last_m - 12, 0)
    early_payoff = ad[(ad['Status'] == 'Closed') & ad['Paid_Off_Date'].notna() & (ad['Paid_Off_Date'] < ad['Maturity_Date'])]

    ly_by_unit = ytd_ly.groupby(row_key)['plafon'].sum()
    by_region_book = []
    for name, g in ytd.groupby(row_key):
        ly = ly_by_unit.get(name, 0)
        by_region_book.append({'name': name, 'bookingB': bn(g['plafon'].sum()), 'accounts': int(len(g)),
                               'arrears': pct((g['dpd'] >= 1).sum(), len(g)),
                               'lastYearB': bn(ly), 'yoy': pct(g['plafon'].sum() - ly, ly) if ly else None})
    by_region_book.sort(key=lambda r: -r['bookingB'])

    ly_by_rm = ytd_ly.groupby('Sales Name_With Branch')['plafon'].sum()
    rms = []
    for name, g in ytd.groupby('Sales Name_With Branch'):
        ly = ly_by_rm.get(name, 0)
        rms.append({'name': name, 'bookingB': bn(g['plafon'].sum()), 'accounts': int(len(g)),
                    'arrears': pct((g['dpd'] >= 1).sum(), len(g)), 'exception': pct(g['exception'].sum(), len(g)),
                    'lastYearB': bn(ly), 'yoy': pct(g['plafon'].sum() - ly, ly) if ly else None})
    rms.sort(key=lambda r: -r['bookingB'])

    audit = {
        'summary': {
            'osB': bn(os_total),
            'debtors': int(book['Customer_CIF'].nunique()),
            'accounts': int(len(book)),
            'npl': pct(book.loc[book['npl'], 'os'].sum(), os_total),
            'rate': wavg(book, 'Interest Rate'),
            'ltv': wavg(book, 'LTV'),
            'plafonB': bn(book['plafon'].sum()),
        },
        'kol': kol,
        'vintage': vint,
        'products': products,
        'units': unit_rows('npl'),
        'property': prop,
        'channels': channels,
        'sales': {
            'ytdB': bn(ytd['plafon'].sum()), 'ytdAccounts': int(len(ytd)),
            'ytdLastYearB': bn(ytd_ly['plafon'].sum()),
            'ytdYoy': pct(ytd['plafon'].sum() - ytd_ly['plafon'].sum(), ytd_ly['plafon'].sum()) if len(ytd_ly) else None,
            'ytdLabel': asof.strftime('%d %b %Y'), 'ytdLastYearLabel': asof_ly.strftime('%d %b %Y'),
            'lastMonthYoy': pct(lm - lm_ly, lm_ly) if lm_ly else None,
            'lastMonthLabel': last_m.strftime('%b %Y'), 'lastMonthB': bn(lm),
            'momPct': pct(lm - pm, pm) if pm else 0.0,
            'earlyArrears': pct((ytd['dpd'] >= 1).sum(), len(ytd)),
            'earlyPayoff': pct(len(early_payoff), len(ad)),
            'exception': pct(ytd['exception'].sum(), len(ytd)),
            'monthly': monthly,
            'byUnit': by_region_book,
            'topRms': rms[:5],
        },
    }

    # ---------- collection page ----------
    handling = {'1-30': 'Soft call, SMS', '31-60': 'Telecollection, visit', '61-90': 'Visit, restructuring', '>90': 'Remedial, execution'}
    buckets = []
    for b in ['Current', '1-30', '31-60', '61-90', '>90']:
        g = book[book['bucket'] == b]
        buckets.append({'name': b, 'accounts': int(len(g)), 'osB': bn(g['os'].sum()),
                        'share': pct(g['os'].sum(), os_total), 'handling': handling.get(b, '')})

    def seg(label, mask):
        g = book[mask]
        return {'label': label, 'value': pct(g.loc[g['dpd'] > 30, 'os'].sum(), g['os'].sum()), 'accounts': int(len(g))}

    segments = [seg('Primary', book['Primary/Secondary'] == 'Primary'),
                seg('Secondary', book['Primary/Secondary'] == 'Secondary')]
    for flag in ['Fixed', 'Fixed then Floating', 'Floating']:
        segments.append(seg(flag, book['Interest Rate Flag'] == flag))
    ch = sorted([seg(f'Channel: {c}', book['Referal'] == c) for c in book['Referal'].unique()], key=lambda s: -s['value'])
    segments += [ch[0], ch[-1]]
    vs = sorted([seg(f'Vintage {y}', book['vintage'] == y) for y in range(2020, 2027) if (book['vintage'] == y).any()],
                key=lambda s: -s['value'])
    segments.append(vs[0])

    rs = book[book['Status'] == 'Restructured']
    restr_by_product = []
    for name, g in rs.groupby('Product_Description'):
        restr_by_product.append({'name': name, 'accounts': int(len(g)),
                                 'performing': pct((g['dpd'] == 0).sum(), len(g)),
                                 'redefault': pct((g['dpd'] > 0).sum(), len(g))})
    restr_by_product.sort(key=lambda r: -r['accounts'])

    arrears = book[book['dpd'] >= 1]
    collection = {
        'summary': {
            'arrearsB': bn(arrears['os'].sum()), 'arrearsShare': pct(arrears['os'].sum(), os_total),
            'arrearsAccounts': int(len(arrears)),
            'dpd30': pct(book.loc[book['dpd'] > 30, 'os'].sum(), os_total),
            'npl': audit['summary']['npl'],
        },
        'buckets': buckets,
        'units': sorted(unit_rows('dpd30'), key=lambda r: -r['dpd30']),
        'segments': segments,
        'restructuring': {
            'osB': bn(rs['os'].sum()), 'share': pct(rs['os'].sum(), os_total), 'accounts': int(len(rs)),
            'redefault': pct((rs['dpd'] > 0).sum(), len(rs)), 'byProduct': restr_by_product,
        },
    }
    labels = {'region': 'Region', 'area': 'Area', 'Branch_Name': 'Branch'}
    return {'audit': audit, 'collection': collection, 'unitLabel': labels[row_key], 'worstLabel': labels[worst_key]}


def build_payload(source=None, path=None):
    """Everything the Mortgage pages show, as a plain dict. Used by main() below and by the Django API."""
    df, name = load_source(source, path)
    as_of = df['Periode Audit/As of'].max()
    views = {'All regions': build(df, as_of)}
    has_open = set(df.loc[df['Status'] != 'Closed', 'region'])   # a region without open accounts has nothing to show
    regions = [r for r in REGIONS if r in has_open]
    for r in regions:
        views[r] = build(df[df['region'] == r], as_of)
    return {
        'asOf': as_of.strftime('%d %b %Y'),
        'source': name,
        'rows': int(len(df)),
        'regions': ['All regions'] + regions,
        'views': views,
    }


def main():
    source, args = D.cli_args()
    payload = build_payload(source, args[0] if args else None)
    out = Path(args[1] if len(args) > 1 else Path(__file__).resolve().parent.parent / 'src' / 'kprData.js')
    out.write_text(
        '// GENERATED by scripts/build_kpr_data.py from ' + payload['source'] + '. Do not edit by hand.\n'
        'const kprData = ' + json.dumps(payload, indent=1, ensure_ascii=False) + ';\n\nexport default kprData;\n',
        encoding='utf-8')
    print(f'Wrote {out} ({len(payload["views"])} views, as of {payload["asOf"]})')


if __name__ == '__main__':
    main()
