"""
Loads the One RM data once and keeps it in memory for ONERM_CACHE_SECONDS.
The numbers come from scripts/build_onerm_data.py (build_payloads), the same code that writes the generated
data files in src/features/onerm/data/, so the API and the dashboard files always agree.
"""
import threading
import time
from datetime import datetime

from app.core import config

import build_onerm_data as B  # noqa: E402  (scripts/ is put on sys.path by config)
import db_settings  # noqa: E402

_lock = threading.Lock()
_cache = {'at': 0.0, 'data': None}


def get_data(refresh=False):
    with _lock:
        stale = time.time() - _cache['at'] > config.ONERM_CACHE_SECONDS
        if refresh or _cache['data'] is None or stale:
            p = B.build_payloads()            # source = DATA_SOURCE in scripts/db_settings.py
            _cache['data'] = {
                'regions': p['regions'], 'er': p['er'], 'accounts': p['accounts'],
                'info': {'source': p['meta']['file'], 'mapping': p['meta']['mapping'], 'rows': int(len(p['df'])),
                         'loadedAt': datetime.now().isoformat(timespec='seconds')},
            }
            _cache['at'] = time.time()
        return _cache['data']


def status():
    d = _cache['data']
    return {'dataSource': db_settings.DATA_SOURCE, 'loaded': d is not None, **(d['info'] if d else {})}
