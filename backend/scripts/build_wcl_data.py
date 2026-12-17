"""
Builds frontend/src/features/wcl/data/wclData.ts for the Wealth Credit Line audit dashboard.

Usage (npm in the frontend folder, py in the backend folder):
    npm run data:wcl                      (or: py scripts/build_wcl_data.py)
The Wealth Credit Line Excel is found in the data folder by its columns (WCL_COLUMNS), whatever its file or
sheet name. A path can still be given:  py scripts/build_wcl_data.py "data/My WCL file.xlsx"

Needs: pandas and openpyxl  (py -m pip install --user pandas openpyxl)

Definitions (change them here, the dashboard follows):
  - Active facility    : Status = 'Active' (inactive facilities have no outstanding)
  - Outstanding (OS)   : 'Outstanding Balance in IDR'
  - Limit              : 'Plafond/ Drawing Limit in IDR'
  - NPL                : Kolektibilitas 3-5, as % of OS
  - Past due           : DPD >= 1
  - Averages (rate, LTV, utilization) are weighted by OS
  - Region             : the 6 CA Platform regions, mapped from Branch_Name (BRANCH_TO_REGION).
                         Syariah facilities (Syariah_or_Konvensional = 'Syariah') count under 'Syariah' only.
                         The file's own 'Mapping Area' is not used.
  - As-of date         : read from the file (read_as_of): the date in the Notes sheet's 'Maturity_Remarks' line
                         ("Facility maturity vs 11 Dec 2026"). Without it: the day after the latest
                         'Matured' Maturity_Date (a warning is printed).
Alerts (active facilities only):
  ltvTrigger   % LTV above % Top Up Trigger
  ltv100       % LTV above 100% (outstanding larger than collateral value)
  overlimit    Utlization Rate above 100%
  matured      Maturity_Remarks = 'Matured' and outstanding > 0
  collatBefore Maturity_Collateral earlier than the facility Maturity_Date
  collatAction 'Maturity_Collateral - 14 Obligasi' on or before the as-of date
  pastDue      DPD >= 1
Manager's structure ("Booking" breakdowns; all 1,000 facilities incl. inactive; No Account + Plafond + Outstanding):
  Type       Konven / Syariah                  (Syariah_or_Konvensional)
  Segment    SND = Preferred (SBU WM), PBG = Private Banking (SBU PB)
  Product    PRK = PRK01 + PRS01; PTK = PTK01; PT = PTD01, PTB01, PTA01, PTS01, PAS01
  Plafond    ranges on 'Plafond/ Drawing Limit in IDR' (lower bound included)
  PRK Utilization  bands on 'PRK Utilization Rate' (rekening koran products only)
  Collateral currency: Same Currency -> the loan currency (calculated).
             Cross Currency -> ESTIMATED: foreign-currency loan -> IDR collateral, IDR loan -> USD collateral.
             The file has no collateral-currency column and no 'Deposito Bank CIMB Niaga' collateral.
Money is stored in Rp billion (B); percentages as numbers (2.31 = 2.31%).
"""
import json
import re
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from paths import FEATURES  # noqa: E402
from excel_finder import find_excel  # noqa: E402

# Columns this script reads; used to recognise the Wealth Credit Line Excel in data/.
WCL_COLUMNS = [
    'Outstanding Balance in IDR', 'Plafond/ Drawing Limit in IDR', '% LTV', '% Top Up Trigger', 'Booking Month',
    'Branch_Category', 'Branch_Name', 'CIFNO', 'Collateral_Type', 'Currency', 'DPD', 'Kolektibilitas', 'MTM',
    'Maturity_Collateral', 'Maturity_Collateral - 14 Obligasi', 'Maturity_Date', 'Maturity_Remarks', 'Open_Date',
    'PRK Utilization Rate', 'Plafond Range', 'Product_Description', 'Product_ID', 'Segment_Category', 'Status',
    'Syariah_or_Konvensional', 'TAGGING_CURRENCY', 'Total Collateral', 'Utlization Rate',
]
AS_OF = None  # set in main() from the file, see read_as_of()
B = 1e9
CITY_TO_REGION = {
    'Jakarta': 'Jakarta', 'Tangerang': 'Jakarta', 'Bekasi': 'Jakarta', 'Bogor': 'Jakarta',
    'Bandung': 'Jabar & Jateng', 'Cirebon': 'Jabar & Jateng', 'Semarang': 'Jabar & Jateng',
    'Solo': 'Jabar & Jateng', 'Yogyakarta': 'Jabar & Jateng',
    'Surabaya': 'Jawa Timur & Bali Nusra', 'Malang': 'Jawa Timur & Bali Nusra', 'Denpasar': 'Jawa Timur & Bali Nusra',
    'Medan': 'Sumatera', 'Palembang': 'Sumatera', 'Pekanbaru': 'Sumatera', 'Batam': 'Sumatera',
    'Makassar': 'Indonesia Timur & Kalimantan', 'Manado': 'Indonesia Timur & Kalimantan',
    'Balikpapan': 'Indonesia Timur & Kalimantan',
}
REGIONS = ['Jakarta', 'Indonesia Timur & Kalimantan', 'Sumatera', 'Jawa Timur & Bali Nusra', 'Jabar & Jateng', 'Syariah']
ALERTS = [
    ('ltvTrigger', 'LTV above Top Up Trigger', '% LTV higher than the collateral’s Top Up Trigger'),
    ('ltv100', 'LTV above 100%', 'Outstanding larger than the collateral value'),
    ('overlimit', 'Overlimit', 'Utilization rate above 100% of the limit'),
    ('matured', 'Matured, still outstanding', 'Facility past maturity date with outstanding balance'),
    ('collatBefore', 'Collateral matures before facility', 'Collateral maturity earlier than facility maturity'),
    ('collatAction', 'Collateral action date passed', 'Collateral maturity minus 14 days is on or before the position date'),
    ('pastDue', 'Past due (DPD 1+)', 'At least one day past due'),
]
SEGMENT = {'Preferred': 'SND', 'Private Banking': 'PBG'}
PRODUCT_GROUP = {'PRK01': 'PRK', 'PRS01': 'PRK', 'PTK01': 'PTK',
                 'PTD01': 'PT', 'PTB01': 'PT', 'PTA01': 'PT', 'PTS01': 'PT', 'PAS01': 'PT'}
PLAFOND_RANGES = [('100 Million - 250 Million', 1e8, 2.5e8), ('250 Million - 1 Billion', 2.5e8, 1e9),
                  ('1 Billion - 5 Billion', 1e9, 5e9), ('5 Billion - 10 Billion', 5e9, 1e10),
                  ('10 Billion - 20 Billion', 1e10, 2e10), ('> 20 Billion', 2e10, 1e18)]
PRK_BANDS = [('0% - 20%', 0, 0.2), ('20% - 40%', 0.2, 0.4), ('40% - 60%', 0.4, 0.6), ('60% - 80%', 0.6, 0.8), ('> 80%', 0.8, 99)]
COLLATERAL_NAME = {'Government Bonds': 'GOVERNMENT BOND', 'MLD': 'MARKET LINKED DEPOSIT',
                   'CASA Collateral': 'CASA COLLATERAL',
                   'Surat Berharga Obligasi Korporasi': 'SURATBERHARGA-OBLIGASIKORPORASISELAINCIMBNIAGA'}
# The manager's list, in order. Rows the data cannot fill are shown as 'Not in data'.
COLLATERAL_ROWS = ['GOVERNMENT BOND - IDR', 'GOVERNMENT BOND - USD', 'MARKET LINKED DEPOSIT - IDR', 'MARKET LINKED DEPOSIT - USD',
                   'DEPOSITO BANK CIMB NIAGA - IDR', 'DEPOSITO BANK CIMB NIAGA - USD', 'DEPOSITO BANK CIMB NIAGA - SGD',
                   'DEPOSITO BANK CIMB NIAGA - EUR', 'CASA COLLATERAL - IDR', 'CASA COLLATERAL - USD',
                   'SURATBERHARGA-OBLIGASIKORPORASISELAINCIMBNIAGA - IDR']
LTV_BANDS = [('0-50%', 0, 0.5), ('50-75%', 0.5, 0.75), ('75-90%', 0.75, 0.9), ('90-100%', 0.9, 1.0), ('> 100%', 1.0, 99)]


def pct(part, whole):
    return round(float(part) / float(whole) * 100, 2) if whole else 0.0


def bn(x):
    return round(float(x) / B, 1)


def wavg(g, col, scale=100):
    w = g['os'].sum()
    return round(float((g[col] * g['os']).sum() / w) * scale, 2) if w else 0.0


def read_as_of(path, df):
    """Position date: from the Notes sheet's Maturity_Remarks line, else from the Maturity_Remarks column."""
    with pd.ExcelFile(path) as book:
        for sheet in book.sheet_names:
            for row in pd.read_excel(book, sheet_name=sheet, header=None, nrows=200).values:
                text = ' | '.join(str(x) for x in row if pd.notna(x))
                if 'Maturity_Remarks' in text:
                    m = re.search(r'\b(\d{1,2} [A-Za-z]{3,9} \d{4})\b', text)
                    if m:
                        print(f'Position date {m.group(1)} (sheet "{sheet}": "{text[:80]}")')
                        return pd.Timestamp(m.group(1))
    matured = df.loc[df['Maturity_Remarks'] == 'Matured', 'Maturity_Date']
    if matured.empty:
        raise SystemExit('Cannot find the position date: no Notes line with a date and no Matured facilities.')
    as_of = matured.max().normalize() + pd.Timedelta(days=1)
    print(f'WARNING: no position date in the file; using {as_of:%d %b %Y} (day after the latest Matured facility).')
    return as_of


def load(path, sheet):
    df = pd.read_excel(path, sheet_name=sheet)
    df.columns = [str(c).strip() for c in df.columns]
    df = df.rename(columns={'Outstanding Balance in IDR': 'os', 'Plafond/ Drawing Limit in IDR': 'limit'})
    city = df['Branch_Name'].str.split().str[0]
    df['region'] = city.map(CITY_TO_REGION)
    missing = df.loc[df['region'].isna(), 'Branch_Name'].unique()
    if len(missing):
        raise SystemExit(f'Branches without a region in CITY_TO_REGION: {list(missing)}')
    df.loc[df['Syariah_or_Konvensional'] == 'Syariah', 'region'] = 'Syariah'
    act = df['Status'] == 'Active'
    df['ltvTrigger'] = act & (df['% LTV'] > df['% Top Up Trigger'])
    df['ltv100'] = act & (df['% LTV'] > 1)
    df['overlimit'] = act & (df['Utlization Rate'] > 1)
    df['matured'] = act & (df['Maturity_Remarks'] == 'Matured') & (df['os'] > 0)
    df['collatBefore'] = act & (df['Maturity_Collateral'] < df['Maturity_Date'])
    df['collatAction'] = act & (df['Maturity_Collateral - 14 Obligasi'] <= AS_OF)
    df['pastDue'] = act & (df['DPD'] >= 1)
    df['anyAlert'] = df[[k for k, _, _ in ALERTS]].any(axis=1)
    df['npl'] = df['Kolektibilitas'] >= 3
    df['segment'] = df['Segment_Category'].map(SEGMENT)
    df['productGroup'] = df['Product_ID'].map(PRODUCT_GROUP)
    if df['productGroup'].isna().any():
        raise SystemExit(f"Product_ID without a group: {df.loc[df['productGroup'].isna(), 'Product_ID'].unique()}")
    same = df['TAGGING_CURRENCY'] == 'Same Currency'
    df['collatCcy'] = df['Currency'].where(same, df['Currency'].map(lambda c: 'USD' if c == 'IDR' else 'IDR'))
    df['collatEstimated'] = ~same
    df['collatRow'] = df['Collateral_Type'].map(COLLATERAL_NAME) + ' - ' + df['collatCcy']
    return df


def build(df):
    act = df[df['Status'] == 'Active']
    os_t = df['os'].sum()
    single_region = df['region'].nunique() == 1
    unit_key = 'Branch_Name' if single_region else 'region'

    def group_rows(key, extra=None):
        rows = []
        for name, g in df.groupby(key):
            ga = g[g['Status'] == 'Active']
            gos = g['os'].sum()
            row = {
                'name': str(name), 'facilities': int(len(ga)), 'osB': bn(gos), 'share': pct(gos, os_t),
                'npl': pct(g.loc[g['npl'], 'os'].sum(), gos), 'ltv': wavg(g, '% LTV'),
                'alerts': int(ga['anyAlert'].sum()), 'alertShare': pct(ga['anyAlert'].sum(), len(ga)),
            }
            if extra:
                row.update(extra(g, ga, gos))
            rows.append(row)
        return sorted(rows, key=lambda r: -r['osB'])

    summary = {
        'osB': bn(os_t), 'limitB': bn(act['limit'].sum()),
        'utilization': pct(act['os'].sum(), act['limit'].sum()),
        'facilities': int(len(act)), 'customers': int(act['CIFNO'].nunique()),
        'inactive': int((df['Status'] != 'Active').sum()),
        'npl': pct(df.loc[df['npl'], 'os'].sum(), os_t),
        'rate': wavg(act, 'Loan_Interest_Rate'), 'ltv': wavg(act, '% LTV'),
        'collateralB': bn(act['Total Collateral'].sum()),
        'alertFacilities': int(act['anyAlert'].sum()), 'alertShare': pct(act['anyAlert'].sum(), len(act)),
        'alertOsB': bn(act.loc[act['anyAlert'], 'os'].sum()),
    }

    alerts = [{'key': k, 'label': lab, 'rule': rule, 'facilities': int(df[k].sum()), 'osB': bn(df.loc[df[k], 'os'].sum())}
              for k, lab, rule in ALERTS]

    # bookings: limit booked per Booking Month, last 12 complete months, plus YTD vs same period last year
    bm = df['Booking Month'].dt.to_period('M')
    by_month = df.groupby(bm)['limit'].sum()
    last_m = AS_OF.to_period('M') - 1
    months = pd.period_range(last_m - 11, last_m, freq='M')
    monthly = [{'label': m.strftime('%b'), 'value': bn(by_month.get(m, 0))} for m in months]
    ytd = df[(df['Open_Date'].dt.year == AS_OF.year) & (df['Open_Date'] <= AS_OF)]
    ly = AS_OF - pd.DateOffset(years=1)
    ytd_ly = df[(df['Open_Date'].dt.year == ly.year) & (df['Open_Date'] <= ly)]
    bookings = {
        'monthly': monthly, 'ytdB': bn(ytd['limit'].sum()), 'ytdCount': int(len(ytd)),
        'ytdLastYearB': bn(ytd_ly['limit'].sum()), 'ytdLastYearCount': int(len(ytd_ly)),
        'ytdYoy': pct(ytd['limit'].sum() - ytd_ly['limit'].sum(), ytd_ly['limit'].sum()) if len(ytd_ly) else None,
        'ytdLabel': AS_OF.strftime('%d %b %Y'), 'ytdLastYearLabel': ly.strftime('%d %b %Y'),
    }

    collateral = group_rows('Collateral_Type', lambda g, ga, gos: {
        'collateralB': bn(ga['Total Collateral'].sum()),
        'trigger': round(float(g['% Top Up Trigger'].mean()) * 100, 0),
        'aboveTrigger': int(ga['ltvTrigger'].sum()),
        'mtm': wavg(g, 'MTM'),
        'mtmBelowPar': pct((g['MTM'] < 1).sum(), len(g)),
    })
    ltv_bands = [{'label': lab, 'value': int(((act['% LTV'] > lo) & (act['% LTV'] <= hi)).sum()) if lo > 0
                  else int(((act['% LTV'] >= lo) & (act['% LTV'] <= hi)).sum())} for lab, lo, hi in LTV_BANDS]

    currency = []
    for name, g in df.groupby('Currency'):
        currency.append({'label': name, 'value': pct(g['os'].sum(), os_t), 'osB': bn(g['os'].sum()), 'facilities': int((g['Status'] == 'Active').sum())})
    currency.sort(key=lambda r: -r['value'])
    tagging = group_rows('TAGGING_CURRENCY', lambda g, ga, gos: {'aboveTrigger': int(ga['ltvTrigger'].sum())})

    order = ['Matured', 'Mature in <= 30 days', 'Mature in 31 - 90 days', 'Mature in > 90 days']
    maturity = []
    for lab in order:
        g = act[act['Maturity_Remarks'] == lab]
        maturity.append({'label': lab, 'value': int(len(g)), 'osB': bn(g['os'].sum())})

    kol = [{'label': f'Kol {k}', 'value': pct(df.loc[df['Kolektibilitas'] == k, 'os'].sum(), os_t)} for k in range(1, 6)]

    products = group_rows('Product_Description', lambda g, ga, gos: {
        'type': g['Syariah_or_Konvensional'].iloc[0],
        'rate': wavg(g, 'Loan_Interest_Rate'), 'utilization': wavg(g, 'Utlization Rate'),
    })
    segments = group_rows('Segment_Category', lambda g, ga, gos: {
        'avgLimitB': bn(ga['limit'].mean()) if len(ga) else 0.0,
    })
    branch_cat = group_rows('Branch_Category')
    plafond_order = ['< 1 M', '1 - 5 M', '5 - 10 M', '10 - 25 M', '> 25 M']
    plafond_range = [{'label': lab.replace(' M', ' B').replace('< 1 B', '< 1 B'), 'value': int((act['Plafond Range'] == lab).sum())}
                     for lab in plafond_order]

    def unit_extra(g, ga, gos):
        counts = {k: int(ga[k].sum()) for k, _, _ in ALERTS}
        worst = ga.groupby('Branch_Name')['anyAlert'].sum().sort_values(ascending=False)
        return {**counts, 'worstBranch': str(worst.index[0]) if len(worst) else '-',
                'worstAlerts': int(worst.iloc[0]) if len(worst) else 0}
    units = group_rows(unit_key, unit_extra)

    # ---------- manager's structure ----------
    def m(g):
        return {'accounts': int(len(g)), 'plafondB': bn(g['limit'].sum()), 'osB': bn(g['os'].sum())}

    def by(col, labels):
        return [{'name': lab, **m(df[df[col] == key])} for key, lab in labels]

    plafond_rng = [{'name': lab, **m(df[(df['limit'] >= lo) & (df['limit'] < hi)])} for lab, lo, hi in PLAFOND_RANGES]
    below = df[df['limit'] < PLAFOND_RANGES[0][1]]
    prk = df[df['PRK Utilization Rate'].notna()]
    prk_bands = [{'name': lab, **m(prk[(prk['PRK Utilization Rate'] >= lo) & (prk['PRK Utilization Rate'] < hi)])}
                 for lab, lo, hi in PRK_BANDS]
    by_month = [{'name': mo.strftime('%b %Y'), 'label': mo.strftime('%b'), **m(df[bm == mo])} for mo in months]
    ccy_order = ['USD', 'IDR'] + sorted(c for c in df['Currency'].unique() if c not in ('USD', 'IDR'))
    currency_type = [{'name': c, **m(df[df['Currency'] == c])} for c in ccy_order if (df['Currency'] == c).any() or c in ('USD', 'IDR')]
    snd = df[df['segment'] == 'SND']
    top_snd = []
    for name, g in snd.groupby('Branch_Name'):
        top_snd.append({'name': name, **m(g)})
    top_snd = sorted(top_snd, key=lambda r: -r['plafondB'])[:10]

    def collat(g):
        return {**m(g), 'collateralB': bn(g['Total Collateral'].sum()), 'estimated': int(g['collatEstimated'].sum())}
    collat_rows = []
    for row in COLLATERAL_ROWS:
        g = df[df['collatRow'] == row]
        collat_rows.append({'name': row, 'inData': not row.startswith('DEPOSITO'), 'extra': False, **collat(g)})
    for row in sorted(set(df['collatRow']) - set(COLLATERAL_ROWS)):
        collat_rows.append({'name': row, 'inData': True, 'extra': True, **collat(df[df['collatRow'] == row])})

    manager = {
        'type': by('Syariah_or_Konvensional', [('Konvensional', 'Konven'), ('Syariah', 'Syariah')]),
        'segment': by('segment', [('SND', 'SND'), ('PBG', 'PBG')]),
        'product': by('productGroup', [('PRK', 'PRK'), ('PTK', 'PTK'), ('PT', 'PT')]),
        'plafondRanging': plafond_rng, 'belowRange': int(len(below)),
        'prkUtilization': prk_bands,
        'bookingByMonth': by_month,
        'currencyType': currency_type,
        'topBranchSnd': top_snd,
        'totalCollateral': collat_rows,
        'tagging': by('TAGGING_CURRENCY', [('Same Currency', 'Same Currency'), ('Cross Currency', 'Cross Currency')]),
        'kol': by('Kolektibilitas', [(k, f'{k:02d}') for k in range(1, 6)]),
        'total': m(df),
    }

    return {
        'manager': manager,
        'unitLabel': 'Branch' if single_region else 'Region',
        'summary': summary, 'alerts': alerts, 'bookings': bookings,
        'collateral': collateral, 'ltvBands': ltv_bands,
        'currency': currency, 'tagging': tagging, 'maturity': maturity,
        'kol': kol, 'products': products, 'segments': segments, 'branchCategory': branch_cat,
        'plafondRange': plafond_range, 'units': units,
    }


def main():
    global AS_OF
    src, sheet = find_excel(WCL_COLUMNS, 'Wealth Credit Line', sys.argv[1] if len(sys.argv) > 1 else None)
    out = Path(sys.argv[2] if len(sys.argv) > 2 else FEATURES / 'wcl' / 'data' / 'wclData.ts')
    raw = pd.read_excel(src, sheet_name=sheet, usecols=['Maturity_Remarks', 'Maturity_Date'])
    AS_OF = read_as_of(src, raw)
    df = load(src, sheet)
    views = {'All regions': build(df)}
    for r in REGIONS:
        views[r] = build(df[df['region'] == r])
    payload = {'asOf': AS_OF.strftime('%d %b %Y'), 'source': src.name, 'regions': ['All regions'] + REGIONS,
               'alertDefs': [{'key': k, 'label': lab, 'rule': rule} for k, lab, rule in ALERTS], 'views': views}
    out.write_text('// GENERATED by scripts/build_wcl_data.py from ' + src.name + '. Do not edit by hand.\n'
                   'const wclData = ' + json.dumps(payload, indent=1, ensure_ascii=False) + ';\n\nexport default wclData;\n',
                   encoding='utf-8')
    print(f'Wrote {out}: ' + ', '.join(f'{k} {v["summary"]["facilities"]} facilities' for k, v in views.items()))


if __name__ == '__main__':
    main()
