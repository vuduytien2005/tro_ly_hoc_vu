"""Viết lại câu hỏi (rag/rewriter.py) và tích hợp multi-query trong Retriever."""

import json
import time
from collections.abc import Callable
from pathlib import Path

import pytest
from sqlalchemy.orm import Session

from src.rag.embedder import HashingEmbedder
from src.rag.retriever import Retriever, SearchOptions, rrf_fuse
from src.rag.rewriter import FakeRewriter, LiteLlmRewriter, needs_rewrite, parse_rewrite
from src.rag.store import VectorStore

ORIGINAL = "sv bi duoi hoc khi nao"
REWRITTEN = "Sinh viên bị buộc thôi học khi nào, cảnh báo học vụ hai lần liên tiếp"


# --- chọn lọc câu cần viết lại ---------------------------------------------
@pytest.mark.parametrize(
    "query",
    [
        "dieu kien tot nghiep la gi",  # không dấu
        "GPA bn thì bị cảnh báo",  # viết tắt
        "1 kì đăng kí tối đa bao nhiêu chỉ",  # chính tả không chuẩn
        "Rớt môn bắt buộc thì sao",  # văn nói
        "Nợ môn thể dục có được xét tốt nghiệp không ạ?",
    ],
)
def test_needs_rewrite_informal(query: str) -> None:
    assert needs_rewrite(query)


@pytest.mark.parametrize(
    "query",
    [
        "Một tín chỉ tương đương bao nhiêu giờ học tập?",
        "Điều kiện để được xét công nhận tốt nghiệp là gì?",
        "Học phần tiên quyết là gì?",
        "Điểm học phần thang 10 được chuyển sang điểm chữ như thế nào?",
        "GDP",  # quá ngắn để coi là "không dấu"
    ],
)
def test_needs_rewrite_formal(query: str) -> None:
    assert not needs_rewrite(query)


@pytest.mark.parametrize(
    "query",
    [
        "Em là sinh viên K22, thời gian tối đa để em hoàn thành chương trình là bao lâu?",
        "Mình muốn biết điều kiện xét học bổng khuyến khích học tập.",
        "Tôi có được đăng ký học vượt không?",
    ],
)
def test_needs_rewrite_personal(query: str) -> None:
    """Câu viết chuẩn nhưng xưng ngôi thứ nhất: chỉ viết lại khi bật personal (Bảng 4.3h)."""
    assert needs_rewrite(query)
    assert not needs_rewrite(query, personal=False)


def test_personal_pronoun_must_be_whole_word() -> None:
    assert not needs_rewrite("Điểm trung bình chung tích lũy được tính thế nào?")  # "điểm" ≠ "em"
    assert not needs_rewrite("Hồ sơ xin con dấu xác nhận gồm những gì?")  # "con" không tính


def test_rrf_fuse_weights() -> None:
    # Danh sách thứ hai trọng số 0,5: id 2 (hạng 1 ở danh sách nhẹ) không vượt id 1
    fused = rrf_fuse([[1, 3], [2, 1]], rrf_k=60, weights=[1.0, 0.5])
    assert [doc_id for doc_id, _ in fused] == [1, 3, 2]
    assert fused[0][1] == pytest.approx(1 / 61 + 0.5 / 62)


# --- parse_rewrite --------------------------------------------------------
@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ('{"cau_hoi": "học phần không đạt"}', "học phần không đạt"),
        ('```json\n{"cau_hoi": "  tạm dừng   học "}\n```', "tạm dừng học"),
        ('Kết quả: {"cau_hoi": "đăng ký học phần"} xong', "đăng ký học phần"),
    ],
)
def test_parse_rewrite_ok(raw: str, expected: str) -> None:
    assert parse_rewrite(raw, "rớt môn") == expected


@pytest.mark.parametrize(
    "raw",
    [
        "không phải JSON",
        '{"cau_hoi": ""}',
        '{"cau_hoi": 5}',
        '["cau_hoi"]',
        '{"khac": "x"}',
        '{"cau_hoi": "RỚT   môn"}',  # trùng câu gốc -> không cần tìm lần hai
        json.dumps({"cau_hoi": "x" * 301}),
    ],
)
def test_parse_rewrite_rejects(raw: str) -> None:
    assert parse_rewrite(raw, "rớt môn") is None


# --- LiteLlmRewriter (không gọi mạng: thay _call) -------------------------
def test_rewriter_caches_and_pauses_after_error(monkeypatch: pytest.MonkeyPatch) -> None:
    rewriter = LiteLlmRewriter("fake/model", cooldown=60)
    calls: list[str] = []

    def ok(query: str) -> str:
        calls.append(query)
        return '{"cau_hoi": "học phần không đạt"}'

    monkeypatch.setattr(rewriter, "_call", ok)
    assert rewriter.rewrite("rớt môn") == "học phần không đạt"
    assert rewriter.rewrite("  Rớt MÔN ") == "học phần không đạt"  # cache theo dạng chuẩn hóa
    assert calls == ["rớt môn"]

    def boom(query: str) -> str:
        calls.append(query)
        raise TimeoutError("quá hạn")

    monkeypatch.setattr(rewriter, "_call", boom)
    assert rewriter.rewrite("nghỉ học 1 năm") is None  # lỗi -> dùng câu gốc
    assert rewriter.rewrite("đkhp mấy tc") is None  # đang tạm ngắt: không gọi LLM
    assert calls == ["rớt môn", "nghỉ học 1 năm"]
    assert rewriter.rewrite("rớt môn") == "học phần không đạt"  # cache vẫn dùng được


def test_rewriter_file_cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    path = tmp_path / "viet_lai.json"
    first = LiteLlmRewriter("fake/model", cache_path=path)
    monkeypatch.setattr(first, "_call", lambda q: '{"cau_hoi": "tạm dừng học"}')
    assert first.rewrite("nghỉ học 1 năm") == "tạm dừng học"
    assert json.loads(path.read_text(encoding="utf-8")) == {"nghỉ học 1 năm": "tạm dừng học"}

    second = LiteLlmRewriter("fake/model", cache_path=path)

    def never(query: str) -> str:
        raise AssertionError("đã có trong tệp, không được gọi LLM")

    monkeypatch.setattr(second, "_call", never)
    assert second.rewrite("Nghỉ học 1 năm") == "tạm dừng học"


# --- Retriever multi-query ------------------------------------------------
def _retriever(
    session_factory: Callable[[], Session],
    store: VectorStore,
    embedder: HashingEmbedder,
    rewriter: FakeRewriter,
) -> Retriever:
    return Retriever(session_factory, store, embedder, rewriter=rewriter)


REWRITE_ON = SearchOptions(use_query_rewrite=True)


def test_search_uses_rewritten_query(
    two_versions: dict[str, int],
    session_factory: Callable[[], Session],
    store: VectorStore,
    embedder: HashingEmbedder,
) -> None:
    rewriter = FakeRewriter({ORIGINAL: REWRITTEN})
    retriever = _retriever(session_factory, store, embedder, rewriter)
    results, rewritten = retriever.search_with_query(ORIGINAL, "K22", 3, REWRITE_ON)
    assert rewritten == REWRITTEN
    assert rewriter.calls == [ORIGINAL]
    assert results[0].dieu is not None and results[0].dieu.startswith("Điều 6.")
    assert {r.phien_ban for r in results} == {"2023"}  # vẫn lọc đúng phiên bản


def test_search_without_option_does_not_rewrite(
    two_versions: dict[str, int],
    session_factory: Callable[[], Session],
    store: VectorStore,
    embedder: HashingEmbedder,
) -> None:
    rewriter = FakeRewriter({ORIGINAL: REWRITTEN})
    retriever = _retriever(session_factory, store, embedder, rewriter)
    results, rewritten = retriever.search_with_query(ORIGINAL, "K22", 3, SearchOptions())
    assert rewritten is None
    assert rewriter.calls == []
    assert results == retriever.search(ORIGINAL, "K22", 3, SearchOptions())


def test_failed_rewrite_falls_back_to_original(
    two_versions: dict[str, int],
    session_factory: Callable[[], Session],
    store: VectorStore,
    embedder: HashingEmbedder,
) -> None:
    rewriter = FakeRewriter({}, fail=True)
    retriever = _retriever(session_factory, store, embedder, rewriter)
    with_fail, rewritten = retriever.search_with_query(ORIGINAL, "K22", 3, REWRITE_ON)
    plain = retriever.search(ORIGINAL, "K22", 3, SearchOptions())
    assert rewritten is None
    assert [r.doan_id for r in with_fail] == [r.doan_id for r in plain]


def test_rewrite_option_without_rewriter_is_ignored(
    two_versions: dict[str, int], retriever: Retriever
) -> None:
    results, rewritten = retriever.search_with_query(ORIGINAL, "K22", 3, REWRITE_ON)
    assert rewritten is None
    assert results  # vẫn tìm bằng câu gốc


def test_strict_rewriter_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    rewriter = LiteLlmRewriter("fake/model", strict=True)

    def boom(query: str) -> str:
        raise TimeoutError("quá hạn")

    monkeypatch.setattr(rewriter, "_call", boom)
    with pytest.raises(TimeoutError):
        rewriter.rewrite("rớt môn")
    assert not rewriter.is_cached("rớt môn")
    monkeypatch.setattr(rewriter, "_call", lambda q: '{"cau_hoi": "học phần không đạt"}')
    assert rewriter.rewrite("rớt môn") == "học phần không đạt"  # strict: không tạm ngắt
    assert rewriter.is_cached("rớt môn")


def test_daily_quota_pauses_until_retry_time(monkeypatch: pytest.MonkeyPatch) -> None:
    rewriter = LiteLlmRewriter("fake/model", cooldown=60)

    def quota(query: str) -> str:
        raise RuntimeError('429 RESOURCE_EXHAUSTED ... "retryDelay": "9893s"')

    monkeypatch.setattr(rewriter, "_call", quota)
    before = time.monotonic()
    assert rewriter.rewrite("rớt môn") is None
    assert rewriter._paused_until - before >= 9893  # noqa: SLF001 - không tạm ngắt chỉ 60 giây


def test_selective_rewrite_skips_formal_question(
    two_versions: dict[str, int],
    session_factory: Callable[[], Session],
    store: VectorStore,
    embedder: HashingEmbedder,
) -> None:
    formal = "Điều kiện bị buộc thôi học là gì?"
    rewriter = FakeRewriter({formal: "buộc thôi học", ORIGINAL: REWRITTEN})
    retriever = _retriever(session_factory, store, embedder, rewriter)
    selective = SearchOptions(use_query_rewrite=True, rewrite_selective=True)
    _, rewritten = retriever.search_with_query(formal, "K22", 3, selective)
    assert rewritten is None and rewriter.calls == []  # câu chuẩn: không gọi LLM
    _, rewritten = retriever.search_with_query(ORIGINAL, "K22", 3, selective)
    assert rewritten == REWRITTEN and rewriter.calls == [ORIGINAL]
