"""PDF ảnh quét -> OCR tiếng Việt (Tesseract trong pymupdf, không cần CSDL / mạng)."""

from pathlib import Path

import pymupdf
import pytest

from src.rag import cleaner, loader
from src.rag.loader import UnsupportedDocumentError
from src.shared.config import get_settings

TEXT = (
    "Điều 4. Học lại và học cải thiện điểm",
    "Sinh viên được đánh giá đạt tiến độ học tập bình thường sẽ được học tiếp.",
    "Kế hoạch học tập do nhà trường quy định.",
)


def add_page(doc: pymupdf.Document, *, scanned: bool, lines: tuple[str, ...] = TEXT) -> None:
    source = doc if not scanned else pymupdf.open()
    page = source.new_page()
    html = "".join(f"<p style='font-size:14px'>{line}</p>" for line in lines)
    page.insert_htmlbox(pymupdf.Rect(60, 60, 540, 400), html)
    if scanned:
        image = page.get_pixmap(dpi=200, colorspace=pymupdf.csGRAY)
        target = doc.new_page()
        target.insert_image(target.rect, pixmap=image)


def save(doc: pymupdf.Document, path: Path) -> Path:
    doc.save(path)
    return path


def test_scanned_pdf_is_read_with_word_spaces(tmp_path: Path) -> None:
    doc = pymupdf.open()
    add_page(doc, scanned=True)
    [page] = cleaner.clean_pages(loader.load(save(doc, tmp_path / "quet.pdf")))
    assert page.text.startswith("Điều 4. Học lại")  # nhận ra được Điều -> chia đoạn theo Điều
    # MuPDF bỏ dấu cách sau chữ hai dấu ("độhọc", "sẽđược", "Kếhoạch") -> phải được khôi phục
    for phrase in ("tiến độ học tập", "sẽ được học", "Kế hoạch"):
        assert phrase in page.text


def test_only_scanned_pages_use_ocr(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[int] = []
    monkeypatch.setattr(loader, "_ocr_page", lambda p: seen.append(p.number) or "Chữ từ ảnh")
    doc = pymupdf.open()
    add_page(doc, scanned=False)
    add_page(doc, scanned=True)
    doc.new_page()  # trang trắng thật: không có ảnh -> không OCR
    pages = loader.load(save(doc, tmp_path / "lan.pdf"))
    assert seen == [1]
    assert "tiến độ" in pages[0].text and pages[1].text == "Chữ từ ảnh" and pages[2].text == ""


def test_scan_rejected_when_ocr_off_or_unreadable(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    blank = pymupdf.open()
    add_page(blank, scanned=True, lines=())
    with pytest.raises(UnsupportedDocumentError, match="OCR"):
        loader.load(save(blank, tmp_path / "trang.pdf"))

    monkeypatch.setattr(get_settings(), "ocr_enabled", False)
    doc = pymupdf.open()
    add_page(doc, scanned=True)
    with pytest.raises(UnsupportedDocumentError):
        loader.load(save(doc, tmp_path / "quet.pdf"))
