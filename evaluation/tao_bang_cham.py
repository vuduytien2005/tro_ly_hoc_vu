"""Bảng Excel để chấm tay 30 câu TN2 (docs/09), rồi nhập điểm và đối chiếu với LLM chấm.

    python evaluation\\tao_bang_cham.py <thư mục tn2_tra_loi>            # tạo cham_tay.xlsx
    python evaluation\\tao_bang_cham.py <thư mục tn2_tra_loi> --nhap     # nhập điểm + đối chiếu

- Chọn 30 câu ngẫu nhiên nhưng cố định (hạt giống 2026), chia theo tỉ lệ các nhóm câu hỏi.
- Bảng KHÔNG hiện điểm của LLM giám khảo: người chấm thấy trước thì điểm bị kéo theo.
- Đã có cham_tay.xlsx thì không ghi đè (tránh mất điểm đã chấm); thêm --ghi-de nếu muốn tạo lại.
Cần `openpyxl` (pip install -e ".[dev,eval]").
"""

import argparse
import random
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from evaluation.common import read_csv, write_csv  # noqa: E402
from evaluation.doi_chieu_cham_tay import compare, manual_score, render  # noqa: E402

SEED = 2026
SAMPLE = 30
FILE_NAME = "cham_tay.xlsx"
SHEET = "Chấm điểm"
FIRST_ROW = 4
CELL_LIMIT = 32_000  # Excel cho tối đa 32.767 ký tự một ô
GUIDE = (
    "2 = đúng, đủ, có căn cứ trong đoạn nguồn    |    1 = đúng một phần hoặc thiếu ý    |    "
    "0 = sai, bịa hoặc lạc đề.   Câu ngoài phạm vi: trả lời “không tìm thấy” là đúng (2)."
)
# (tiêu đề, khóa trong chi_tiet.csv, độ rộng cột)
COLUMNS = (
    ("Mã", "id", 7),
    ("Câu hỏi", "cau_hoi", 32),
    ("Đáp án chuẩn", "dap_an_chuan", 42),
    ("Trợ lý trả lời", "tra_loi", 62),
    ("Đoạn nguồn trợ lý đã đọc", "ngu_canh", 70),
    ("Điểm người 1", "cham_tay", 11),
    ("Điểm người 2", "cham_tay_2", 11),
    ("Ghi chú", None, 28),
)
SCORE_KEYS = ("cham_tay", "cham_tay_2")


def pick(rows: list[dict[str, str]], size: int = SAMPLE) -> list[dict[str, str]]:
    """Lấy mẫu phân tầng: số câu mỗi nhóm theo tỉ lệ (phần dư lớn nhất), giữ thứ tự gốc."""
    if len(rows) <= size:
        return list(rows)
    groups: dict[str, list[int]] = defaultdict(list)
    for i, row in enumerate(rows):
        groups[row.get("nhom_cau") or row.get("loai") or ""].append(i)
    exact = {g: len(ids) * size / len(rows) for g, ids in groups.items()}
    quota = {g: int(x) for g, x in exact.items()}
    for g in sorted(exact, key=lambda g: exact[g] - quota[g], reverse=True):
        if sum(quota.values()) == size:
            break
        quota[g] += 1
    rng = random.Random(SEED)
    chosen = sorted(i for g, ids in groups.items() for i in rng.sample(ids, quota[g]))
    return [rows[i] for i in chosen]


def build(rows: list[dict[str, str]], path: Path) -> None:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter
    from openpyxl.worksheet.datavalidation import DataValidation

    book = Workbook()
    sheet = book.active
    sheet.title = SHEET
    last = FIRST_ROW + len(rows) - 1
    sheet["A1"] = "Chấm tay câu trả lời của trợ lý (TN2)"
    sheet["A1"].font = Font(bold=True, size=14, color="0F5132")
    sheet["A2"] = GUIDE
    sheet["E1"] = "Đã chấm:"
    sheet["E1"].alignment = Alignment(horizontal="right")
    thin = Side(style="thin", color="C9D6CE")
    for c, (title, key, width) in enumerate(COLUMNS, start=1):
        letter = get_column_letter(c)
        sheet.column_dimensions[letter].width = width
        head = sheet.cell(FIRST_ROW - 1, c, title)
        head.font = Font(bold=True, color="FFFFFF")
        head.fill = PatternFill("solid", fgColor="0F5132")
        head.alignment = Alignment(wrap_text=True, vertical="center")
        for r, row in enumerate(rows, start=FIRST_ROW):
            value: Any = (row.get(key) or "")[:CELL_LIMIT] if key else ""
            cell = sheet.cell(r, c)
            if key in SCORE_KEYS:
                cell.value = int(value) if value else None
                cell.fill = PatternFill("solid", fgColor="FFF7D6")
                cell.alignment = Alignment(horizontal="center", vertical="top")
                cell.font = Font(bold=True, size=14)
            else:
                cell.value = value or None
                cell.data_type = "s" if value else "n"  # "=..." trong câu trả lời là chữ
                cell.alignment = Alignment(wrap_text=True, vertical="top")
            cell.border = Border(top=thin, bottom=thin, left=thin, right=thin)
        if key in SCORE_KEYS:
            sheet[f"{letter}1"] = f'=COUNT({letter}{FIRST_ROW}:{letter}{last})&"/{len(rows)}"'
            sheet[f"{letter}1"].font = Font(bold=True)
            rule = DataValidation(type="list", formula1='"0,1,2"', allow_blank=True)
            rule.error, rule.errorTitle = "Chỉ nhập 0, 1 hoặc 2.", "Điểm không hợp lệ"
            sheet.add_data_validation(rule)
            rule.add(f"{letter}{FIRST_ROW}:{letter}{last}")
    for r in range(FIRST_ROW, last + 1):
        sheet.row_dimensions[r].height = 260
    sheet.row_dimensions[FIRST_ROW - 1].height = 32
    sheet.freeze_panes = f"C{FIRST_ROW}"
    sheet.page_setup.orientation = "landscape"
    book.save(path)


def read_scores(path: Path) -> dict[str, dict[str, str]]:
    from openpyxl import load_workbook

    sheet = load_workbook(path, data_only=True)[SHEET]
    keys = [key for _, key, _ in COLUMNS]
    scores: dict[str, dict[str, str]] = {}
    for values in sheet.iter_rows(min_row=FIRST_ROW, max_col=len(keys), values_only=True):
        row = dict(zip(keys, values, strict=True))
        if not row["id"]:
            continue
        marks = {}
        for key in SCORE_KEYS:
            raw = row[key]
            text = "" if raw is None else str(raw).strip().removesuffix(".0")
            try:
                manual_score(text)
            except ValueError as exc:
                raise ValueError(f"Câu {row['id']}: {exc}") from exc
            marks[key] = text
        scores[str(row["id"])] = marks
    return scores


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # cửa sổ lệnh Windows mặc định cp1252
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("thu_muc", type=Path)
    parser.add_argument("--nhap", action="store_true", help="nhập điểm từ Excel rồi đối chiếu")
    parser.add_argument("--ghi-de", action="store_true", help="tạo lại dù đã có tệp Excel")
    args = parser.parse_args()
    details, excel = args.thu_muc / "chi_tiet.csv", args.thu_muc / FILE_NAME
    if not details.exists():
        print(f"Không thấy {details} (TN2 phải chạy xong mới chấm được).")
        return 1
    rows = read_csv(details)

    if not args.nhap:
        if excel.exists() and not args.ghi_de:
            print(f"Đã có {excel}, không ghi đè. Muốn tạo lại thì thêm --ghi-de.")
            return 1
        chosen = pick(rows)
        build(chosen, excel)
        print(f"Đã ghi {excel} ({len(chosen)} câu). Chấm xong, lưu lại rồi chạy với --nhap.")
        return 0

    if not excel.exists():
        print(f"Không thấy {excel}. Chạy không có --nhap để tạo.")
        return 1
    try:
        scores = read_scores(excel)
    except ValueError as exc:
        print(exc)
        return 1
    rows = [{**row, **scores.get(row["id"], {})} for row in rows]
    table, between = compare(rows)
    if not table:
        print("Chưa có câu nào được chấm trong tệp Excel.")
        return 1
    write_csv(details, rows)
    text = render(table, between)
    (args.thu_muc / "doi_chieu.md").write_text(text, encoding="utf-8")
    for key, name in (("cham_tay", "Người 1"), ("cham_tay_2", "Người 2")):
        print(f"{name}: đã chấm {sum(bool(s[key]) for s in scores.values())}/{len(scores)} câu")
    print(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
