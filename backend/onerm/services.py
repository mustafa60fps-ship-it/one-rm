"""
Loads the One RM data once and keeps it in memory for ONERM_CACHE_SECONDS.
The numbers come from scripts/build_onerm_data.py (build_payloads), the same code that writes src/*Data.js,
so the API and the dashboard files always agree.
"""
import sys
import threading
import time
from datetime import datetime

from django.conf import settings

if str(settings.SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(settings.SCRIPTS_DIR))

import build_onerm_data as B  # noqa: E402
import db_settings  # noqa: E402

_lock = threading.Lock()
_cache = {'at': 0.0, 'data': None}


def get_data(refresh=False):
    with _lock:
        stale = time.time() - _cache['at'] > settings.ONERM_CACHE_SECONDS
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
