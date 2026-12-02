"""Tiện ích HTTP dùng chung.

Vì sao có (02/12/2026): mỗi lần tạo `httpx.AsyncClient()`, httpx dựng lại SSL context và nạp
kho chứng chỉ (~150 ms CPU trên Windows), kể cả khi chỉ gọi `http://127.0.0.1`. MCP server tạo
một client cho mỗi lần gọi qlsv_api, nên mỗi lần gọi công cụ mất thêm ~150 ms; vì đó là việc CPU
chặn vòng lặp sự kiện, các lần gọi song song còn bị xếp hàng. Dùng chung một SSL context (chỉ
đọc sau khi tạo, an toàn khi dùng chung) đưa chi phí tạo client xuống ~2 ms mà không đổi cách
kiểm tra chứng chỉ.
"""

import ssl
from functools import lru_cache


@lru_cache
def ssl_context() -> ssl.SSLContext:
    """SSL context mặc định (kiểm tra chứng chỉ như httpx), tạo một lần cho cả tiến trình."""
    return ssl.create_default_context()
