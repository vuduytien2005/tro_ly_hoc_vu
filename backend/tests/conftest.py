"""Chạy trên máy không có SQL Server (GitHub Actions): đặt KHONG_CSDL=1 -> BỎ QUA (hiện rõ là
skipped, không tính là đạt) các test chạm CSDL. Trên máy dev không đặt biến này: chạy đủ."""

import os

import pytest

# `harness`: AgentHarness (evaluation) mở giao dịch trên cả hai CSDL
DB_FIXTURES = {"db", "connection", "session_factory", "harness"}
# Test tự mở kết nối, không qua fixture
DB_FILES = {"test_db.py", "test_locking.py", "test_zz_minimal_approval.py"}
DB_TESTS = {
    "test_dry_run_full_loop_leaves_no_data",
    "test_dry_run_selected_ids_still_fills_whole_knowledge_base",
}


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    if os.environ.get("KHONG_CSDL") != "1":
        return
    skip = pytest.mark.skip(reason="cần SQL Server")
    for item in items:
        fixtures = set(getattr(item, "fixturenames", ()))
        if fixtures & DB_FIXTURES or item.path.name in DB_FILES or item.name in DB_TESTS:
            item.add_marker(skip)
