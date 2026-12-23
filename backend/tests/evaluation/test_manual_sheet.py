"""Bảng chấm tay TN2 (evaluation/tao_bang_cham.py) — không cần CSDL / mạng."""

import sys
from collections import Counter
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
openpyxl = pytest.importorskip("openpyxl")

from evaluation import tao_bang_cham as sheet_tool  # noqa: E402
from evaluation.common import read_csv, write_csv  # noqa: E402


def rows(n: int = 120) -> list[dict[str, str]]:
    kinds = ["truc_tiep"] * 6 + ["dien_dat_khac"] * 3 + ["ngoai_pham_vi"]
    return [
        {
            "id": f"Q{i:03d}",
            "nhom_cau": kinds[i % 10],
            "cau_hoi": f"Câu {i}",
            "dap_an_chuan": "Đáp án",
            "tra_loi": "=1+1 trả lời [1]",
            "ngu_canh": "[1] đoạn " + "x" * 40_000,
            "relevancy": "1.0",
            "faithfulness": "1.0",
            "faithfulness_menh_de": "1.0",
            "cham_tay": "",
            "cham_tay_2": "",
        }
        for i in range(n)
    ]


def run(monkeypatch: pytest.MonkeyPatch, *args: str) -> int:
    monkeypatch.setattr(sys, "argv", ["tao_bang_cham.py", *args])
    return sheet_tool.main()


def test_pick_is_stratified_and_stable() -> None:
    chosen = sheet_tool.pick(rows())
    assert Counter(r["nhom_cau"] for r in chosen) == {
        "truc_tiep": 18,
        "dien_dat_khac": 9,
        "ngoai_pham_vi": 3,
    }
    assert [r["id"] for r in chosen] == [r["id"] for r in sheet_tool.pick(rows())]
    assert len(sheet_tool.pick(rows(7))) == 7


def test_scores_go_back_to_csv(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    write_csv(tmp_path / "chi_tiet.csv", rows())
    assert run(monkeypatch, str(tmp_path)) == 0
    path = tmp_path / sheet_tool.FILE_NAME
    book = openpyxl.load_workbook(path)
    sheet = book[sheet_tool.SHEET]
    titles = [c.value for c in sheet[sheet_tool.FIRST_ROW - 1]]
    assert not any("LLM" in t or "Relevancy" in t for t in titles)  # không lộ điểm giám khảo
    assert sheet.cell(sheet_tool.FIRST_ROW, 4).data_type == "s"  # "=1+1" là chữ, không là công thức
    first_id = sheet.cell(sheet_tool.FIRST_ROW, 1).value
    assert run(monkeypatch, str(tmp_path)) == 1  # không ghi đè tệp đang chấm
    assert run(monkeypatch, str(tmp_path), "--nhap") == 1  # chưa chấm câu nào

    sheet.cell(sheet_tool.FIRST_ROW, 6).value = 2
    sheet.cell(sheet_tool.FIRST_ROW + 1, 6).value = 0
    book.save(path)
    assert run(monkeypatch, str(tmp_path), "--nhap") == 0
    saved = {r["id"]: r["cham_tay"] for r in read_csv(tmp_path / "chi_tiet.csv")}
    assert saved[first_id] == "2" and sorted(saved.values())[-2:] == ["0", "2"]
    assert "Người chấm 1" in (tmp_path / "doi_chieu.md").read_text(encoding="utf-8")


def test_bad_score_is_rejected(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    write_csv(tmp_path / "chi_tiet.csv", rows())
    run(monkeypatch, str(tmp_path))
    path = tmp_path / sheet_tool.FILE_NAME
    book = openpyxl.load_workbook(path)
    book[sheet_tool.SHEET].cell(sheet_tool.FIRST_ROW, 6).value = 5
    book.save(path)
    assert run(monkeypatch, str(tmp_path), "--nhap") == 1
    assert not any(r["cham_tay"] for r in read_csv(tmp_path / "chi_tiet.csv"))
