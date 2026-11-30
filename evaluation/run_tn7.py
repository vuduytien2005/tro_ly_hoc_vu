"""TN7 — Đánh giá với người dùng thật: tổng hợp kết quả nhiệm vụ, điểm SUS và mức độ tin tưởng.

    python evaluation\\run_tn7.py --du-lieu evaluation\\tn7\\du_lieu

Đầu vào (CSV UTF-8, định dạng ở evaluation/tn7/huong_dan_tn7.md mục 7):
- ghi_nhiem_vu.csv: ma_nguoi, nhiem_vu, ket_qua, thoi_gian_s, so_tin_nhan, ghi_chu
- phieu_sus.csv:    ma_nguoi, nam_hoc, muc_dung_ai, q1..q10, t1..t4, ghi_chu
Không gọi LLM, không cần CSDL. Dữ liệu sai (mã kết quả lạ, điểm ngoài 1–5...) -> dừng, báo
từng dòng.
"""

import argparse
import math
import statistics
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from evaluation.common import markdown_table, new_run_dir, read_csv, write_csv  # noqa: E402

TASKS = ("N1", "N2", "N3", "N4", "N5")
RESULTS = ("dat", "dat_co_tro_giup", "khong_dat")
AI_USE = ("chua_dung", "thinh_thoang", "thuong_xuyen")
SUS_ITEMS = tuple(f"q{i}" for i in range(1, 11))
TRUST_ITEMS = {
    "t1": "Tin câu trả lời quy chế nhờ trích dẫn",
    "t2": "Thẻ xác nhận giúp yên tâm",
    "t3": "Tiết kiệm thời gian so với cách hiện nay",
    "t4": "Sẽ dùng nếu trường triển khai",
}
SUS_AVERAGE = 68.0  # trung bình của hàng trăm nghiên cứu (Sauro, 2011)
# t tới hạn hai phía 95% theo bậc tự do (df > 30 dùng xấp xỉ chuẩn)
T_CRIT = {
    1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306,
    9: 2.262, 10: 2.228, 11: 2.201, 12: 2.179, 13: 2.160, 14: 2.145, 15: 2.131, 16: 2.120,
    17: 2.110, 18: 2.101, 19: 2.093, 20: 2.086, 21: 2.080, 22: 2.074, 23: 2.069, 24: 2.064,
    25: 2.060, 26: 2.056, 27: 2.052, 28: 2.048, 29: 2.045, 30: 2.042,
}  # fmt: skip


class DataError(ValueError):
    """Dữ liệu nhập tay có lỗi; message liệt kê từng dòng sai."""


# ----- Tính toán (hàm thuần) ---------------------------------------------------------
def sus_score(answers: Sequence[int]) -> float:
    """Điểm SUS 0–100 (Brooke, 1996): câu lẻ (x − 1), câu chẵn (5 − x), tổng × 2,5."""
    if len(answers) != 10 or any(a not in (1, 2, 3, 4, 5) for a in answers):
        raise ValueError("SUS cần đúng 10 câu, mỗi câu 1–5")
    total = sum((a - 1) if i % 2 == 0 else (5 - a) for i, a in enumerate(answers))
    return total * 2.5


def sus_grade(score: float) -> str:
    """Mốc diễn giải theo Sauro & Lewis (2016); 68 = trung bình."""
    if score >= 80.3:
        return "A — tốt (top 10%)"
    if score >= 68:
        return "trên trung bình"
    if score >= 51:
        return "dưới trung bình"
    return "kém"


def mean_ci95(values: Sequence[float]) -> dict[str, float]:
    """Trung bình, độ lệch chuẩn mẫu và khoảng tin cậy 95% (phân phối t)."""
    n = len(values)
    if n == 0:
        return {"n": 0, "tb": math.nan, "dlc": math.nan, "ktc_duoi": math.nan, "ktc_tren": math.nan}
    avg = statistics.fmean(values)
    if n == 1:
        return {"n": 1, "tb": avg, "dlc": math.nan, "ktc_duoi": math.nan, "ktc_tren": math.nan}
    sd = statistics.stdev(values)
    half = T_CRIT.get(n - 1, 1.96) * sd / math.sqrt(n)
    return {"n": n, "tb": avg, "dlc": sd, "ktc_duoi": avg - half, "ktc_tren": avg + half}


def _int(value: str, field: str, where: str, errors: list[str], low: int, high: int) -> int | None:
    try:
        number = int(str(value).strip())
    except ValueError:
        errors.append(f"{where}: {field} = {value!r} không phải số nguyên")
        return None
    if not low <= number <= high:
        errors.append(f"{where}: {field} = {number} ngoài khoảng {low}–{high}")
        return None
    return number


def parse_tasks(rows: list[dict[str, str]]) -> list[dict[str, Any]]:
    errors: list[str] = []
    out: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    for i, row in enumerate(rows, start=2):  # dòng 1 là tiêu đề
        where = f"ghi_nhiem_vu.csv dòng {i}"
        person = (row.get("ma_nguoi") or "").strip()
        task = (row.get("nhiem_vu") or "").strip().upper()
        result = (row.get("ket_qua") or "").strip()
        if not person:
            errors.append(f"{where}: thiếu ma_nguoi")
        if task not in TASKS:
            errors.append(f"{where}: nhiem_vu = {task!r} (cần một trong {', '.join(TASKS)})")
        if result not in RESULTS:
            errors.append(f"{where}: ket_qua = {result!r} (cần một trong {', '.join(RESULTS)})")
        if (person, task) in seen:
            errors.append(f"{where}: trùng {person} {task}")
        seen.add((person, task))
        seconds = _int(row.get("thoi_gian_s", ""), "thoi_gian_s", where, errors, 1, 3600)
        messages = _int(row.get("so_tin_nhan", ""), "so_tin_nhan", where, errors, 0, 100)
        out.append(
            {
                "ma_nguoi": person,
                "nhiem_vu": task,
                "ket_qua": result,
                "thoi_gian_s": seconds,
                "so_tin_nhan": messages,
                "ghi_chu": row.get("ghi_chu", ""),
            }
        )
    if errors:
        raise DataError("\n".join(errors))
    return out


def parse_surveys(rows: list[dict[str, str]]) -> list[dict[str, Any]]:
    errors: list[str] = []
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for i, row in enumerate(rows, start=2):
        where = f"phieu_sus.csv dòng {i}"
        person = (row.get("ma_nguoi") or "").strip()
        if not person:
            errors.append(f"{where}: thiếu ma_nguoi")
        if person in seen:
            errors.append(f"{where}: trùng {person}")
        seen.add(person)
        ai_use = (row.get("muc_dung_ai") or "").strip()
        if ai_use not in AI_USE:
            errors.append(f"{where}: muc_dung_ai = {ai_use!r} (cần một trong {', '.join(AI_USE)})")
        items = {
            k: _int(row.get(k, ""), k, where, errors, 1, 5) for k in (*SUS_ITEMS, *TRUST_ITEMS)
        }
        if any(v is None for v in items.values()):
            continue
        out.append(
            {
                "ma_nguoi": person,
                "nam_hoc": (row.get("nam_hoc") or "").strip(),
                "muc_dung_ai": ai_use,
                **items,
                "sus": sus_score([items[k] for k in SUS_ITEMS]),  # type: ignore[misc]
                "ghi_chu": row.get("ghi_chu", ""),
            }
        )
    if errors:
        raise DataError("\n".join(errors))
    return out


def summarize_tasks(tasks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out = []
    for name in (*TASKS, "tat_ca"):
        items = tasks if name == "tat_ca" else [t for t in tasks if t["nhiem_vu"] == name]
        if not items:
            continue
        n = len(items)
        count = {r: sum(1 for t in items if t["ket_qua"] == r) for r in RESULTS}
        out.append(
            {
                "nhiem_vu": name,
                "n": n,
                "dat": count["dat"] / n,
                "dat_co_tro_giup": count["dat_co_tro_giup"] / n,
                "khong_dat": count["khong_dat"] / n,
                "hoan_thanh": (count["dat"] + count["dat_co_tro_giup"]) / n,
                "thoi_gian_trung_vi_s": statistics.median(t["thoi_gian_s"] for t in items),
                "so_tin_nhan_trung_vi": statistics.median(t["so_tin_nhan"] for t in items),
            }
        )
    return out


def summarize_trust(surveys: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out = []
    for key, label in TRUST_ITEMS.items():
        values = [s[key] for s in surveys]
        if not values:
            continue
        out.append(
            {
                "cau": key.upper(),
                "noi_dung": label,
                "tb": statistics.fmean(values),
                "dong_y": sum(1 for v in values if v >= 4) / len(values),
            }
        )
    return out


def summarize_sus_by(surveys: list[dict[str, Any]], key: str) -> list[dict[str, Any]]:
    groups = dict.fromkeys(s[key] for s in surveys)
    return [{"nhom": g, **mean_ci95([s["sus"] for s in surveys if s[key] == g])} for g in groups]


def warnings_of(tasks: list[dict[str, Any]], surveys: list[dict[str, Any]]) -> list[str]:
    """Thiếu sót không làm sai phép tính nhưng cần biết khi báo cáo."""
    out = []
    people_tasks = dict.fromkeys(t["ma_nguoi"] for t in tasks)
    for person in people_tasks:
        done = {t["nhiem_vu"] for t in tasks if t["ma_nguoi"] == person}
        missing = [n for n in TASKS if n not in done]
        if missing:
            out.append(f"{person} thiếu nhiệm vụ: {', '.join(missing)}")
    people_surveys = {s["ma_nguoi"] for s in surveys}
    if only := sorted(set(people_tasks) - people_surveys):
        out.append(f"Có ghi nhiệm vụ nhưng không có phiếu SUS: {', '.join(only)}")
    if only := sorted(people_surveys - set(people_tasks)):
        out.append(f"Có phiếu SUS nhưng không ghi nhiệm vụ: {', '.join(only)}")
    return out


# ----- Báo cáo -------------------------------------------------------------------------
def report(tasks: list[dict[str, Any]], surveys: list[dict[str, Any]]) -> tuple[str, dict]:
    task_summary = summarize_tasks(tasks)
    sus = mean_ci95([s["sus"] for s in surveys])
    trust = summarize_trust(surveys)
    md = ["# TN7 — Đánh giá với người dùng thật", ""]
    if warns := warnings_of(tasks, surveys):
        md += ["> **Lưu ý dữ liệu:**", *[f"> - {w}" for w in warns], ""]
    md += [
        "## Hoàn thành nhiệm vụ",
        "",
        markdown_table(
            task_summary,
            [
                ("nhiem_vu", "Nhiệm vụ"),
                ("n", "Số người"),
                ("dat", "Đạt"),
                ("dat_co_tro_giup", "Đạt có trợ giúp"),
                ("khong_dat", "Không đạt"),
                ("hoan_thanh", "Hoàn thành"),
                ("thoi_gian_trung_vi_s", "Thời gian TV (s)"),
                ("so_tin_nhan_trung_vi", "Tin nhắn TV"),
            ],
            {"dat", "dat_co_tro_giup", "khong_dat", "hoan_thanh"},
        ),
        "",
        "## Điểm SUS",
        "",
    ]
    if sus["n"]:
        ci = (
            f", KTC 95% [{sus['ktc_duoi']:.1f}; {sus['ktc_tren']:.1f}]"
            if not math.isnan(sus["ktc_duoi"])
            else ""
        )
        sd = f", độ lệch chuẩn {sus['dlc']:.1f}" if not math.isnan(sus["dlc"]) else ""
        md += [
            f"Trung bình **{sus['tb']:.1f}**/100 (n = {sus['n']}{sd}{ci}) — "
            f"{sus_grade(sus['tb'])}; mốc trung bình chung là {SUS_AVERAGE:.0f}.",
            "",
            markdown_table(
                summarize_sus_by(surveys, "muc_dung_ai"),
                [("nhom", "Mức dùng chatbot AI"), ("n", "Số người"), ("tb", "SUS TB")],
            ),
            "",
            "## Mức độ tin tưởng (thang 1–5)",
            "",
            markdown_table(
                trust,
                [
                    ("cau", "Câu"),
                    ("noi_dung", "Nội dung"),
                    ("tb", "TB"),
                    ("dong_y", "Đồng ý (4–5)"),
                ],
                {"dong_y"},
            ),
            "",
        ]
    else:
        md += ["Chưa có phiếu SUS.", ""]
    return "\n".join(md), {"nhiem_vu": task_summary, "sus": sus, "tin_tuong": trust}


def main() -> int:
    parser = argparse.ArgumentParser(description="TN7 — tổng hợp đánh giá người dùng thật")
    parser.add_argument(
        "--du-lieu",
        default="evaluation/tn7/du_lieu",
        help="thư mục chứa ghi_nhiem_vu.csv và phieu_sus.csv",
    )
    args = parser.parse_args()
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    folder = Path(args.du_lieu)
    task_file, sus_file = folder / "ghi_nhiem_vu.csv", folder / "phieu_sus.csv"
    missing = [str(p) for p in (task_file, sus_file) if not p.exists()]
    if missing:
        print("Không tìm thấy: " + ", ".join(missing))
        return 1
    try:
        tasks = parse_tasks(read_csv(task_file))
        surveys = parse_surveys(read_csv(sus_file))
    except DataError as e:
        print(f"Dữ liệu có lỗi, chưa tính:\n{e}")
        return 1
    md, summary = report(tasks, surveys)
    run_dir = new_run_dir("tn7_nguoi_dung")
    write_csv(run_dir / "tong_hop_nhiem_vu.csv", summary["nhiem_vu"])
    write_csv(
        run_dir / "diem_sus.csv",
        [{k: s[k] for k in ("ma_nguoi", "nam_hoc", "muc_dung_ai", "sus")} for s in surveys],
    )
    (run_dir / "bang.md").write_text(md, encoding="utf-8")
    print(md)
    print(f"\nKết quả: {run_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
