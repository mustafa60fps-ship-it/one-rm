"""Tests for Excel normalization, DB persistence, and all analytics API endpoints."""
import datetime as dt
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.core import config
from app.core.db import SessionLocal, create_tables
from app.main import app
from app.mortgage.analytics import (
    build_consumer_lending_overview,
    build_kpr_dashboard,
    build_rm_analytics,
    build_rm_performance,
)
from app.mortgage.loader import _parse_npl_flag, _parse_status_value
from app.mortgage.models import MortgageCustomer


def test_parse_status_handles_excel_date_bug_and_numeric():
    assert _parse_status_value(dt.datetime(1900, 1, 1, 0, 0)) == 1
    assert _parse_status_value(dt.datetime(1900, 1, 2, 0, 0)) == 2
    assert _parse_status_value(1) == 1
    assert _parse_status_value(2) == 2
    assert _parse_status_value('Closed') == 2
    assert _parse_status_value('Restructured') == 3


def test_parse_npl_flag_handles_excel_time_date_bug_and_values():
    assert not _parse_npl_flag(dt.time(0, 0))
    assert _parse_npl_flag(dt.datetime(1900, 1, 1, 0, 0))
    assert not _parse_npl_flag(0)
    assert _parse_npl_flag(1)
    assert _parse_npl_flag('Y')
    assert not _parse_npl_flag('N')


@pytest.fixture(scope='module')
def db_client():
    """Six customers in the test database, DATA_SOURCE=db."""
    create_tables()
    base_date = dt.date(2026, 11, 10)
    with SessionLocal.begin() as session:
        session.execute(delete(MortgageCustomer))
        for i in range(6):
            is_npl = i == 5
            is_closed = i == 4
            dpd = 120 if is_npl else (15 if i == 3 else 0)
            kol = 4 if is_npl else (2 if i == 3 else 1)
            session.add(MortgageCustomer(
            account_no=f'120000000000000000{i}',
            customer_cif=700000000001 + i,
            customer_name=f'Customer {i}',
            facility_id=900000000001 + i,
            branch_code='JKT001' if i < 4 else 'SBY001',
            branch_name='Jakarta Pusat' if i < 4 else 'Surabaya',
            region='Jakarta' if i < 4 else 'Jawa Timur & Bali Nusra',
            primary_secondary='Primary' if i % 2 == 0 else 'Secondary',
            sales_rcs='Andi Pratama',
            sales_branch_rcs='Rizky Maulana',
            parking_branch_rcs='Jakarta Pusat',
            referal='Developer Referral' if i < 3 else 'Walk-in',
            developer_agent_name='Nusantara Realty',
            developer_category='Developer Nasional',
            periode_audit='2026-11',
            updated_dpd=dpd,
            product_id='PRD001',
            product_description='KPR Pembelian Rumah',
            sbu_code=1,
            sbu_name='Consumer Banking',
            kolektibilitas=kol,
            days_past_due=dpd,
            original_balance_idr=2_000_000_000,
            balance_idr=0 if is_closed else 1_500_000_000,
            release_amount=1_950_000_000,
            open_date=dt.date(2026, (i % 10) + 1, 5),
            maturity_date=dt.date(2036, 1, 5),
            paid_off_date=base_date if is_closed else None,
            system_date=dt.date(2026, 12, 11),
            status=2 if is_closed else 1,
            npl_flag=is_npl,
            cbp_flag='Y' if i % 2 == 0 else 'N',
            interest_rate=Decimal('8.50'),
            facility_purpose='Pembelian Rumah Tinggal',
            current_application_status='Pencairan Selesai',
            ))
    old = config.DATA_SOURCE
    config.DATA_SOURCE = 'db'
    yield TestClient(app)
    config.DATA_SOURCE = old


def test_root_and_health_endpoints(db_client):
    root_res = db_client.get('/')
    assert root_res.status_code == 200
    assert 'endpoints' in root_res.json()

    res = db_client.get('/api/health/')
    assert res.status_code == 200
    assert res.json()['status'] == 'ok'
    assert res.json()['dbCustomerCount'] == 6


def test_kpr_dashboard_endpoint(db_client):
    res = db_client.get('/api/v1/kpr/dashboard/?region=All%20regions')
    assert res.status_code == 200
    summary = res.json()['views']['All regions']['audit']['summary']
    assert summary['accounts'] == 5
    assert summary['osB'] == 7.5
    assert summary['npl'] == 20.0


def test_rm_analytics_and_performance_endpoints(db_client):
    res_rm = db_client.get('/api/v1/rm/analytics/')
    assert res_rm.status_code == 200
    assert 'rmRegionList' in res_rm.json()

    res_perf = db_client.get('/api/v1/rm/performance/?area=All%20areas')
    assert res_perf.status_code == 200
    rms = res_perf.json()['areas']['All areas']
    assert len(rms) == 1
    assert rms[0]['code'] == 'Andi Pratama'
    assert rms[0]['accounts'] == 6


def test_consumer_lending_overview_and_customer_list(db_client):
    res_ov = db_client.get('/api/v1/consumer-lending/overview/?region=Jakarta')
    assert res_ov.status_code == 200
    assert res_ov.json()['regional']['region'] == 'Jakarta'

    res_list = db_client.get('/api/v1/mortgage/customers/?region=Jakarta&npl=false')
    assert res_list.status_code == 200
    assert res_list.json()['count'] == 4

    res_detail = db_client.get('/api/v1/mortgage/customers/1200000000000000005/')
    assert res_detail.status_code == 200
    assert res_detail.json()['npl_flag'] is True

    assert db_client.get('/api/v1/mortgage/customers/nope/').status_code == 404


def test_unknown_region_is_404(db_client):
    assert db_client.get('/api/v1/wcl/dashboard/?region=Atlantis').status_code == 404


@pytest.mark.skipif(not config.MORTGAGE_EXCEL_PATH.exists(), reason='Mortgage Excel not found')
def test_excel_real_file_smoke_if_present(monkeypatch):
    monkeypatch.setattr(config, 'DATA_SOURCE', 'excel')
    kpr = build_kpr_dashboard('All regions')
    assert kpr['views']['All regions']['audit']['summary']['accounts'] == 9086
    rm = build_rm_analytics('All areas')
    assert len(rm['rmRegionList']) == 5
    perf = build_rm_performance('All areas')
    assert len(perf['areas']['All areas']) == 18
    cl = build_consumer_lending_overview()
    assert len(cl['regions']) == 5


@pytest.mark.skipif(not config.MORTGAGE_EXCEL_PATH.exists(), reason='Mortgage Excel not found')
def test_excel_customer_list(monkeypatch):
    monkeypatch.setattr(config, 'DATA_SOURCE', 'excel')
    res = TestClient(app).get('/api/v1/mortgage/customers/?region=Jakarta&page_size=5')
    assert res.status_code == 200
    assert len(res.json()['results']) == 5
