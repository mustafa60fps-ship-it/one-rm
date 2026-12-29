"""
CA Platform API (FastAPI).  Start it from the backend folder with:
    py -m uvicorn app.main:app --port 8000 --reload
Interactive docs: http://localhost:8000/docs
"""
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.core import config
from app.mortgage.router import router as mortgage_router
from app.onerm import service as onerm_service
from app.onerm.router import router as onerm_router

app = FastAPI(title='One RM Analytics & Consumer Lending API', description='Read-only dashboard data')

if config.CORS_ALLOWED_ORIGINS:
    app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ALLOWED_ORIGINS, allow_methods=['GET', 'POST'])

app.include_router(mortgage_router)
app.include_router(onerm_router)


@app.get('/', tags=['meta'])
def api_root(request: Request):
    """API root listing the endpoints."""
    base = str(request.base_url).rstrip('/')
    v1 = ['consumer-lending/overview', 'kpr/dashboard', 'rm/performance', 'mortgage/filters',
          'mortgage/customers']
    return {
        'service': 'One RM Analytics & Consumer Lending API',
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
    """Is the API up, and when it last read One RM. Both modules read SQL Server (scripts/db_settings.py)."""
    return {
        'status': 'ok',
        'ok': True,
        'onerm': onerm_service.status(),
    }
