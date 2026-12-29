"""
One RM Analytics: calculates EVERY number the One RM pages show, from SQL Server only.

  Source   : the view ONERM_VIEW in scripts/db_settings.py (columns: sql/onerm_view_template.sql).
             Region, Area, City and Branch Type are read from the source itself; no mapping file is used.
  Used by  : the FastAPI app in backend/app/, which sends the result to the pages. Nothing is written to the project.

Rule for this script: no invented numbers. If the dataset does not have a figure, the output says so
(null / "not in source") and the dashboard shows "Not in data". What is typed in here is a choice, not data:
REGIONS, STATUS, ER_COLUMNS, ER_AUDIT_PERIOD and SAMPLE_TYPES below.

Run it to read SQL Server and print the totals, to compare with the database (changes nothing):
    npm run check:onerm            (in the frontend folder; or, in backend: py scripts/build_onerm_data.py)
"""
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import db_connection as D  # noqa: E402  (pyodbc itself is only imported when connecting)
import db_settings as S  # noqa: E402


# Columns the One RM pages read from the dataset
ONERM_COLUMNS = [
    'Account_No', 'Customer_CIF', 'Customer_Name', 'Branch_Code', 'Branch_Name', 'Sales RCS', 'Parking Branch RCS',
    'Referal', 'Property Agent Name', 'Developer Name', 'Developer Category', 'Product_Description', 'Facility_Purpose',
    'Kolektibilitas', 'Days_Past_Due', 'Original_Balance_Equivalent_IDR', 'Balance_Equivalent_IDR', 'Open_Date',
    'Status', 'System_Date', 'Primary_Secondary', 'Property Type', 'LTV', 'CBP Flag', 'NPL FLAG',
    'Interest Rate', 'Sales Branch RCS', 'Updated DPD', 'Branch Type', 'City', 'Area', 'Region',
    # ER result columns
    'Pricing Analytics', 'Product vs Collateral Matrix', 'Minimum Booking Age', 'Takeover Below 100 Mio',
    'Land > 8 Tahun', 'NPWP Used for > 1 CIF', 'Age at Maturity', 'PENDING_DOCUMENT',
]
# Columns used as numbers (some are text types in SQL, e.g. Kolektibilitas char(2))
NUMERIC_COLUMNS = ['Customer_CIF', 'Kolektibilitas', 'Days_Past_Due', 'Original_Balance_Equivalent_IDR',
                   'Balance_Equivalent_IDR', 'Status', 'NPL FLAG', 'LTV', 'Interest Rate']
REGIONS = [   # the Region column without its "Region N - " prefix, in this order; any other value stops the build
    'Jakarta',
    'Jawa Barat & Banten',
    'Jawa Tengah & DIY',
    'Jawa Timur, Bali & Nusa Tenggara',
    'Sumatera',
    'Kalimantan, Sulawesi & Indonesia Timur',
]
BRANCH_FIELDS = ['Region', 'Area', 'City', 'Branch Type']   # one value per branch (checked in prepare)
STATUS = {1: 'Aktif', 2: 'Lunas'}   # Status codes as given in the Data Dictionary (1 = Active, 2 = Paid Off)

# ER -> the result column in the dataset that holds it. None = the dataset has no column for this ER.
# A row counts as a potential issue when its value is filled and is not "PASS" (in the file: "ALERT - ...").
# NULL means no alert / not tested (see the Alert Rules sheet); a column that is NULL in every row = no result.
ER_COLUMNS = [
    ('ER-01', 'Analisa Pembayaran Komisi Pihak Ketiga', None),
    ('ER-02', 'Analisa Kesesuaian Pricing', 'Pricing Analytics'),
    ('ER-03', 'Analisa Dokumen Pending belum diserahkan ke SCS', 'PENDING_DOCUMENT'),
    ('ER-04', 'Jenis Agunan sudah sesuai dengan fasilitas pinjaman', 'Product vs Collateral Matrix'),
    ('ER-05', 'Usia minimum sudah sesuai dengan ketentuan', 'Minimum Booking Age'),
    ('ER-06', 'Tidak ada NPWP yang digunakan untuk 2 CIF yang berbeda', 'NPWP Used for > 1 CIF'),
    ('ER-07', 'Take over below 100 Juta', 'Takeover Below 100 Mio'),
    ('ER-08', 'Fasilitas pembelian tanah dan tenor lebih dari 8 tahun', 'Land > 8 Tahun'),
    ('ER-09', 'Usia saat jatuh tempo melebihi max ketentuan RAC', 'Age at Maturity'),
    ('ER-10', 'Prewash data RCS status banyak (SLA Berapa Lama)', None),
]
ER_AUDIT_PERIOD = 'Audit Period 1 Sep 2025 - 31 Aug 2026'

# Sampling rules: CHOICES, not data. Shown on screen as "Rule (to confirm)".
SAMPLE_TYPES = [
    {'id': 'docAccuracy', 'label': 'Sample Akurasi Dokumen', 'detailLabel': 'Facility purpose',
     'description': 'Accounts to check that the loan documents match the data in the system.',
     'rule': 'All accounts (no extra condition).'},
    {'id': 'highRisk', 'label': 'Sample High Risk', 'detailLabel': 'Risk signal',
     'description': 'Accounts with a payment problem.',
     'rule': 'Kolektibilitas 2 or higher (Days_Past_Due above 0).'},
    {'id': 'prewash', 'label': 'Sample Prewash', 'detailLabel': 'RCS parking branch',
     'description': 'Accounts parked at another RCS branch.',
     'rule': 'Parking Branch RCS is a different branch from Branch_Name.'},
    {'id': 'commission', 'label': 'Sample Komisi',
     'description': 'Accounts brought in by a third party that may receive a commission.',
     'rule': 'Referal is "7 - DEVELOPER" or "99 - Property Agent or Realtor".'},
]


def sample_pools(df):
    parking_code = df['Parking Branch RCS'].astype(str).str.split(' - ').str[0].str.strip()
    return {
        'docAccuracy': pd.Series(True, index=df.index),
        'highRisk': df['Kolektibilitas'] >= 2,
        'prewash': parking_code.ne(df['Branch_Code']),
        'commission': df['Referal'].isin(['7 - DEVELOPER', '99 - Property Agent or Realtor']),
    }


# ---------- loading ----------


def rules_from_table(ar):
    out = {}
    for _, r in ar.iterrows():
        col = str(r.get('Result column', '')).strip()
        if not col or col == 'nan':
            continue
        out[col] = {'rule': str(r.get('Rule used (assumptions marked)', '')).strip(),
                    'rowsTested': str(r.get('Rows tested', '')).strip(),
                    'alertCount': str(r.get('ALERT count', '')).strip()}
    return out


def load_database():
    """Read the views named in scripts/db_settings.py (Windows login, read-only)."""
    conn = D.connect('ONERM_VIEW')
    try:
        print(f'One RM: reading {S.ONERM_VIEW} on {S.SERVER}/{S.DATABASE}')
        df = D.read_accounts(conn, S.ONERM_VIEW, ONERM_COLUMNS, ['Account_No', 'Branch_Code'], NUMERIC_COLUMNS)
        rules = {}
        if S.ALERT_RULES_VIEW:
            ar = D.read_view(conn, S.ALERT_RULES_VIEW)
            ar.columns = [str(c).strip() for c in ar.columns]
            rules = rules_from_table(ar)
    finally:
        conn.close()
    return df, {'file': f'{S.DATABASE}.{S.ONERM_VIEW}', 'alertRules': rules}


def prepare(df):
    df.columns = [str(c).strip() for c in df.columns]
    missing = [c for c in ONERM_COLUMNS if c not in df.columns]
    if missing:
        raise SystemExit(f'Missing columns: {missing}')
    # Short codes in the source ("221"); padded to the 5 digits that Parking Branch RCS uses ("00221 - ...")
    df['Branch_Code'] = df['Branch_Code'].astype(str).str.strip().str.zfill(5)
    for c in ['Open_Date', 'System_Date']:
        df[c] = pd.to_datetime(df[c])
    for c in BRANCH_FIELDS:
        df[c] = df[c].map(lambda v: v.strip() if isinstance(v, str) else v)
    empty = df['Region'].isna() | df['Region'].eq('')
    if empty.any():
        raise SystemExit(f'{int(empty.sum())} rows have no Region in the source; every row needs one.')
    df['Region'] = df['Region'].str.replace(r'^Region\s*\d+\s*-\s*', '', regex=True)   # "Region 1 - Jakarta" -> "Jakarta"
    unknown = sorted(set(df['Region']) - set(REGIONS))
    if unknown:
        raise SystemExit(f'Unknown region names in the source: {unknown}. Allowed: {REGIONS}')
    # The pages treat Region, Area, City and Branch Type as properties of the branch
    mixed = [c for c in BRANCH_FIELDS if (df.groupby('Branch_Name')[c].nunique(dropna=False) > 1).any()]
    if mixed:
        raise SystemExit(f'Some branches have more than one value of {mixed} in the source.')
    df['City'] = df['City'].fillna('')
    df['Area'] = df['Area'].fillna('')
    return df


# ---------- outputs ----------

def bn(x):
    return round(float(x) / 1e9, 2)


def er_results(df, rules):
    """Per ER: column status and the rows that are potential issues."""
    out = []
    for er_id, desc, col in ER_COLUMNS:
        if col is None:
            out.append({'id': er_id, 'description': desc, 'column': None, 'status': 'missing', 'values': {}, 'flag': None})
            continue
        s = df[col]
        filled = s.notna() & s.astype(str).str.strip().ne('') & s.astype(str).str.upper().ne('NULL')
        values = {str(k): int(v) for k, v in s[filled].astype(str).str.strip().value_counts().items()}
        if not filled.any():
            out.append({'id': er_id, 'description': desc, 'column': col, 'status': 'empty', 'values': {}, 'flag': None})
            continue
        flag = filled & s.astype(str).str.strip().str.upper().ne('PASS')
        out.append({'id': er_id, 'description': desc, 'column': col, 'status': 'result', 'values': values, 'flag': flag})
    for e in out:
        r = rules.get(e['column']) if e['column'] else None
        e['rule'] = r['rule'] if r else None
        e['rowsTested'] = r['rowsTested'] if r else None
        # ALERT count stated in the Alert Rules sheet, to check against what the script counts
        e['ruleAlertCount'] = r['alertCount'] if r else None
    return out


def region_payload(df, ers, meta):
    """ONERM: region list + dashboard figures (API /api/onerm/regions)."""
    any_flag = None
    for e in ers:
        if e['flag'] is not None:
            any_flag = e['flag'] if any_flag is None else (any_flag | e['flag'])
    with_results = [e['id'] for e in ers if e['status'] == 'result']
    active = df[df['Status'] == 1]
    rows = []
    for r in REGIONS:
        a = active[active['Region'] == r]
        allr = df[df['Region'] == r]
        if not len(allr):
            continue
        rows.append({
            'name': r,
            'branches': int(allr['Branch_Code'].nunique()),
            'accounts': int(len(a)),
            'plafondB': bn(a['Original_Balance_Equivalent_IDR'].sum()),
            'outstandingB': bn(a['Balance_Equivalent_IDR'].sum()),
            # potential issues: accounts (all statuses) with at least one ER result that is not PASS
            'issues': int(any_flag[allr.index].sum()) if any_flag is not None else None,
        })
    data = {
        'source': meta['file'],
        'systemDate': df['System_Date'].max().strftime('%d %b %Y'),
        'rows': int(len(df)), 'activeRows': int(len(active)),
        'erWithResults': with_results,
        'regions': rows,
        # Figures the One RM dashboard used to show that this dataset does not contain
        'notInSource': [
            {'label': 'Qualified opportunities', 'needs': 'opportunity / lead records with a qualification status'},
            {'label': 'High-priority clients', 'needs': 'a client priority or score'},
            {'label': 'Contacted this month', 'needs': 'RM contact activity with dates'},
            {'label': 'Estimated conversion', 'needs': 'conversion outcome and value per opportunity'},
            {'label': 'Opportunity funnel', 'needs': 'signals, qualified, RM accepted, contacted and converted per opportunity'},
            {'label': 'Issue level (High / Medium / Low)', 'needs': 'an agreed rule or a level column'},
        ],
    }
    return data


def er_payload(df, ers, meta):
    """One RM Analytics Testing data (API /api/onerm/er)."""
    branches = {}
    for r in REGIONS:
        names = sorted(df.loc[df['Region'] == r, 'Branch_Name'].unique())
        if names:
            branches[r] = names
    potential = {}
    for b, g in df.groupby('Branch_Name'):
        potential[b] = {e['id']: (int(e['flag'][g.index].sum()) if e['flag'] is not None else None) for e in ers}
    er_list = []
    for e in ers:
        er_list.append({'id': e['id'], 'product': 'Mortgage', 'description': e['description'], 'column': e['column'],
                        'status': e['status'], 'values': e['values'], 'rule': e['rule'], 'rowsTested': e['rowsTested']})
    return {
        'ER_SOURCE': {'source': meta['file'], 'rows': int(len(df))},
        'ER_AUDIT_PERIOD': ER_AUDIT_PERIOD, 'ER_LIST': er_list, 'ER_PRODUCTS': ['Mortgage'],
        'ER_BRANCHES': branches, 'ER_POTENTIAL': potential,
    }


def sample_payload(df, meta, ers):
    """Account rows for the Sample and Auditee Profile tabs (API /api/onerm/accounts)."""
    pools = sample_pools(df)
    df = df.copy()
    df['_mask'] = 0
    for bit, t in enumerate(SAMPLE_TYPES):
        df.loc[pools[t['id']], '_mask'] |= 1 << bit
    # ER flags per account: bit i = ers[i] (same order as ER_LIST) is a potential issue for this account
    df['_ers'] = 0
    for bit, e in enumerate(ers):
        if e['flag'] is not None:
            df.loc[e['flag'][df.index], '_ers'] |= 1 << bit

    def lookup(series):
        values = sorted(series.dropna().astype(str).unique())
        return values, {v: i for i, v in enumerate(values)}

    binfo = (df[['Branch_Name', 'Branch_Code', 'Region', 'Area', 'City']].drop_duplicates('Branch_Name')
             .assign(_r=lambda x: x['Region'].map({r: i for i, r in enumerate(REGIONS)}))
             .sort_values(['_r', 'Branch_Name']))
    branches = [{'name': b, 'code': c, 'region': r, 'area': ar, 'city': ci}
                for b, c, r, ar, ci in binfo[['Branch_Name', 'Branch_Code', 'Region', 'Area', 'City']].values]
    b_ix = {b['name']: i for i, b in enumerate(branches)}
    lists = {}
    ix = {}
    for key, col in [('name', 'Customer_Name'), ('sales', 'Sales RCS'), ('product', 'Product_Description'),
                     ('purpose', 'Facility_Purpose'), ('parking', 'Parking Branch RCS'),
                     ('agent', 'Property Agent Name'), ('developer', 'Developer Name'),
                     ('devCategory', 'Developer Category'), ('referal', 'Referal'),
                     ('primSec', 'Primary_Secondary'), ('propType', 'Property Type'),
                     ('salesBranch', 'Sales Branch RCS'), ('dpdBucket', 'Updated DPD'), ('branchType', 'Branch Type')]:
        lists[key], ix[key] = lookup(df[col])

    def pos(key, v):
        return ix[key][str(v)] if pd.notna(v) else -1   # -1 = empty in the source

    fields = ['account', 'cif', 'name', 'branch', 'sales', 'product', 'purpose', 'kol', 'status', 'osJt', 'plafondJt',
              'openDate', 'dpd', 'parking', 'agent', 'developer', 'devCategory', 'referal', 'samples',
              # Auditee Profile tab
              'cbp', 'npl', 'primSec', 'propType', 'ltv', 'rate', 'salesBranch', 'dpdBucket', 'branchType',
              # ER Testing exports
              'ers']
    rows = []
    for _, r in df.sort_values('Account_No').iterrows():
        rows.append([
            str(r['Account_No']), str(int(r['Customer_CIF'])), pos('name', r['Customer_Name']), b_ix[r['Branch_Name']],
            pos('sales', r['Sales RCS']), pos('product', r['Product_Description']), pos('purpose', r['Facility_Purpose']),
            int(r['Kolektibilitas']), STATUS.get(int(r['Status']), str(r['Status'])),
            round(float(r['Balance_Equivalent_IDR']) / 1e6, 1), round(float(r['Original_Balance_Equivalent_IDR']) / 1e6, 1),
            r['Open_Date'].strftime('%Y-%m-%d'), int(r['Days_Past_Due']), pos('parking', r['Parking Branch RCS']),
            pos('agent', r['Property Agent Name']), pos('developer', r['Developer Name']),
            pos('devCategory', r['Developer Category']), pos('referal', r['Referal']), int(r['_mask']),
            str(r['CBP Flag']) if pd.notna(r['CBP Flag']) else '',          # '' = empty in the source
            int(r['NPL FLAG']), pos('primSec', r['Primary_Secondary']), pos('propType', r['Property Type']),
            round(float(r['LTV']), 4) if pd.notna(r['LTV']) else None,
            round(float(r['Interest Rate']), 2) if pd.notna(r['Interest Rate']) else None,
            pos('salesBranch', r['Sales Branch RCS']), pos('dpdBucket', r['Updated DPD']), pos('branchType', r['Branch Type']),
            int(r['_ers']),
        ])
    meta_js = {
        'source': meta['file'], 'period': ER_AUDIT_PERIOD,
        'auditFrom': '2025-09-01', 'auditTo': '2026-08-31',
        'types': SAMPLE_TYPES, 'branches': branches, 'lists': lists, 'fields': fields,
        'statuses': sorted(set(STATUS.get(int(s), str(s)) for s in df['Status'].unique())),
        # Not in the source: no product-vs-purpose mismatch flag (column "Product vs Collateral Matrix" is empty)
        'mismatchAvailable': False,
        'salesPerAccount': bool(df['Sales RCS'].is_unique),
    }
    counts = {t['id']: int(pools[t['id']].sum()) for t in SAMPLE_TYPES}
    return {'SAMPLE_META': meta_js, 'SAMPLE_ROWS': rows}, counts


def build_payloads():
    """Everything the One RM pages show, as plain dicts. Used by main() below and by the FastAPI app (app/onerm/service.py)."""
    df, meta = load_database()
    df = prepare(df)
    ers = er_results(df, meta['alertRules'])
    sample, pools = sample_payload(df, meta, ers)
    return {'df': df, 'ers': ers, 'meta': meta, 'pools': pools,
            'regions': region_payload(df, ers, meta), 'er': er_payload(df, ers, meta), 'accounts': sample}


def main():
    p = build_payloads()
    df, ers, pools = p['df'], p['ers'], p['pools']
    print(f'One RM: {len(df):,} rows ({(df["Status"] == 1).sum():,} active), {df["Branch_Code"].nunique()} branches')
    for e in ers:
        n = int(e['flag'].sum()) if e['flag'] is not None else None
        print(f'  {e["id"]} {e["status"]:8} column={e["column"]!s:30} potential issues={n}'
              f'  (Alert Rules sheet says: {e["ruleAlertCount"] or "-"})')
    print(f'  Sample pools: {pools}')
    print('  Accounts per region: ' + ', '.join(f'{r} = {int((df["Region"] == r).sum()):,}' for r in REGIONS))
    print('  Accounts per Branch Type: ' + ', '.join(f'{k} = {v:,}' for k, v in df['Branch Type'].value_counts(dropna=False).items()))


if __name__ == '__main__':
    main()
