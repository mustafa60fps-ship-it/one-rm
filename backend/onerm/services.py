"""
Loads the One RM and Mortgage data once each and keeps them in memory for ONERM_CACHE_SECONDS.
The numbers come from scripts/build_onerm_data.py and build_kpr_data.py, the same code that writes src/*Data.js,
so the API and the dashboard files always agree.
"""
import sys
import threading
import time
from datetime import datetime

from django.conf import settings

if str(settings.SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(settings.SCRIPTS_DIR))

import build_kpr_data as K  # noqa: E402
import build_onerm_data as B  # noqa: E402
import db_settings  # noqa: E402

_lock = threading.Lock()
_cache = {}   # 'onerm' / 'mortgage' -> {'at', 'info', 'data'}


def _load_onerm():
    p = B.build_payloads()            # source = DATA_SOURCE in scripts/db_settings.py
    return {'regions': p['regions'], 'er': p['er'], 'accounts': p['accounts']}, p['meta']['file'], int(len(p['df']))


def _load_mortgage():
    p = K.build_payload()
    return p, p['source'], p['rows']


_LOADERS = {'onerm': _load_onerm, 'mortgage': _load_mortgage}


def get_data(name, refresh=False):
    with _lock:
        c = _cache.get(name)
        if refresh or c is None or time.time() - c['at'] > settings.ONERM_CACHE_SECONDS:
            data, source, rows = _LOADERS[name]()
            c = _cache[name] = {
                'at': time.time(), 'data': data,
                'info': {'source': source, 'rows': rows, 'loadedAt': datetime.now().isoformat(timespec='seconds')},
            }
        return c['data']


def _info(name):
    c = _cache.get(name)
    return {'loaded': c is not None, **(c['info'] if c else {})}


def status():
    return {'dataSource': db_settings.DATA_SOURCE, **_info('onerm'), 'mortgage': _info('mortgage')}
