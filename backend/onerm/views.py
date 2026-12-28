"""
Read-only JSON endpoints. Each returns the same shape as the matching generated file in src/:
    GET  /api/health                  is the API up, which source it reads
    GET  /api/onerm/regions           = ONERM          (src/rmRegionData.js)
    GET  /api/onerm/er                = ER_* constants (src/rmErData.js)
    GET  /api/onerm/accounts[?region=Jakarta]
                                      = SAMPLE_META + SAMPLE_ROWS (src/rmSampleData.js), optionally one region only
    GET  /api/mortgage                = kprData        (src/kprData.js)
    POST /api/onerm/refresh           read SQL Server again now (instead of waiting for the cache)
    POST /api/mortgage/refresh        same, for Mortgage
"""
from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_POST

from . import services


def _json(data, status=200):
    return JsonResponse(data, status=status, json_dumps_params={'ensure_ascii': False})


def _guard(fn):
    """A failed Excel / database read becomes a clear 503 message instead of an HTML error page."""
    def wrapper(request, *args, **kwargs):
        try:
            return fn(request, *args, **kwargs)
        except (Exception, SystemExit) as e:  # noqa: BLE001  SystemExit = the build script's own error messages
            return _json({'error': 'Could not load the data', 'detail': str(e)}, status=503)
    wrapper.__name__ = fn.__name__
    return wrapper


@require_GET
def health(request):
    return _json({'ok': True, **services.status()})


@require_GET
@_guard
def regions(request):
    return _json(services.get_data('onerm')['regions'])


@require_GET
@_guard
def er(request):
    return _json(services.get_data('onerm')['er'])


@require_GET
@_guard
def accounts(request):
    data = services.get_data('onerm')['accounts']
    region = request.GET.get('region')
    if not region or region == 'All areas':
        return _json(data)
    meta = data['SAMPLE_META']
    known = {b['region'] for b in meta['branches']}
    if region not in known:
        return _json({'error': f'Unknown region: {region}', 'regions': sorted(known)}, status=400)
    keep = {i for i, b in enumerate(meta['branches']) if b['region'] == region}
    col = meta['fields'].index('branch')
    return _json({'SAMPLE_META': meta, 'SAMPLE_ROWS': [r for r in data['SAMPLE_ROWS'] if r[col] in keep]})


@require_POST
@_guard
def refresh(request):
    services.get_data('onerm', refresh=True)
    return _json({'ok': True, **services.status()})


@require_GET
@_guard
def mortgage(request):
    return _json(services.get_data('mortgage'))


@require_POST
@_guard
def mortgage_refresh(request):
    services.get_data('mortgage', refresh=True)
    return _json({'ok': True, **services.status()})
