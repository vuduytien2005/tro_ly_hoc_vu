"""Giới hạn tần suất (bổ sung 03/12/2026): chống dò mật khẩu và chống gửi tin nhắn dồn dập.

Cửa sổ trượt trong bộ nhớ: mỗi khóa giữ mốc thời gian các lần "tính" trong `window` giây gần nhất.
Đủ cho bản chạy một tiến trình (máy cá nhân, demo). Chạy nhiều tiến trình / nhiều máy thì cần kho
dùng chung (vd Redis) — ghi ở "Hạn chế đã biết" của docs/10-ra-soat-bao-mat.md.
"""

import math
import threading
import time
from collections import deque
from collections.abc import Callable
from http import HTTPStatus

from src.assistant_api.errors import ApiError


class SlidingWindow:
    """Đếm sự kiện theo khóa trong cửa sổ trượt; an toàn khi nhiều luồng (endpoint đồng bộ)."""

    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self._clock = clock
        self._events: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def _recent(self, key: str, window: float) -> deque[float]:
        events = self._events.get(key)
        if events is None:
            return deque()
        cutoff = self._clock() - window
        while events and events[0] <= cutoff:
            events.popleft()
        if not events:
            del self._events[key]  # không giữ khóa cũ mãi trong bộ nhớ
        return events

    def retry_after(self, key: str, limit: int, window: float) -> float | None:
        """Đã đủ `limit` lần trong cửa sổ -> số giây phải chờ; chưa đủ (hoặc limit <= 0) -> None."""
        if limit <= 0:
            return None
        with self._lock:
            events = self._recent(key, window)
            if len(events) < limit:
                return None
            return max(events[0] + window - self._clock(), 0.0)

    def add(self, key: str) -> None:
        with self._lock:
            self._events.setdefault(key, deque()).append(self._clock())

    def reset(self, key: str) -> None:
        with self._lock:
            self._events.pop(key, None)


def wait_text(seconds: float) -> str:
    """Số giây chờ -> chữ tiếng Việt ("45 giây", "3 phút")."""
    if seconds < 60:
        return f"{max(math.ceil(seconds), 1)} giây"
    return f"{math.ceil(seconds / 60)} phút"


def too_many(code: str, message: str, seconds: float) -> ApiError:
    """Lỗi 429 kèm header Retry-After (giây, làm tròn lên)."""
    error = ApiError(code, message, HTTPStatus.TOO_MANY_REQUESTS)
    error.headers = {"Retry-After": str(max(math.ceil(seconds), 1))}
    return error
