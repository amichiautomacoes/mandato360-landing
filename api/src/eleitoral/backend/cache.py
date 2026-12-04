"""Bounded, expiring caches for remote data shared by dashboard sessions."""

from collections import OrderedDict
from copy import deepcopy
from functools import wraps
from threading import RLock
from time import monotonic


def cached_data(*, ttl: int = 600, max_entries: int = 32, scope=None):
    def decorate(load):
        entries = OrderedDict()
        lock = RLock()

        @wraps(load)
        def read(*args, **kwargs):
            key = (scope() if scope else None, args, tuple(sorted(kwargs.items())))
            with lock:
                cached = entries.get(key)
                if cached is None or cached[0] <= monotonic():
                    value = load(*args, **kwargs)
                    entries[key] = (monotonic() + ttl, value)
                else:
                    value = cached[1]
                entries.move_to_end(key)
                if len(entries) > max_entries:
                    entries.popitem(last=False)
            return deepcopy(value)

        def clear() -> None:
            with lock:
                entries.clear()

        read.clear = clear
        return read

    return decorate
