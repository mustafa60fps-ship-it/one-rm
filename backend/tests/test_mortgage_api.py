"""Tests for the Status / NPL FLAG parsing and the analytics API endpoints, on made-up rows of the SQL Server view."""
import datetime as dt
from decimal import Decimal
from unittest import mock

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from test_sql_source import from_sql, onerm_rows

from app.main import app
from app.mortgage import loader
from app.mortgage.loader import _parse_npl_flag, _parse_status_value
from app.onerm import service

import db_connection  # noqa: E402  (scripts/ is put on sys.path by config)
import db_settings  # noqa: E402


def test_parse_status():
    assert _parse_status_value(1) == 1
    assert _parse_status_value(2) == 2
    assert _parse_status_value(Decimal(3)) == 3
    assert _parse_status_value('Closed') == 2
    assert _parse_status_value('Restructured') == 3


def test_parse_npl_flag():
    assert not _parse_npl_flag(0)
    assert _parse_npl_flag(1)
    assert _parse_npl_flag(True)
    assert _parse_npl_flag('Y')
    assert not _parse_npl_flag('N')
    assert not _parse_npl_flag(None)


@pytest.fixture
def client():
    """Six customers in the view."""
    rows = []
    for i in range(6):
        is_npl = i == 5
        is_closed = i == 4
        dpd = 120 if is_npl else (15 if i == 3 else 0)
        row = dict.fromkeys(loader.RAW_COLUMNS, 'Test')
        row.update({
            'Account_No': f'120000000000000000{i}', 'Customer_CIF': 700000000001 + i, 'Customer_Name': f'Customer {i}',
            'Facility_ID': 900000000001 + i, 'Branch_Code': 'JKT001' if i < 4 else 'SBY001',
            'Branch_Name': 'Jakarta Pusat' if i < 4 else 'Surabaya', 'Region': 'Jakarta' if i < 4 else 'Jawa Timur & Bali Nusra',
            'Primary_Secondary': 'Primary' if i % 2 == 0 else 'Secondary', 'Sales RCS': 'Andi Pratama',
            'Referal': 'Developer Referral' if i < 3 else 'Walk-in', 'Updated DPD': dpd, 'SBU_Code': 1,
            'Kolektibilitas': 4 if is_npl else (2 if i == 3 else 1), 'Days_Past_Due': dpd,
            'Original_Balance_Equivalent_IDR': Decimal(2_000_000_000),
            'Balance_Equivalent_IDR': Decimal(0 if is_closed else 1_500_000_000), 'RELEASE_AMOUNT': Decimal(1_950_000_000),
            'Open_Date': dt.date(2026, i + 1, 5), 'Maturity_Date': dt.date(2036, 1, 5),
            'Paid_Off_Date': dt.date(2026, 11, 10) if is_closed else None, 'System_Date': dt.date(2026, 12, 11),
            'Status': 2 if is_closed else 1, 'NPL FLAG': int(is_npl), 'CBP Flag': 'Y' if i % 2 == 0 else 'N',
            'Interest Rate': Decimal('8.50'),
        })
        rows.append(row)
    with mock.patch.object(db_connection, 'connect', return_value=mock.Mock()), \
            mock.patch.object(db_connection, 'read_view', return_value=pd.DataFrame(rows)), \
            mock.patch.dict(loader._SQL_CACHE, {'at': 0.0, 'df': None}):
        yield TestClient(app)


def test_root_and_health_endpoints(client):
    root_res = client.get('/')
    assert root_res.status_code == 200
    assert 'endpoints' in root_res.json()

    res = client.get('/api/health/')
    assert res.status_code == 200
    assert res.json()['status'] == 'ok'


def test_kpr_dashboard_endpoint(client):
    res = client.get('/api/v1/kpr/dashboard/?region=All%20regions')
    assert res.status_code == 200
    summary = res.json()['views']['All regions']['audit']['summary']
    assert summary['accounts'] == 5
    assert summary['osB'] == 7.5
    assert summary['npl'] == 20.0


def test_rm_performance_endpoint(client):
    res_perf = client.get('/api/v1/rm/performance/?area=All%20areas')
    assert res_perf.status_code == 200
    rms = res_perf.json()['areas']['All areas']
    assert len(rms) == 1
    assert rms[0]['code'] == 'Andi Pratama'
    assert rms[0]['accounts'] == 6


def test_consumer_lending_overview_and_customer_list(client):
    res_ov = client.get('/api/v1/consumer-lending/overview/?region=Jakarta')
    assert res_ov.status_code == 200
    assert res_ov.json()['regional']['region'] == 'Jakarta'

    res_list = client.get('/api/v1/mortgage/customers/?region=Jakarta&npl=false')
    assert res_list.status_code == 200
    assert res_list.json()['count'] == 4

    res_detail = client.get('/api/v1/mortgage/customers/1200000000000000005/')
    assert res_detail.status_code == 200
    assert res_detail.json()['npl_flag'] is True

    assert client.get('/api/v1/mortgage/customers/nope/').status_code == 404


def test_customer_list_filters_and_pages(client):
    get = lambda q: client.get(f'/api/v1/mortgage/customers/?{q}')  # noqa: E731
    page = get('page=2&page_size=4').json()
    assert (page['count'], page['page'], len(page['results'])) == (6, 2, 2)
    assert get('status=2').json()['count'] == 1
    assert get('ordering=-dpd').json()['results'][0]['days_past_due'] == 120
    assert get('status=abc').status_code == 400


def test_unknown_region_is_404(client):
    assert client.get('/api/v1/kpr/dashboard/?region=Atlantis').status_code == 404


def test_onerm_endpoints(monkeypatch):
    monkeypatch.setitem(service._cache, 'data', None)
    app_client = TestClient(app)
    ok = from_sql(lambda: app_client.get('/api/onerm/accounts?region=Sumatera'), onerm_rows())
    assert ok.status_code == 200
    assert len(ok.json()['SAMPLE_ROWS']) == 2
    monkeypatch.setitem(service._cache, 'data', None)
    monkeypatch.setattr(db_settings, 'SERVER', '<TODO server name>')
    res = app_client.get('/api/onerm/regions')     # not filled in: the reason, no figures
    assert res.status_code == 503
    assert 'Fill in SERVER' in res.json()['detail']
