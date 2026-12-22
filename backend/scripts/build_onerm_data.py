"""
One RM Analytics: builds EVERY number the One RM pages show, from one dataset only.

  Source data   : data/OneRMAnalyticsDummy7.xlsx (sheet "Data"; ER rules from its "Alert Rules" sheet).
                  Another file can be given:  py scripts/build_onerm_data.py "data/Other file.xlsx"
  Reference     : data/OneRM_Branch_Region_Mapping.xlsx: City and Region per branch. The dataset has no City or
                  Region column, so this table is the ONLY thing added on top of it (see its Read_Me sheet).

  Writes        : frontend/src/features/onerm/data/rmRegionData.ts    region list + dashboard figures
                  frontend/src/features/onerm/data/rmErData.ts        One RM Analytics Testing (ER) results per branch
                  frontend/src/features/onerm/data/rmSampleData.ts    Sample tab account list
                  frontend/public/er-sheets/ER-xx.xlsx   accounts flagged by each ER (Go to ER Sheet download)

Rule for this script: no invented numbers. If the dataset does not have a figure, the output says so
(null / "not in source") and the dashboard shows "Not in data". Thresholds and sampling rules that are
choices, not data, are listed in RULES below and shown on screen.

Usage (npm in the frontend folder, py in the backend folder):
    npm run data:onerm             (or: py scripts/build_onerm_data.py)

SQL Server: fill in scripts/db_settings.py, test with  python scripts/test_db_connection.py,  then set
DATA_SOURCE = 'database' there (or run once with  --source database). The view must return the same column names
as the Excel "Data" sheet. The FastAPI app in backend/app/ calls build_payloads() below, so both use the same calculations.

Needs: pandas and openpyxl  (py -m pip install --user pandas openpyxl)
"""
import json
import sys
from pathlib import Path

import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from excel_finder import find_excel  # noqa: E402

from paths import DATA_DIR, FEATURES, PUBLIC_DIR  # noqa: E402

SRC = FEATURES / 'onerm' / 'data'
ER_DIR = PUBLIC_DIR / 'er-sheets'
MAPPING_FILE = DATA_DIR / 'OneRM_Branch_Region_Mapping.xlsx'
SOURCE_FILE = DATA_DIR / 'OneRMAnalyticsDummy7.xlsx'   # the main One RM source

# ---------- data source: 'excel' or 'database', set in scripts/db_settings.py ----------
import db_settings  # noqa: E402

# Columns the One RM pages read from the dataset
ONERM_COLUMNS = [
    'Account_No', 'Customer_CIF', 'Customer_Name', 'Branch_Code', 'Branch_Name', 'Sales RCS', 'Parking Branch RCS',
    'Referal', 'Developer Name', 'Property Agent Name', 'Developer Category', 'Product_Description', 'Facility Purpose',
    'Kolektibilitas', 'Days_Past_Due', 'Original_Balance_Equivalent_IDR', 'Balance_Equivalent_IDR', 'Open_Date',
    'Status', 'System_Date', 'Primary_Secondary', 'Property Type', 'LTV', 'CBP Flag', 'NPL FLAG',
    'Interest Rate', 'Sales Branch RCS', 'Updated DPD', 'Branch Type',
    # ER result columns
    'Pricing Analytics', 'Product vs Collateral Matrix', 'Minimum Booking Age', 'Takeover Below 100 Mio',
    'Land > 8 Tahun', 'NPWP Used for > 1 CIF', 'Age at Maturity', 'PENDING_DOCUMENT',
]
MAPPING_COLUMNS = ['Branch_Code', 'Branch_Name', 'City', 'Region']
# Columns used as numbers (some are text types in SQL, e.g. Kolektibilitas char(2))
NUMERIC_COLUMNS = ['Customer_CIF', 'Kolektibilitas', 'Days_Past_Due', 'Original_Balance_Equivalent_IDR',
                   'Balance_Equivalent_IDR', 'Status', 'NPL FLAG', 'LTV', 'Interest Rate']
REGIONS = ['Jakarta', 'Indonesia Timur & Kalimantan', 'Sumatera', 'Jawa Timur & Bali Nusra', 'Jabar & Jateng', 'Syariah', 'Not mapped']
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
    {'id': 'commission', 'label': 'Sample Komisi', 'detailLabel': 'Developer / agent',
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

def load_alert_rules(src):
    """The 'Alert Rules' sheet of the source, if present: rule text, rows tested and ALERT count per result column."""
    try:
        ar = pd.read_excel(src, sheet_name='Alert Rules')
    except ValueError:
        return {}
    ar.columns = [str(c).strip() for c in ar.columns]
    return rules_from_table(ar)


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


def cli_args():
    """(--source excel|database, optional Excel path) from the command line."""
    args = sys.argv[1:]
    source = None
    if '--source' in args:
        i = args.index('--source')
        source = args[i + 1] if i + 1 < len(args) else None
        args = args[:i] + args[i + 2:]
    return source, (args[0] if args else None)


def read_mapping_excel():
    if not MAPPING_FILE.exists():
        raise SystemExit(f'Branch mapping not found: {MAPPING_FILE}')
    mp = pd.read_excel(MAPPING_FILE, sheet_name='Mapping', dtype=str)
    missing = [c for c in MAPPING_COLUMNS if c not in mp.columns]
    if missing:
        raise SystemExit(f'{MAPPING_FILE.name} is missing columns {missing}')
    print(f'One RM branch mapping: reading "{MAPPING_FILE.name}"')
    return mp


def load_excel(path=None):
    # The named main file if it is in data/; otherwise a path from the command line, or the file found by its columns
    arg = path or (str(SOURCE_FILE) if SOURCE_FILE.exists() else None)
    src, sheet = find_excel(ONERM_COLUMNS, 'One RM Analytics', arg)
    df = pd.read_excel(src, sheet_name=sheet, dtype={'Account_No': str, 'Branch_Code': str})
    mp = read_mapping_excel()
    return df, mp, {'file': src.name, 'sheet': sheet, 'mapping': MAPPING_FILE.name, 'alertRules': load_alert_rules(src)}


def load_database():
    """Read the views named in scripts/db_settings.py (Windows login, read-only)."""
    import db_connection as D  # needs pyodbc; only imported for the database source

    S = db_settings
    conn = D.connect()
    try:
        print(f'One RM: reading {S.ONERM_VIEW} on {S.SERVER}/{S.DATABASE}')
        df = D.read_view(conn, S.ONERM_VIEW)
        if S.BRANCH_MAPPING_VIEW:
            mp = D.read_view(conn, S.BRANCH_MAPPING_VIEW)
            mp = mp.apply(lambda col: col.map(lambda v: None if pd.isna(v) else str(v).strip()))  # empty stays empty
            mapping = S.BRANCH_MAPPING_VIEW
        else:
            mp = read_mapping_excel()
            mapping = MAPPING_FILE.name
        rules = {}
        if S.ALERT_RULES_VIEW:
            ar = D.read_view(conn, S.ALERT_RULES_VIEW)
            ar.columns = [str(c).strip() for c in ar.columns]
            rules = rules_from_table(ar)
    finally:
        conn.close()
    df = normalize_db_types(df)
    return df, mp, {'file': f'{S.DATABASE}.{S.ONERM_VIEW}', 'sheet': '-', 'mapping': mapping, 'alertRules': rules}


def normalize_db_types(df):
    """SQL Server returns DECIMAL/NUMERIC columns as Python Decimal objects; turn them into plain numbers,
    and keep the ID columns as text (same types as the Excel read)."""
    from decimal import Decimal

    for c in ('Account_No', 'Branch_Code'):
        df[c] = df[c].map(lambda v: v if v is None or isinstance(v, str) else
                          (str(int(v)) if isinstance(v, (int, Decimal)) or float(v).is_integer() else str(v)))
        df[c] = df[c].astype(str).str.strip()
    is_text = pd.api.types.is_string_dtype   # works for pandas 2 (object) and pandas 3 (str)
    for c in df.columns:
        if df[c].dtype == object and df[c].map(lambda v: isinstance(v, Decimal)).any():
            df[c] = pd.to_numeric(df[c], errors='coerce')
        elif df[c].dtype == object or is_text(df[c]):  # char(n) columns come back padded with spaces
            df[c] = df[c].map(lambda v: v.strip() if isinstance(v, str) else v)
    for c in NUMERIC_COLUMNS:                         # e.g. Kolektibilitas is char(2) in SQL
        df[c] = pd.to_numeric(df[c], errors='coerce')
    return df


def load_source(source=None, path=None):
    """source: 'excel' | 'database' | None (= DATA_SOURCE in db_settings.py)."""
    source = source or db_settings.DATA_SOURCE
    if source not in ('excel', 'database'):
        raise SystemExit(f"DATA_SOURCE must be 'excel' or 'database', got {source!r}")
    return load_database() if source == 'database' else load_excel(path)


def prepare(df, mp):
    df.columns = [str(c).strip() for c in df.columns]
    missing = [c for c in ONERM_COLUMNS if c not in df.columns]
    if missing:
        raise SystemExit(f'Missing columns: {missing}')
    # Dummy7 split the combined column; a row has a developer or an agent, never both (Developer Category says which)
    df['Developer/Property Agent Name'] = df['Developer Name'].fillna(df['Property Agent Name'])
    df['Facility_Purpose'] = df['Facility Purpose']
    # Dummy7 has its own City / Region; the dashboard keeps the mapping file's 6 regions, so drop these before the merge
    df = df.drop(columns=[c for c in ('City', 'Region') if c in df.columns])
    df['Branch_Code'] = df['Branch_Code'].astype(str).str.strip().str.zfill(5)
    mp['Branch_Code'] = mp['Branch_Code'].astype(str).str.strip().str.zfill(5)
    for c in ['Open_Date', 'System_Date']:
        df[c] = pd.to_datetime(df[c])
    df = df.merge(mp[['Branch_Code', 'City', 'Region']], on='Branch_Code', how='left')
    unmapped = df['Region'].isna()
    if unmapped.any():
        print(f'WARNING: {unmapped.sum()} rows have a Branch_Code missing from the mapping; shown as "Not mapped"')
        df.loc[unmapped, 'Region'] = 'Not mapped'
        df.loc[unmapped, 'City'] = ''
    df['City'] = df['City'].fillna('')
    unknown = sorted(set(df['Region']) - set(REGIONS))
    if unknown:
        raise SystemExit(f'Unknown region names in the mapping: {unknown}. Allowed: {REGIONS}')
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
    """ONERM: region list + dashboard figures (rmRegionData.ts / API /api/onerm/regions)."""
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
        'source': meta['file'], 'sheet': meta['sheet'], 'mapping': meta['mapping'],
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


def write_region_js(data, meta):
    js = (f'// GENERATED by scripts/build_onerm_data.py from {meta["file"]} + {meta["mapping"]}. Do not edit by hand.\n'
          '// Every number here is calculated from the dataset; nothing is typed in.\n'
          "import type { OneRmData } from '../types';\n\n"
          f'export const ONERM: OneRmData = {json.dumps(data, indent=1, ensure_ascii=False)};\n')
    (SRC / 'rmRegionData.ts').write_text(js, encoding='utf-8')


ER_XLSX_COLS = [
    ('Region', 22), ('City', 14), ('Branch_Code', 11), ('Branch_Name', 30), ('Account_No', 16), ('Customer_CIF', 13),
    ('Customer_Name', 20), ('Product_Description', 30), ('Original_Balance_Equivalent_IDR', 18),
    ('Balance_Equivalent_IDR', 18), ('Open_Date', 12), ('Kolektibilitas', 8),
]
HEAD = PatternFill('solid', fgColor='A8232A')
YELLOW = PatternFill('solid', fgColor='FFF2CC')


def write_er_excel(e, df, meta):
    wb = Workbook()
    ws = wb.active
    ws.title = 'Potential Issues'
    cols = ER_XLSX_COLS + ([(e['column'], 22)] if e['column'] else []) + [('Actual Issue (Y/N)', 12), ('Auditor note', 30)]
    ws.append([c for c, _ in cols])
    rows = df[e['flag']] if e['flag'] is not None else df.iloc[0:0]
    for _, r in rows.iterrows():
        vals = []
        for c, _ in cols[:-2]:
            v = r[c]
            if c == 'Open_Date':
                v = v.to_pydatetime()
            elif c == 'Customer_CIF':
                v = str(int(v))
            elif hasattr(v, 'item'):
                v = v.item()
            vals.append(v)
        ws.append(vals + [None, None])
    for i, (_, w) in enumerate(cols, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w
    for c in ws[1]:
        c.font = Font(name='Arial', bold=True, color='FFFFFF')
        c.fill = HEAD
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.font = Font(name='Arial')
        for c in row[-2:]:
            c.fill = YELLOW
    ws.freeze_panes = 'E2'
    ws.auto_filter.ref = f'A1:{get_column_letter(len(cols))}{max(ws.max_row, 2)}'

    status_text = {
        'result': f'Read from column "{e["column"]}". Values in the source: '
                  + ', '.join(f'{k} = {v:,}' for k, v in e['values'].items())
                  + '. A row is a potential issue when the value is filled and not PASS.',
        'empty': f'Column "{e["column"]}" exists but is empty (NULL) in every row, so this ER has NO RESULT in the source.',
        'missing': 'The source has no column for this ER, so it has NO RESULT. A result column is needed in the dataset.',
    }[e['status']]
    rd = wb.create_sheet('Read_Me')
    for k, v in [
        ('ER', f'{e["id"]} {e["description"]}'),
        ('Source', f'{meta["file"]} (sheet "{meta["sheet"]}")'),
        ('Result', status_text),
        ('Rule (from the source file)', e['rule'] or 'No rule given in the source file'),
        ('Rows tested (per the source file)', e['rowsTested'] or '-'),
        ('Accounts in this file', f'{len(rows):,}' if e['status'] == 'result' else 'None (no result in the source)'),
        ('Region / City', f'Not in the source; from {meta["mapping"]} (assumption, see its Read_Me).'),
        ('Important', 'DUMMY DATA for the prototype.'),
    ]:
        rd.append([k, v])
    rd.column_dimensions['A'].width = 22
    rd.column_dimensions['B'].width = 110
    for row in rd.iter_rows():
        row[0].font = Font(name='Arial', bold=True)
        row[1].font = Font(name='Arial')
        row[1].alignment = Alignment(wrap_text=True, vertical='top')
    wb.active = 0
    wb.save(ER_DIR / f'{e["id"]}.xlsx')


def er_payload(df, ers, meta):
    """One RM Analytics Testing data (rmErData.ts / API /api/onerm/er)."""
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
                        'status': e['status'], 'values': e['values'], 'rule': e['rule'], 'rowsTested': e['rowsTested'],
                        'file': f'{e["id"]}.xlsx'})
    return {
        'ER_SOURCE': {'source': meta['file'], 'sheet': meta['sheet'], 'mapping': meta['mapping'], 'rows': int(len(df))},
        'ER_AUDIT_PERIOD': ER_AUDIT_PERIOD, 'ER_LIST': er_list, 'ER_PRODUCTS': ['Mortgage'],
        'ER_BRANCHES': branches, 'ER_POTENTIAL': potential,
    }


def write_er_js(df, ers, meta, p):
    ER_DIR.mkdir(parents=True, exist_ok=True)
    for e in ers:
        write_er_excel(e, df, meta)
    js = (
        f'// GENERATED by scripts/build_onerm_data.py from {meta["file"]} + {meta["mapping"]}. Do not edit by hand.\n'
        '// ER_POTENTIAL[branch][ER] = accounts whose ER result column is filled and not PASS;\n'
        '// null = the source has no result for that ER (column missing or empty).\n'
        "import type { ErBranches, ErDef, ErPotential, ErSource } from '../types';\n\n"
        f'export const ER_SOURCE: ErSource = {json.dumps(p["ER_SOURCE"])};\n'
        f'export const ER_AUDIT_PERIOD = {json.dumps(p["ER_AUDIT_PERIOD"])};\n'
        f'export const ER_LIST: ErDef[] = {json.dumps(p["ER_LIST"], indent=1, ensure_ascii=False)};\n'
        "export const ER_PRODUCTS: string[] = ['Mortgage'];\n"
        f'export const ER_BRANCHES: ErBranches = {json.dumps(p["ER_BRANCHES"], indent=1, ensure_ascii=False)};\n'
        'export const ER_REGIONS = Object.keys(ER_BRANCHES);\n'
        f'export const ER_POTENTIAL: ErPotential = {json.dumps(p["ER_POTENTIAL"], ensure_ascii=False)};\n'
    )
    (SRC / 'rmErData.ts').write_text(js, encoding='utf-8')


def sample_payload(df, meta, ers):
    """Account rows for the Sample and Auditee Profile tabs (rmSampleData.ts / API /api/onerm/accounts)."""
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

    binfo = (df[['Branch_Name', 'Branch_Code', 'Region', 'City']].drop_duplicates('Branch_Name')
             .assign(_r=lambda x: x['Region'].map({r: i for i, r in enumerate(REGIONS)}))
             .sort_values(['_r', 'Branch_Name']))
    branches = [{'name': b, 'code': c, 'region': r, 'city': ci} for b, c, r, ci in binfo[['Branch_Name', 'Branch_Code', 'Region', 'City']].values]
    b_ix = {b['name']: i for i, b in enumerate(branches)}
    lists = {}
    ix = {}
    for key, col in [('name', 'Customer_Name'), ('sales', 'Sales RCS'), ('product', 'Product_Description'),
                     ('purpose', 'Facility_Purpose'), ('parking', 'Parking Branch RCS'),
                     ('developer', 'Developer/Property Agent Name'), ('devCategory', 'Developer Category'), ('referal', 'Referal'),
                     ('primSec', 'Primary_Secondary'), ('propType', 'Property Type'),
                     ('salesBranch', 'Sales Branch RCS'), ('dpdBucket', 'Updated DPD'), ('branchType', 'Branch Type')]:
        lists[key], ix[key] = lookup(df[col])

    def pos(key, v):
        return ix[key][str(v)] if pd.notna(v) else -1   # -1 = empty in the source

    fields = ['account', 'cif', 'name', 'branch', 'sales', 'product', 'purpose', 'kol', 'status', 'osJt', 'plafondJt',
              'openDate', 'dpd', 'parking', 'developer', 'devCategory', 'referal', 'samples',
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
            pos('developer', r['Developer/Property Agent Name']), pos('devCategory', r['Developer Category']),
            pos('referal', r['Referal']), int(r['_mask']),
            str(r['CBP Flag']) if pd.notna(r['CBP Flag']) else '',          # '' = empty in the source
            int(r['NPL FLAG']), pos('primSec', r['Primary_Secondary']), pos('propType', r['Property Type']),
            round(float(r['LTV']), 4) if pd.notna(r['LTV']) else None,
            round(float(r['Interest Rate']), 2) if pd.notna(r['Interest Rate']) else None,
            pos('salesBranch', r['Sales Branch RCS']), pos('dpdBucket', r['Updated DPD']), pos('branchType', r['Branch Type']),
            int(r['_ers']),
        ])
    meta_js = {
        'source': meta['file'], 'mapping': meta['mapping'], 'period': ER_AUDIT_PERIOD,
        'auditFrom': '2025-09-01', 'auditTo': '2026-08-31',
        'types': SAMPLE_TYPES, 'branches': branches, 'lists': lists, 'fields': fields,
        'statuses': sorted(set(STATUS.get(int(s), str(s)) for s in df['Status'].unique())),
        # Not in the source: no product-vs-purpose mismatch flag (column "Product vs Collateral Matrix" is empty)
        'mismatchAvailable': False,
        'salesPerAccount': bool(df['Sales RCS'].is_unique),
    }
    counts = {t['id']: int(pools[t['id']].sum()) for t in SAMPLE_TYPES}
    return {'SAMPLE_META': meta_js, 'SAMPLE_ROWS': rows}, counts


def write_sample_js(p, meta):
    meta_js, rows = p['SAMPLE_META'], p['SAMPLE_ROWS']
    js = (
        f'// GENERATED by scripts/build_onerm_data.py from {meta["file"]} + {meta["mapping"]}. Do not edit by hand.\n'
        '// Rows store positions in the lists in SAMPLE_META (-1 = empty in the source); see SampleTab.tsx.\n'
        "import type { SampleMeta, SampleRow } from '../types';\n\n"
        f'export const SAMPLE_META: SampleMeta = {json.dumps(meta_js, ensure_ascii=False)};\n\n'
        'export const SAMPLE_ROWS: SampleRow[] = [\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n];\n'
    )
    (SRC / 'rmSampleData.ts').write_text(js, encoding='utf-8')


def build_payloads(source=None, path=None):
    """Everything the One RM pages show, as plain dicts. Used by main() below and by the FastAPI app (backend/app/services.py)."""
    df, mp, meta = load_source(source, path)
    df = prepare(df, mp)
    ers = er_results(df, meta['alertRules'])
    sample, pools = sample_payload(df, meta, ers)
    return {'df': df, 'ers': ers, 'meta': meta, 'pools': pools,
            'regions': region_payload(df, ers, meta), 'er': er_payload(df, ers, meta), 'accounts': sample}


def main():
    source, path = cli_args()
    p = build_payloads(source, path)
    df, ers, meta, pools = p['df'], p['ers'], p['meta'], p['pools']
    write_region_js(p['regions'], meta)
    write_er_js(df, ers, meta, p['er'])
    write_sample_js(p['accounts'], meta)
    print(f'One RM: {len(df):,} rows ({(df["Status"] == 1).sum():,} active), {df["Branch_Code"].nunique()} branches')
    for e in ers:
        n = int(e['flag'].sum()) if e['flag'] is not None else None
        print(f'  {e["id"]} {e["status"]:8} column={e["column"]!s:30} potential issues={n}'
              f'  (Alert Rules sheet says: {e["ruleAlertCount"] or "-"})')
    print(f'  Sample pools: {pools}')


if __name__ == '__main__':
    main()
