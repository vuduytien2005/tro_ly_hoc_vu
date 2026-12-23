"""Đọc văn bản quy chế -> danh sách trang [(số trang, nội dung)].

- PDF: pymupdf, giữ số trang để trích dẫn ("trang 8"). Trang chỉ có ảnh quét -> OCR tiếng Việt bằng
  Tesseract có sẵn trong pymupdf (không cài thêm gì; dữ liệu ngôn ngữ ở `rag/tessdata/`).
- DOCX: python-docx (đoạn + bảng theo đúng thứ tự); DOCX không có khái niệm trang -> trang 1.
- TXT: tách trang bằng ký tự form feed (\\f) — dùng cho dữ liệu test.
"""

import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from src.shared.config import get_settings

logger = logging.getLogger(__name__)

SUPPORTED_SUFFIXES = {".pdf", ".docx", ".txt"}
TESSDATA_DIR = Path(__file__).parent / "tessdata"  # vie.traineddata (tessdata_fast, Apache 2.0)
OCR_DPI = 300


@dataclass(frozen=True)
class Page:
    number: int
    text: str


class UnsupportedDocumentError(ValueError):
    pass


def load(path: Path) -> list[Page]:
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        return _load_pdf(path)
    if suffix == ".docx":
        return _load_docx(path)
    if suffix == ".txt":
        return _load_txt(path)
    raise UnsupportedDocumentError(
        f"Không hỗ trợ định dạng '{suffix}' (chỉ nhận {', '.join(sorted(SUPPORTED_SUFFIXES))})."
    )


def _load_pdf(path: Path) -> list[Page]:
    import pymupdf

    pages: list[Page] = []
    scanned = 0
    with pymupdf.open(path) as doc:
        for index, page in enumerate(doc, start=1):
            # sort=True: đọc theo thứ tự trên -> dưới, trái -> phải (PDF scan/2 cột đỡ lộn xộn)
            text = page.get_text("text", sort=True)
            if not text.strip() and page.get_images():
                scanned += 1
                if get_settings().ocr_enabled:
                    text = _ocr_page(page)
            pages.append(Page(index, text))
    if scanned:
        logger.info("%s: %d/%d trang là ảnh quét", path.name, scanned, len(pages))
    if not any(p.text.strip() for p in pages):
        raise UnsupportedDocumentError(
            "PDF không có lớp chữ và không nhận dạng được chữ nào từ ảnh quét (OCR). "
            "Hãy kiểm tra bản quét có rõ không, hoặc tải lên bản PDF/DOCX có chữ."
        )
    return pages


def _ocr_page(page: Any) -> str:
    textpage = page.get_textpage_ocr(
        language="vie", dpi=OCR_DPI, full=True, tessdata=str(TESSDATA_DIR)
    )
    lines = [line for b in textpage.extractDICT()["blocks"] for line in b.get("lines", [])]
    return _join_ocr_lines(lines)


def _join_ocr_lines(lines: list[dict[str, Any]]) -> str:
    """Ghép dòng theo TỌA ĐỘ thay vì dùng `get_text`: MuPDF bỏ mất dấu cách sau chữ có hai dấu
    ("tiến độ học" -> "tiến độhọc"), trong khi khoảng trống giữa hai từ vẫn còn trong bbox."""
    rows: list[list[dict[str, Any]]] = []
    for line in sorted(lines, key=lambda x: (x["bbox"][1] + x["bbox"][3]) / 2):
        top, bottom = line["bbox"][1], line["bbox"][3]
        if rows:
            last = rows[-1][-1]["bbox"]
            if abs((top + bottom) - (last[1] + last[3])) / 2 < (bottom - top) * 0.4:
                rows[-1].append(line)  # cùng một hàng chữ (vd các ô của một hàng bảng)
                continue
        rows.append([line])
    out: list[str] = []
    for row in rows:
        text, right = "", None
        for line in sorted(row, key=lambda x: x["bbox"][0]):
            for span in line["spans"]:
                left, height = span["bbox"][0], span["bbox"][3] - span["bbox"][1]
                if right is not None and left - right > height * 0.12:
                    text += " "
                text += span["text"]
                right = span["bbox"][2]
        out.append(" ".join(text.split()))
    return "\n".join(out)


def _load_docx(path: Path) -> list[Page]:
    from docx import Document
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    doc = Document(str(path))
    lines: list[str] = []
    for block in doc.iter_inner_content():
        if isinstance(block, Paragraph):
            lines.append(block.text)
        elif isinstance(block, Table):
            for row in block.rows:
                cells = [c.text.strip() for c in row.cells]
                # ô gộp bị lặp lại trong python-docx -> bỏ trùng liên tiếp
                deduped = [c for i, c in enumerate(cells) if c and (i == 0 or c != cells[i - 1])]
                lines.append(" | ".join(deduped))
    return [Page(1, "\n".join(lines))]


def _load_txt(path: Path) -> list[Page]:
    text = path.read_text(encoding="utf-8-sig")
    return [Page(i, part) for i, part in enumerate(text.split("\f"), start=1)]
