"""
CA Platform API (FastAPI).  Start it from the backend folder with:
    py -m uvicorn app.main:app --port 8000 --reload
Interactive docs: http://localhost:8000/docs
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.core import config
from app.core.db import create_tables
from app.mortgage.loader import db_row_count
from app.mortgage.router import router as mortgage_router
from app.onerm import service as onerm_service
from app.onerm.router import router as onerm_router



@asynccontextmanager
async def lifespan(_app: FastAPI):
    if config.DATA_SOURCE in {'db', 'auto'}:
        create_tables()
    yield


app = FastAPI(title='One RM Analytics & Consumer Lending API', description='Read-only dashboard data', lifespan=lifespan)

if config.CORS_ALLOWED_ORIGINS:
    app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ALLOWED_ORIGINS, allow_methods=['GET', 'POST'])

app.include_router(mortgage_router)
app.include_router(onerm_router)


@app.get('/', tags=['meta'])
def api_root(request: Request):
    """API root listing the endpoints."""
    base = str(request.base_url).rstrip('/')
    v1 = ['consumer-lending/overview', 'kpr/dashboard', 'rm/analytics', 'rm/performance', 'wcl/dashboard',
          'er/dashboard', 'mortgage/filters', 'mortgage/customers']
    return {
        'service': 'One RM Analytics & Consumer Lending API',
        'dataSource': config.DATA_SOURCE,
        'dbEngine': config.DB_ENGINE,
        'docs': f'{base}/docs',
        'endpoints': {
            'health': f'{base}/api/health/',
            **{p.replace('/', '_').replace('-', '_'): f'{base}/api/v1/{p}/' for p in v1},
            'onerm_regions': f'{base}/api/onerm/regions',
            'onerm_er': f'{base}/api/onerm/er',
            'onerm_accounts': f'{base}/api/onerm/accounts',
        },
    }


@app.get('/api/health/', tags=['meta'])
@app.get('/api/health', include_in_schema=False)
def health():
    """Is the API up, which sources it reads (mortgage: SQL Server/Excel/DB; One RM: SQL Server/Excel)."""
    return {
        'status': 'ok',
        'ok': True,
        'dataSource': config.DATA_SOURCE,
        'dbEngine': config.DB_ENGINE,
        'dbCustomerCount': db_row_count(),
        'mortgageExcelPath': str(config.MORTGAGE_EXCEL_PATH),
        'mortgageExcelExists': config.MORTGAGE_EXCEL_PATH.exists(),
        'onerm': onerm_service.status(),
    }
