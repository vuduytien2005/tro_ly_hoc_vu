"""TN7: tính điểm SUS, kiểm tra dữ liệu nhập tay, tổng hợp nhiệm vụ — hàm thuần."""

import math
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from evaluation import run_tn7  # noqa: E402

GOOD = [4, 2, 4, 1, 4, 2, 5, 2, 4, 2]  # ví dụ trong huong_dan_tn7.md -> 80


def survey_row(person: str, answers: list[int], trust: list[int], ai: str = "thinh_thoang") -> dict:
    row = {"ma_nguoi": person, "nam_hoc": "3", "muc_dung_ai": ai, "ghi_chu": ""}
    row |= {f"q{i}": str(a) for i, a in enumerate(answers, start=1)}
    row |= {f"t{i}": str(a) for i, a in enumerate(trust, start=1)}
    return row


def task_row(person: str, task: str, result: str, seconds: int = 60, msgs: int = 2) -> dict:
    return {
        "ma_nguoi": person,
        "nhiem_vu": task,
        "ket_qua": result,
        "thoi_gian_s": str(seconds),
        "so_tin_nhan": str(msgs),
        "ghi_chu": "",
    }


def test_sus_score_reference_points() -> None:
    assert run_tn7.sus_score([3] * 10) == 50
    assert run_tn7.sus_score([5, 1] * 5) == 100
    assert run_tn7.sus_score([1, 5] * 5) == 0
    assert run_tn7.sus_score(GOOD) == 80
    with pytest.raises(ValueError):
        run_tn7.sus_score([3] * 9)
    with pytest.raises(ValueError):
        run_tn7.sus_score([0] + [3] * 9)


def test_sus_grade_thresholds() -> None:
    assert run_tn7.sus_grade(80.3).startswith("A")
    assert run_tn7.sus_grade(68) == "trên trung bình"
    assert run_tn7.sus_grade(67.9) == "dưới trung bình"
    assert run_tn7.sus_grade(50) == "kém"


def test_mean_ci95_uses_t_distribution() -> None:
    out = run_tn7.mean_ci95([70.0, 80.0, 90.0])
    assert out["tb"] == 80 and out["dlc"] == 10
    half = 4.303 * 10 / math.sqrt(3)  # t(df=2)
    assert out["ktc_duoi"] == pytest.approx(80 - half)
    single = run_tn7.mean_ci95([75.0])
    assert single["tb"] == 75 and math.isnan(single["ktc_duoi"])
    assert run_tn7.mean_ci95([])["n"] == 0


def test_parse_tasks_reports_every_bad_line() -> None:
    rows = [
        task_row("P01", "N1", "dat"),
        task_row("P01", "N9", "xong"),
        task_row("P01", "N1", "dat"),
        task_row("P02", "n2", "khong_dat", seconds=0),
    ]
    with pytest.raises(run_tn7.DataError) as e:
        run_tn7.parse_tasks(rows)
    msg = str(e.value)
    assert "dòng 3: nhiem_vu = 'N9'" in msg and "ket_qua = 'xong'" in msg
    assert "dòng 4: trùng P01 N1" in msg
    assert "dòng 5: thoi_gian_s = 0 ngoài khoảng" in msg
    # chữ thường n2 được chấp nhận (viết hoa khi đọc)
    assert "nhiem_vu = 'N2'" not in msg


def test_parse_surveys_validates_scale_and_scores() -> None:
    ok = run_tn7.parse_surveys([survey_row("P01", GOOD, [5, 5, 4, 3])])
    assert ok[0]["sus"] == 80 and ok[0]["t4"] == 3
    with pytest.raises(run_tn7.DataError) as e:
        run_tn7.parse_surveys([survey_row("P02", [6] + GOOD[1:], [5, 5, 4, 4], ai="hay_dung")])
    assert "q1 = 6 ngoài khoảng 1–5" in str(e.value)
    assert "muc_dung_ai = 'hay_dung'" in str(e.value)


def test_summarize_tasks_and_trust() -> None:
    tasks = run_tn7.parse_tasks(
        [
            task_row("P01", "N1", "dat", 60, 2),
            task_row("P02", "N1", "dat_co_tro_giup", 120, 4),
            task_row("P03", "N1", "khong_dat", 300, 6),
            task_row("P01", "N3", "dat", 90, 3),
        ]
    )
    table = {r["nhiem_vu"]: r for r in run_tn7.summarize_tasks(tasks)}
    assert table["N1"]["hoan_thanh"] == pytest.approx(2 / 3)
    assert table["N1"]["thoi_gian_trung_vi_s"] == 120
    assert "N2" not in table and table["tat_ca"]["n"] == 4

    surveys = run_tn7.parse_surveys(
        [survey_row("P01", GOOD, [5, 4, 3, 2]), survey_row("P02", GOOD, [4, 4, 2, 2])]
    )
    trust = {r["cau"]: r for r in run_tn7.summarize_trust(surveys)}
    assert trust["T1"]["dong_y"] == 1.0 and trust["T3"]["dong_y"] == 0.0
    assert trust["T2"]["tb"] == 4


def test_report_warns_about_missing_data() -> None:
    tasks = run_tn7.parse_tasks([task_row("P01", "N1", "dat"), task_row("P02", "N1", "dat")])
    surveys = run_tn7.parse_surveys([survey_row("P01", GOOD, [5, 5, 5, 5])])
    md, summary = run_tn7.report(tasks, surveys)
    assert "P01 thiếu nhiệm vụ: N2, N3, N4, N5" in md
    assert "không có phiếu SUS: P02" in md
    assert "Trung bình **80.0**/100 (n = 1)" in md
    assert summary["sus"]["n"] == 1
