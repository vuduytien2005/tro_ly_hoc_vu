"""TN1/TN2: tổng hợp kết quả theo nhóm câu hỏi (`nhom`) + tính hợp lệ của tệp khung 120 câu."""

import sys
from collections import Counter
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from evaluation import run_rag_answer, run_rag_retrieval  # noqa: E402
from evaluation.common import read_jsonl  # noqa: E402

CONFIG = {"ma": "R4", "ten": "thử"}
INFO = {"so_doan": 10}


def tn1_row(loai: str, nhom: str, rank: int | None) -> dict[str, Any]:
    return {"loai": loai, "nhom_cau": nhom, "hang_dung": rank, "thoi_gian_ms": 1.0}


def test_tn1_summarize_by_question_group_skips_out_of_scope() -> None:
    rows = [
        tn1_row("chung", "truc_tiep", 1),
        tn1_row("chung", "truc_tiep", None),
        tn1_row("chung", "dien_dat_khac", 2),
        tn1_row("phu_thuoc_khoa", "phu_thuoc_khoa", 1),
        tn1_row("ngoai_pham_vi", "xa_chu_de", None),
        tn1_row("chung", "", 1),  # câu cũ không có `nhom`
    ]
    out = run_rag_retrieval.summarize(CONFIG, rows, INFO, by="nhom_cau")
    table = {r["nhom"]: r for r in out}
    assert list(table) == ["truc_tiep", "dien_dat_khac", "phu_thuoc_khoa"]
    assert table["truc_tiep"]["n"] == 2
    assert table["truc_tiep"]["hit@1"] == 0.5
    assert table["dien_dat_khac"]["hit@1"] == 0.0 and table["dien_dat_khac"]["hit@3"] == 1.0


def test_tn1_summarize_by_loai_unchanged() -> None:
    rows = [tn1_row("chung", "truc_tiep", 1), tn1_row("ngoai_pham_vi", "xa_chu_de", None)]
    names = [r["nhom"] for r in run_rag_retrieval.summarize(CONFIG, rows, INFO)]
    assert names == ["tat_ca", "chung", "phu_thuoc_khoa"]


def test_tn1_no_question_groups_for_old_dataset() -> None:
    rows = [tn1_row("chung", "", 1)]
    assert run_rag_retrieval.summarize(CONFIG, rows, INFO, by="nhom_cau") == []


def tn2_row(loai: str, nhom: str, refused: bool) -> dict[str, Any]:
    out_of_scope = loai == "ngoai_pham_vi"
    return {
        "loai": loai,
        "nhom_cau": nhom,
        "faithfulness": None,
        "relevancy": None,
        "faithfulness_menh_de": None,
        "menh_de_mau_thuan": None,
        "trich_dan_hop_le": None,
        "trich_dung_nguon": None,
        "tu_choi_dung": refused if out_of_scope else None,
        "tu_choi_nham": refused if not out_of_scope else None,
        "bi_hau_kiem_xoa": 0,
        "thoi_gian_s": 1.0,
        "ttft_s": 1.0,
    }


def test_tn2_summarize_by_question_group() -> None:
    rows = [
        tn2_row("ngoai_pham_vi", "gan_chu_de", True),
        tn2_row("ngoai_pham_vi", "gan_chu_de", False),
        tn2_row("ngoai_pham_vi", "xa_chu_de", True),
        tn2_row("chung", "truc_tiep", False),
    ]
    table = {r["nhom"]: r for r in run_rag_answer.summarize(rows, by="nhom_cau")}
    assert list(table) == ["gan_chu_de", "xa_chu_de", "truc_tiep"]
    assert table["gan_chu_de"]["tu_choi_dung"] == 0.5
    assert table["xa_chu_de"]["tu_choi_dung"] == 1.0
    assert [r["nhom"] for r in run_rag_answer.summarize(rows)][0] == "tat_ca"


def test_question_skeleton_is_well_formed() -> None:
    rows = read_jsonl(ROOT / "evaluation" / "datasets" / "rag_questions_khung.jsonl")
    assert len(rows) == 120 and len({r["id"] for r in rows}) == 120
    assert Counter(r["loai"] for r in rows) == {
        "chung": 80,
        "phu_thuoc_khoa": 20,
        "ngoai_pham_vi": 20,
    }
    for r in rows:
        assert r["nhom"]
        assert (r["loai"] == "ngoai_pham_vi") == (r["nguon_dung"] == [])


def test_tn2_student_of_cohort_covers_any_cohort() -> None:
    from evaluation.harness import ma_khoa_of

    assert run_rag_answer.student_of_cohort("K21") == "SV21001"
    assert run_rag_answer.student_of_cohort(None) == "SV22001"
    for khoa in ("K24", "K25", "K30"):
        ma_sv = run_rag_answer.student_of_cohort(khoa)
        assert ma_khoa_of(ma_sv) == khoa  # tài khoản trợ lý tạo ra thuộc đúng khóa


@pytest.mark.parametrize("khoa", ["<KHÓA>", "<KHÓA CŨ>", "K2024", "24", ""])
def test_tn2_student_of_cohort_rejects_unfilled_or_bad_cohort(khoa: str) -> None:
    if khoa == "":
        assert run_rag_answer.student_of_cohort(khoa) == "SV22001"  # rỗng = mặc định như cũ
        return
    with pytest.raises(ValueError):
        run_rag_answer.student_of_cohort(khoa)
