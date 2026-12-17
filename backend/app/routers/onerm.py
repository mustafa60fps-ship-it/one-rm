"""
Read-only JSON endpoints. Each returns the same shape as the matching generated file in src/features/onerm/data/:
    GET  /api/health                  is the API up, which source it reads
    GET  /api/onerm/regions           = ONERM          (rmRegionData.ts)
    GET  /api/onerm/er                = ER_* constants (rmErData.ts)
    GET  /api/onerm/accounts[?region=Jakarta]
                                      = SAMPLE_META + SAMPLE_ROWS (rmSampleData.ts), optionally one region only
    POST /api/onerm/refresh           read Excel / SQL Server again now (instead of waiting for the cache)
"""
from fastapi import APIRouter
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from .. import services

router = APIRouter(prefix='/api')


async def _load(refresh=False):
    """A failed Excel / database read becomes a clear 503 message instead of a stack trace."""
    try:
        return await run_in_threadpool(services.get_data, refresh)
    except (Exception, SystemExit) as e:  # noqa: BLE001  SystemExit = the build script's own error messages
        raise _Unavailable(str(e)) from e


class _Unavailable(Exception):
    pass


def unavailable_handler(_request, exc: _Unavailable):
    return JSONResponse({'error': 'Could not load the One RM data', 'detail': str(exc)}, status_code=503)


@router.get('/health')
def health():
    return {'ok': True, **services.status()}


@router.get('/onerm/regions')
async def regions():
    return (await _load())['regions']


@router.get('/onerm/er')
async def er():
    return (await _load())['er']


@router.get('/onerm/accounts')
async def accounts(region: str | None = None):
    data = (await _load())['accounts']
    if not region or region == 'All areas':
        return data
    meta = data['SAMPLE_META']
    known = {b['region'] for b in meta['branches']}
    if region not in known:
        return JSONResponse({'error': f'Unknown region: {region}', 'regions': sorted(known)}, status_code=400)
    keep = {i for i, b in enumerate(meta['branches']) if b['region'] == region}
    col = meta['fields'].index('branch')
    return {'SAMPLE_META': meta, 'SAMPLE_ROWS': [r for r in data['SAMPLE_ROWS'] if r[col] in keep]}


@router.post('/onerm/refresh')
async def refresh():
    await _load(refresh=True)
    return {'ok': True, **services.status()}
