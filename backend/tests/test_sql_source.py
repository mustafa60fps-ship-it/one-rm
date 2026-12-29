"""The SQL Server path without a server: a fake connection returns a few made-up rows with the types pyodbc gives
(Decimal, date, padded char). The results are also the frontend's test data; rewrite those files with

    py tests/test_sql_source.py        (in the backend folder)
"""
import json
import sys
from datetime import date
from decimal import Decimal as Dec
from pathlib import Path
from unittest import mock

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.core import config  # noqa: E402
from app.mortgage import loader  # noqa: E402
from app.mortgage.analytics import build_consumer_lending_overview, build_kpr_dashboard, build_rm_performance  # noqa: E402

import build_onerm_data as B  # noqa: E402  (scripts/ is put on sys.path by config)
import db_connection as D  # noqa: E402
import db_settings as S  # noqa: E402

FIXTURES = config.BACKEND_DIR.parent / 'frontend' / 'src' / 'test'
MIO = 1_000_000


def onerm_rows():
    jkt = ('1', 'Jakarta - Test', 'Conventional', 'Jakarta', 'Region 1 - Jakarta', 'Jakarta Area I')
    mdn = ('2', 'Medan - Test', 'Sharia', 'Medan', 'Region 5 - Sumatera', 'Sumatera Area I')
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
            'Branch_Code': br[0], 'Branch_Name': br[1], 'Branch Type': br[2], 'City': br[3], 'Region': br[4], 'Area': br[5],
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
    for n, (region, branch, status, kol, dpd, npl, plafond, os_, opened) in enumerate([
        ('Jakarta', 'Jakarta Test', 1, 1, 0, 0, 2000, 1000, date(2026, 3, 1)),
        ('Jakarta', 'Jakarta Test', 3, 4, 95, 1, 1500, 1000, date(2022, 3, 1)),
        ('Sumatera', 'Medan Test', 1, 2, 40, 0, 3000, 2000, date(2025, 3, 1)),
        ('Sumatera', 'Medan Test', 2, 1, 0, 0, 900, 0, date(2021, 3, 1)),
    ], start=1):
        row = dict.fromkeys(loader.RAW_COLUMNS, 'Test')
        row.update({
            'Account_No': f'ACC{n:03}   ', 'Customer_CIF': Dec(n), 'Facility_ID': Dec(n), 'Branch_Name': branch.ljust(30),
            'Region': region, 'Primary_Secondary': 'Primary' if n % 2 else 'Secondary', 'Updated DPD': Dec(dpd),
            'SBU_Code': Dec(1), 'Kolektibilitas': f'{kol} ', 'Days_Past_Due': Dec(dpd),
            'Original_Balance_Equivalent_IDR': Dec(plafond * MIO), 'Balance_Equivalent_IDR': Dec(os_ * MIO),
            'RELEASE_AMOUNT': Dec(0), 'Open_Date': opened, 'Maturity_Date': date(2040, 1, 1),
            'Paid_Off_Date': date(2025, 1, 1) if status == 2 else None, 'System_Date': date(2026, 12, 10),
            'Status': Dec(status), 'NPL FLAG': Dec(npl), 'CBP Flag': 'Y', 'Interest Rate': Dec('8.0'),
        })
        rows.append(row)
    return pd.DataFrame(rows)


def from_sql(fn, df):
    """Run fn as if the view returned df."""
    with mock.patch.object(D, 'connect', return_value=mock.Mock()), mock.patch.object(D, 'read_view', return_value=df), \
            mock.patch.dict(loader._SQL_CACHE, {'at': 0.0, 'df': None}), \
            mock.patch.multiple(S, DATABASE='TestDB', ONERM_VIEW='dbo.vw_OneRM',
                                MORTGAGE_VIEW='dbo.vw_Mortgage', ALERT_RULES_VIEW=None):
        return fn()


def fixtures():
    p = from_sql(B.build_payloads, onerm_rows())
    return {'onerm': {'ONERM': p['regions'], **p['er'], **p['accounts']},
            'mortgage': from_sql(build_kpr_dashboard, mortgage_rows())}


def test_onerm():
    p = from_sql(B.build_payloads, onerm_rows())
    assert p['regions']['regions'] == [
        {'name': 'Jakarta', 'branches': 1, 'accounts': 3, 'plafondB': 2.2, 'outstandingB': 1.5, 'issues': 1},
        {'name': 'Sumatera', 'branches': 1, 'accounts': 2, 'plafondB': 0.8, 'outstandingB': 0.6, 'issues': 2},
    ]
    assert p['regions']['source'] == 'TestDB.dbo.vw_OneRM'
    assert p['er']['ER_POTENTIAL']['Medan - Test']['ER-03'] == 1
    assert p['accounts']['SAMPLE_META']['lists']['name'][0] == 'Test 1'   # char padding removed
    assert [b['area'] for b in p['accounts']['SAMPLE_META']['branches']] == ['Jakarta Area I', 'Sumatera Area I']
    lists = p['accounts']['SAMPLE_META']['lists']   # agent and developer names stay apart
    assert (lists['agent'], lists['developer']) == (['Agent Test'], ['PT Test'])


def test_mortgage():
    p = from_sql(build_kpr_dashboard, mortgage_rows())
    s = p['views']['All regions']['audit']['summary']
    assert (s['osB'], s['accounts'], s['npl'], s['plafonB']) == (4.0, 3, 25.0, 6.5)
    assert p['views']['All regions']['collection']['restructuring']['accounts'] == 1
    assert p['source'] == 'TestDB.dbo.vw_Mortgage'
    assert from_sql(lambda: build_rm_performance(min_accounts=1), mortgage_rows())['areas']['All areas'][0]['accounts'] == 4
    assert from_sql(build_consumer_lending_overview, mortgage_rows())['products'][0]['share'] == '3 open accounts'


def test_view_is_read_once_per_cache_period():
    def twice():
        build_kpr_dashboard()
        build_kpr_dashboard()
        return D.connect.call_count
    assert from_sql(twice, mortgage_rows()) == 1


@pytest.mark.parametrize('build, rows', [(B.build_payloads, onerm_rows()), (build_kpr_dashboard, mortgage_rows())])
def test_problems_are_reported(build, rows):
    with pytest.raises((SystemExit, RuntimeError), match='no rows'):
        from_sql(build, rows.iloc[0:0])
    with pytest.raises((SystemExit, RuntimeError), match='Missing columns'):
        from_sql(build, rows.drop(columns='Kolektibilitas'))


def test_no_settings_means_no_data(monkeypatch):
    monkeypatch.setattr(S, 'SERVER', '<TODO server name>')
    monkeypatch.setitem(loader._SQL_CACHE, 'df', None)
    with pytest.raises(SystemExit, match='Fill in SERVER'):
        B.build_payloads()
    with pytest.raises(RuntimeError, match='Fill in SERVER'):
        build_kpr_dashboard()
    overview = build_consumer_lending_overview()      # the other products must stay reachable
    assert 'Fill in SERVER' in overview['detail']
    assert [p['target'] for p in overview['products']] == ['kprAudit', 'wclAudit', 'plAudit', None]
    assert {p['value'] for p in overview['products'][1:]} == {'Not Connected Yet'}


def test_frontend_test_data_is_current():
    for name, data in fixtures().items():
        assert json.loads((FIXTURES / f'{name}.json').read_text(encoding='utf-8')) == data, 'run: py tests/test_sql_source.py'


if __name__ == '__main__':
    for name_, data_ in fixtures().items():
        (FIXTURES / f'{name_}.json').write_text(json.dumps(data_, indent=1) + '\n', encoding='utf-8', newline='\n')
