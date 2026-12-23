"""Tìm trong nội dung tin nhắn: không phân biệt dấu, chỉ hội thoại của mình, có đoạn trích."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from src.assistant_api.agent.llm import FakeLLM, FakeResponse
from src.assistant_api.message_search import fold, snippet
from src.assistant_api.models import NguoiDung
from src.shared.text_search import like_pattern
from tests.assistant.conftest import chat, login

ANSWER = (
    "Theo quy chế, sinh viên có điểm trung bình học kỳ từ 3,2 trở lên và không bị kỷ luật thì "
    "được xét **học bổng** khuyến khích học tập; em nộp đơn tại phòng Công tác sinh viên."
)


# ----- đơn vị --------------------------------------------------------------------
def test_fold_keeps_length_and_drops_marks() -> None:
    text = "Đăng ký HỌC BỔNG"
    assert fold(text) == "dang ky hoc bong"
    assert len(fold(text)) == len(text)


def test_like_pattern_escapes_wildcards() -> None:
    assert like_pattern("  đăng   ký ") == "%dăng ký%"
    assert like_pattern("100%_[x]") == "%100\\%\\_\\[x]%"


def test_snippet_around_match() -> None:
    s = snippet(ANSWER, "hoc bong")
    assert s.match == "học bổng"  # giữ nguyên chữ gốc có dấu
    assert s.before.startswith("…") and s.before.endswith("được xét ")
    assert s.after.startswith(" khuyến khích") and s.after.endswith("sinh viên.")  # hết câu
    assert "*" not in s.before + s.after  # bỏ ký hiệu markdown


def test_snippet_without_match_shows_head() -> None:
    s = snippet("Chào em", "xyz")
    assert (s.before, s.match, s.after) == ("", "", "Chào em")


# ----- API ------------------------------------------------------------------------
@pytest.fixture
def seeded(
    client: TestClient, student: NguoiDung, script: Callable[..., FakeLLM]
) -> tuple[dict[str, str], int, int]:
    script(FakeResponse(text=ANSWER), FakeResponse(text="Lịch thi có trên trang Học tập."))
    headers = login(client, student.email)
    first = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    chat(client, headers, first, "Điều kiện xét học bổng là gì?")
    second = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    chat(client, headers, second, "Xem lịch thi ở đâu")
    return headers, first, second


def search(client: TestClient, headers: dict[str, str], q: str) -> list[dict]:
    r = client.get("/api/conversations/search", params={"q": q}, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def test_search_without_accents_one_hit_per_conversation(
    client: TestClient, seeded: tuple[dict[str, str], int, int]
) -> None:
    headers, first, second = seeded
    hits = [h for h in search(client, headers, "HOC BONG") if h["hoi_thoai_id"] in (first, second)]
    # Câu hỏi và câu trả lời đều khớp -> chỉ một kết quả (tin mới nhất: câu trả lời)
    assert len(hits) == 1
    (hit,) = hits
    assert hit["hoi_thoai_id"] == first and hit["vai_tro"] == "assistant"
    assert hit["khop"] == "học bổng" and hit["tieu_de"] == "Điều kiện xét học bổng là gì?"
    assert hit["created_at"].endswith("+07:00")

    ids = {h["hoi_thoai_id"] for h in search(client, headers, "đăng ký")}
    assert not ids & {first, second}  # không có "đăng ký" trong hai cuộc này
    found = {h["hoi_thoai_id"] for h in search(client, headers, "dieu kien")}  # đ trong câu hỏi
    assert first in found and second not in found
    assert second in {h["hoi_thoai_id"] for h in search(client, headers, "lich thi")}


def test_wildcards_are_literal(client: TestClient, seeded: tuple[dict[str, str], int, int]) -> None:
    headers, first, second = seeded
    ids = {h["hoi_thoai_id"] for h in search(client, headers, "%%")}
    assert not ids & {first, second}


def test_other_student_cannot_find_my_messages(
    client: TestClient,
    other_student: NguoiDung,
    seeded: tuple[dict[str, str], int, int],
) -> None:
    _, first, second = seeded
    intruder = login(client, other_student.email)
    ids = {h["hoi_thoai_id"] for h in search(client, intruder, "học bổng")}
    assert not ids & {first, second}


def test_query_too_short_is_rejected(client: TestClient, student: NguoiDung) -> None:
    headers = login(client, student.email)
    r = client.get("/api/conversations/search", params={"q": "a"}, headers=headers)
    assert r.status_code == 422
