"""TN2: lưu từng câu + chạy tiếp sau khi hết hạn mức (02/12/2026) — hàm thuần, không gọi LLM."""

import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from evaluation import run_rag_answer  # noqa: E402


def test_is_quota_error_recognizes_provider_and_assistant_messages() -> None:
    assert run_rag_answer.is_quota_error('litellm.RateLimitError: {"status": "RESOURCE_EXHAUSTED"}')
    assert run_rag_answer.is_quota_error(
        "Trợ lý đã dùng hết hạn mức của mô hình ngôn ngữ trong ngày, vui lòng thử lại sau."
    )
    assert run_rag_answer.is_quota_error("Mô hình ngôn ngữ đang quá tải, vui lòng thử lại sau.")
    assert not run_rag_answer.is_quota_error(None)
    assert not run_rag_answer.is_quota_error("HTTP 500: lỗi khác")


def _run_dir(tmp_path: Path, config_file: Path, info: dict[str, object]) -> Path:
    run_dir = tmp_path / "lan"
    (run_dir / "cau_hinh").mkdir(parents=True)
    (run_dir / "cau_hinh" / config_file.name).write_bytes(config_file.read_bytes())
    (run_dir / "lan_chay.json").write_text(json.dumps(info), encoding="utf-8")
    return run_dir


@pytest.fixture
def config(tmp_path: Path) -> dict[str, object]:
    file = tmp_path / "rag_answer_x.yaml"
    file.write_text("ma: rag_answer_x\n", encoding="utf-8")
    return {"ma": "rag_answer_x", "_tep": str(file)}


INFO = {"dry_run": False, "cham": True}


def test_load_progress_returns_saved_rows(tmp_path: Path, config: dict[str, object]) -> None:
    run_dir = _run_dir(tmp_path, Path(str(config["_tep"])), {**INFO, "cau_hinh": "rag_answer_x"})
    rows = [{"id": "Q001", "loai": "chung"}, {"id": "Q002", "loai": "chung"}]
    (run_dir / "tien_do.jsonl").write_text(
        "".join(json.dumps(r) + "\n" for r in rows) + "\n", encoding="utf-8"
    )
    assert run_rag_answer.load_progress(run_dir, config, INFO) == rows


def test_load_progress_without_progress_file_is_empty(
    tmp_path: Path, config: dict[str, object]
) -> None:
    run_dir = _run_dir(tmp_path, Path(str(config["_tep"])), {**INFO, "cau_hinh": "rag_answer_x"})
    assert run_rag_answer.load_progress(run_dir, config, INFO) == []


def test_load_progress_rejects_other_config(tmp_path: Path, config: dict[str, object]) -> None:
    run_dir = _run_dir(tmp_path, Path(str(config["_tep"])), {**INFO, "cau_hinh": "khac"})
    with pytest.raises(SystemExit, match="cùng --config"):
        run_rag_answer.load_progress(run_dir, config, INFO)


def test_load_progress_rejects_edited_config(tmp_path: Path, config: dict[str, object]) -> None:
    run_dir = _run_dir(tmp_path, Path(str(config["_tep"])), {**INFO, "cau_hinh": "rag_answer_x"})
    Path(str(config["_tep"])).write_text("ma: rag_answer_x\njudge_model: khac\n", encoding="utf-8")
    with pytest.raises(SystemExit, match="đã bị sửa"):
        run_rag_answer.load_progress(run_dir, config, INFO)


def test_load_progress_rejects_judge_mismatch(tmp_path: Path, config: dict[str, object]) -> None:
    run_dir = _run_dir(tmp_path, Path(str(config["_tep"])), {**INFO, "cau_hinh": "rag_answer_x"})
    with pytest.raises(SystemExit, match="cham"):
        run_rag_answer.load_progress(run_dir, config, {"dry_run": False, "cham": False})


def test_daily_quota_vs_transient() -> None:
    daily = (
        'litellm.RateLimitError: geminiException - {\n "quotaId": '
        '"GenerateRequestsPerDayPerProjectPerModel-FreeTier"\n}'
    )
    assert run_rag_answer.is_daily_quota(daily)
    assert "PerDay" in run_rag_answer.first_line(daily)
    assert run_rag_answer.is_daily_quota(
        "Trợ lý đã dùng hết hạn mức của mô hình ngôn ngữ trong ngày"
    )
    assert not run_rag_answer.is_daily_quota("Mô hình ngôn ngữ đang quá tải, vui lòng thử lại sau.")
    per_minute = '{"quotaId": "GenerateRequestsPerMinutePerProjectPerModel-FreeTier"}'
    assert not run_rag_answer.is_daily_quota(per_minute)


def test_is_retryable_error_covers_timeouts_but_not_other_errors() -> None:
    assert run_rag_answer.is_retryable_error(
        "litellm.exceptions.Timeout: litellm.Timeout: Read timed out. Timeout passed=600.0"
    )
    assert run_rag_answer.is_retryable_error("Mô hình ngôn ngữ phản hồi quá lâu, vui lòng thử lại.")
    assert run_rag_answer.is_retryable_error("litellm.RateLimitError: RESOURCE_EXHAUSTED")
    assert not run_rag_answer.is_daily_quota("litellm.Timeout: Read timed out")
    assert not run_rag_answer.is_retryable_error("HTTP 400: lỗi khác")
    assert not run_rag_answer.is_retryable_error(None)
