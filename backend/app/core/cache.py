import time
import threading
from collections import OrderedDict
from typing import Any, Iterable, Optional


class InMemoryTTLCache:
    """
    Cache em memória thread-safe com expiração por TTL e remoção LRU.
    Ideal para metadados públicos de embed (JSON leve por video_id),
    eliminando leituras repetidas no PostgreSQL sem exigir Redis.
    """

    def __init__(self, default_ttl_seconds: int = 60, max_items: int = 1000):
        self._default_ttl = max(0, int(default_ttl_seconds))
        self._max_items = max(1, int(max_items))
        self._store: OrderedDict[str, tuple[float, Any]] = OrderedDict()
        self._lock = threading.RLock()

    @property
    def default_ttl_seconds(self) -> int:
        return self._default_ttl

    def get(self, key: str) -> Optional[Any]:
        if self._default_ttl <= 0:
            return None

        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None

            expires_at, value = entry
            if now >= expires_at:
                self._store.pop(key, None)
                return None

            self._store.move_to_end(key)
            return value

    def set(self, key: str, value: Any, ttl_seconds: Optional[int] = None) -> None:
        ttl = self._default_ttl if ttl_seconds is None else max(0, int(ttl_seconds))
        if ttl <= 0:
            return

        expires_at = time.monotonic() + ttl
        with self._lock:
            self._store[key] = (expires_at, value)
            self._store.move_to_end(key)
            while len(self._store) > self._max_items:
                self._store.popitem(last=False)

    def delete(self, key: str) -> None:
        with self._lock:
            self._store.pop(key, None)

    def delete_many(self, keys: Iterable[str]) -> None:
        with self._lock:
            for key in keys:
                self._store.pop(key, None)

    def delete_prefix(self, prefix: str) -> None:
        with self._lock:
            keys_to_remove = [k for k in self._store.keys() if k.startswith(prefix)]
            for key in keys_to_remove:
                self._store.pop(key, None)

    def clear(self) -> None:
        with self._lock:
            self._store.clear()

    def size(self) -> int:
        with self._lock:
            return len(self._store)
