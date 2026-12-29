"""
Checks the SQL Server path of the build scripts without a server: a fake connection returns a few made-up rows with
the types pyodbc gives (Decimal, date, padded char). Changes nothing in the dashboard.

    python scripts/test_sql_source.py                   run the checks
    python scripts/test_sql_source.py --write-fixtures  also rewrite src/testData/*.json (used by npm test)
"""
import json
import sys
import unittest
from datetime import date
from decimal import Decimal as Dec
from pathlib import Path
from unittest import mock

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_kpr_data as K  # noqa: E402
import build_onerm_data as B  # noqa: E402
import build_rm_data as R  # noqa: E402
import db_connection as D  # noqa: E402
import db_settings as S  # noqa: E402

FIXTURES = Path(__file__).resolve().parent.parent / 'src' / 'testData'
MIO = 1_000_000


def onerm_rows():
    jkt = ('1', 'Jakarta - Test', 'Conventional', 'Jakarta', 'Region 1 - Jakarta')
    mdn = ('2', 'Medan - Test', 'Sharia', 'Medan', 'Region 5 - Sumatera')
    rows = []
    for n, (cif, br, status, kol, dpd, npl, plafond, os_, opened, er) in enumerate([
        (1, jkt, 1, 1, 0, 0, 500, 400, date(2025, 10, 5), {'Pricing Analytics': 'ALERT - test'}),
        (2, jkt, 1, 3, 100, 1, 1000, 800, date(2024, 1, 10), {}),
        (3, jkt, 2, 1, 0, 0, 300, 0, date(2020, 3, 1), {}),
        (4, mdn, 1, 2, 10, 0, 600, 500, date(2026, 2, 1), {'PENDING_DOCUMENT': 'ALERT - test'}),
        (5, mdn, 1, 5, 200, 1, 200, 100, date(2023, 6, 1), {'Age at Maturity': 'ALERT - test'}),
        (1, jkt, 1, 1, 0, 0, 700, 300, date(2025, 12, 1), {}),
    ], start=1):
        row = dict.fromkeys(B.ONERM_COLUMNS)
        row.update({
            'Account_No': f'ACC{n:03}', 'Customer_CIF': Dec(cif), 'Customer_Name': f'Test {cif}'.ljust(20),
            'Branch_Code': br[0], 'Branch_Name': br[1], 'Branch Type': br[2], 'City': br[3], 'Region': br[4],
            'Sales RCS': f'S{n} - Test', 'Parking Branch RCS': f'{br[0].zfill(5)} - {br[1]}', 'Referal': '7 - DEVELOPER',
            'Developer Name': 'PT Test', 'Developer Category': 'Developer Tier 1', 'Product_Description': 'Housing IDR',
            'Facility_Purpose': 'Pembelian Ruko', 'Kolektibilitas': f'{kol} ', 'Days_Past_Due': Dec(dpd),
            'Original_Balance_Equivalent_IDR': Dec(plafond * MIO), 'Balance_Equivalent_IDR': Dec(os_ * MIO),
            'Open_Date': opened, 'Status': Dec(status), 'System_Date': date(2026, 11, 30),
            'Primary_Secondary': '01 - Primary', 'Property Type': 'Ruko', 'LTV': Dec('0.7'), 'NPL FLAG': npl,
            'Interest Rate': Dec('10.5'), 'Updated DPD': 'Current', 'Pricing Analytics': 'PASS', **er,
        })
        if n == 4:   # the one account brought in by a property agent
            row.update({'Referal': '99 - Property Agent or Realtor', 'Property Agent Name': 'Agent Test',
                        'Developer Name': None, 'Developer Category': None})
        rows.append(row)
    return pd.DataFrame(rows)


def mortgage_rows():
    rows = []
    for n, (area, kind, status, kol, dpd, npl, plafon, os_, opened, rate) in enumerate([
        ('Area Jakarta', 'Konvensional', 'Active', 1, 0, 'N', 2000, 1000, date(2026, 3, 1), '8.0'),
        ('Area Jakarta', 'Konvensional', 'Restructured', 3, 95, 'Y', 1500, 1000, date(2022, 3, 1), '6.0'),
        ('Area Medan', 'Syariah', 'Active', 2, 40, 'N', 3000, 2000, date(2025, 3, 1), '8.0'),
        ('Area Medan', 'Konvensional', 'Closed', 1, 0, 'N', 900, 0, date(2021, 3, 1), '8.0'),
    ], start=1):
        rows.append({
            'Customer_CIF': Dec(n), 'Area': area, 'Branch (Syariah/Konvensional)': kind, 'Branch_Name': f'Branch {n}  ',
            'Status': status.ljust(12), 'Kolektibilitas': f'{kol} ', 'Days_Past_Due': Dec(dpd), 'NPL Flag': npl,
            'Original_Balance_Equivalent_IDR/ Plafon': Dec(plafon * MIO), 'Balance_Equivalent_IDR': Dec(os_ * MIO),
            'Open_Date': opened, 'Maturity_Date': date(2040, 1, 1),
            'Paid_Off_Date': date(2025, 1, 1) if status == 'Closed' else None, 'Periode Audit/As of': date(2026, 12, 10),
            'Facility_Tenure': Dec(15), 'Interest Rate': Dec(rate), 'Interest Rate from Pricing': Dec('7.0'),
            'Interest Rate Flag': 'Fixed', 'LTV': Dec('70'), 'Primary/Secondary': 'Primary', 'Referal': 'Branch',
            'Product_Description': 'KPR Test', 'Sales Name_With Branch': f'RCS-{n}', 'Sales RCS': 'RCS-1',
        })
    return pd.DataFrame(rows)


def from_sql(fn, df):
    """Run fn as if the view returned df."""
    with mock.patch.object(D, 'connect', return_value=mock.Mock()), mock.patch.object(D, 'read_view', return_value=df), \
            mock.patch.multiple(S, DATA_SOURCE='database', DATABASE='TestDB', ONERM_VIEW='dbo.vw_OneRM',
                                MORTGAGE_VIEW='dbo.vw_Mortgage', ALERT_RULES_VIEW=None):
        return fn()


class SqlSource(unittest.TestCase):
    def test_onerm(self):
        p = from_sql(B.build_payloads, onerm_rows())
        self.assertEqual(p['regions']['regions'], [
            {'name': 'Region 1 - Jakarta', 'branches': 1, 'accounts': 3, 'plafondB': 2.2, 'outstandingB': 1.5, 'issues': 1},
            {'name': 'Region 5 - Sumatera', 'branches': 1, 'accounts': 2, 'plafondB': 0.8, 'outstandingB': 0.6, 'issues': 2},
        ])
        self.assertEqual(p['regions']['source'], 'TestDB.dbo.vw_OneRM')
        self.assertEqual(p['er']['ER_POTENTIAL']['Medan - Test']['ER-03'], 1)
        self.assertEqual(p['accounts']['SAMPLE_META']['lists']['name'][0], 'Test 1')   # char padding removed
        lists = p['accounts']['SAMPLE_META']['lists']   # agent and developer names stay apart
        self.assertEqual((lists['agent'], lists['developer']), (['Agent Test'], ['PT Test']))

    def test_mortgage(self):
        p = from_sql(K.build_payload, mortgage_rows())
        s = p['views']['All regions']['audit']['summary']
        self.assertEqual((s['osB'], s['accounts'], s['npl'], s['plafonB']), (4.0, 3, 25.0, 6.5))
        self.assertEqual(p['regions'], ['All regions', 'Jakarta', 'Syariah'])   # Sumatera has only a closed account
        self.assertEqual(p['source'], 'TestDB.dbo.vw_Mortgage')
        df, _ = from_sql(K.load_source, mortgage_rows())
        with mock.patch.object(R, 'MIN_ACCOUNTS', 1):
            self.assertEqual(R.rm_rows(df)[0]['accounts'], 4)

    def test_problems_stop_the_build(self):
        for build, rows in ((B.build_payloads, onerm_rows()), (K.build_payload, mortgage_rows())):
            with self.assertRaisesRegex(SystemExit, 'no rows'):
                from_sql(build, rows.iloc[0:0])
            with self.assertRaisesRegex(SystemExit, 'Missing columns'):
                from_sql(build, rows.drop(columns='LTV'))
        with self.assertRaisesRegex(SystemExit, 'Area Mars'):
            from_sql(K.build_payload, mortgage_rows().replace('Area Jakarta', 'Area Mars'))

    def test_no_fallback_to_excel(self):
        with mock.patch.multiple(S, DATA_SOURCE='database', SERVER='<TODO server name>'):
            for build in (B.build_payloads, K.build_payload):
                with self.assertRaisesRegex(SystemExit, 'Fill in SERVER'):
                    build()


def write_fixtures():
    p = from_sql(B.build_payloads, onerm_rows())
    FIXTURES.mkdir(exist_ok=True)
    for name, data in (('onerm', {'ONERM': p['regions'], **p['er'], **p['accounts']}),
                       ('mortgage', from_sql(K.build_payload, mortgage_rows()))):
        (FIXTURES / f'{name}.json').write_text(json.dumps(data, indent=1) + '\n', encoding='utf-8')


if __name__ == '__main__':
    if '--write-fixtures' in sys.argv:
        sys.argv.remove('--write-fixtures')
        write_fixtures()
    unittest.main()
