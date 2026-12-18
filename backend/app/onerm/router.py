"""
One RM Analytics endpoints (read-only). Each returns the same shape as the matching generated file in
frontend/src/features/onerm/data/:
    GET  /api/onerm/regions           = ONERM          (rmRegionData.ts)
    GET  /api/onerm/er                = ER_* constants (rmErData.ts)
    GET  /api/onerm/accounts[?region=Jakarta]
                                      = SAMPLE_META + SAMPLE_ROWS (rmSampleData.ts), optionally one region only
    POST /api/onerm/refresh           read Excel / SQL Server again now (instead of waiting for the cache)
"""
from fastapi import APIRouter, HTTPException

from app.onerm import service

router = APIRouter(prefix='/api/onerm', tags=['one rm'])


def _load(refresh=False):
    """A failed Excel / database read becomes a clear 503 message instead of a stack trace."""
    try:
        return service.get_data(refresh)
    except (Exception, SystemExit) as e:  # noqa: BLE001  SystemExit = the build script's own error messages
        raise HTTPException(503, f'Could not load the One RM data: {e}') from e


@router.get('/regions')
def regions():
    return _load()['regions']


@router.get('/er')
def er():
    return _load()['er']


@router.get('/accounts')
def accounts(region: str | None = None):
    data = _load()['accounts']
    if not region or region == 'All areas':
        return data
    meta = data['SAMPLE_META']
    known = {b['region'] for b in meta['branches']}
    if region not in known:
        raise HTTPException(400, f'Unknown region: {region}. Known: {", ".join(sorted(known))}')
    keep = {i for i, b in enumerate(meta['branches']) if b['region'] == region}
    col = meta['fields'].index('branch')
    return {'SAMPLE_META': meta, 'SAMPLE_ROWS': [r for r in data['SAMPLE_ROWS'] if r[col] in keep]}


@router.post('/refresh')
def refresh():
    _load(refresh=True)
    return {'ok': True, **service.status()}
