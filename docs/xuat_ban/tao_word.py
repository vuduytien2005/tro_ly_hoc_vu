"""Ghép các chương trong docs/*.md thành một file Word khóa luận (và phiếu TN7 để in).

    cd backend
    .venv\\Scripts\\python.exe ..\\docs\\xuat_ban\\tao_word.py            # docs/xuat_ban/khoa_luan.docx
    .venv\\Scripts\\python.exe ..\\docs\\xuat_ban\\tao_word.py --phieu     # evaluation/tn7/phieu_nguoi_tham_gia.docx
    .venv\\Scripts\\python.exe ..\\docs\\xuat_ban\\tao_word.py --so-tay    # docs/xuat_ban/so_tay.docx

Nội dung sửa ở docs/*.md rồi chạy lại — KHÔNG sửa nội dung trong file Word trước khi các chương đã
chốt, vì chạy lại sẽ ghi đè. Mở bằng Word: Ctrl+A, F9 để cập nhật mục lục (hoặc chạy
cap_nhat_muc_luc.ps1). Chỗ còn thiếu ([Chờ chấm tay], […]) được tô vàng.
Sơ đồ và công thức lấy từ hinh/ (dựng bằng dung_hinh.mjs).
"""

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

import pymupdf
from docx import Document
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX, WD_LINE_SPACING
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

HERE = Path(__file__).resolve().parent
DOCS = HERE.parent
ROOT = DOCS.parent
FIGURES = HERE / "hinh"
FONT = "Times New Roman"
CODE_FONT = "Consolas"
TEXT_W, TEXT_H = 15.5, 24.7  # cm, trừ lề (trái 3,5; phải 2; trên/dưới 2,5)
FONT_SIZE = 13
CHAPTERS = [
    "chuong-1-tong-quan",
    "chuong-2-co-so-ly-thuyet",
    "chuong-3-phan-tich-thiet-ke",
    "chuong-4-thuc-nghiem",
    "ket-luan",
    "tai-lieu-tham-khao",
    "phu-luc",
]
TITLE = (
    "NGHIÊN CỨU GIAO THỨC MCP VÀ KỸ THUẬT RAG, ỨNG DỤNG XÂY DỰNG TRỢ LÝ ẢO AI AGENT "
    "HỖ TRỢ SINH VIÊN TRA CỨU QUY CHẾ VÀ THỰC HIỆN THỦ TỤC HỌC VỤ"
)
# Chỗ còn phải điền: tô vàng để không bỏ sót khi nộp
TODO = r"\[(?:Chờ|…|Bảng hoàn thành|Họ|TN\d pending|8\])[^\]]*\]?|…(?=[,;.:]?\s*(?:$|tỉ lệ|điểm|mức|\())"
INLINE = re.compile(
    r"(?P<code>`[^`]+`)|(?P<math>\$[^$\n]+\$)|(?P<bi>\*\*\*.+?\*\*\*)|(?P<b>\*\*.+?\*\*(?!\*))"
    r"|(?P<i>(?<![\w*])\*[^*\s](?:[^*]*[^*\s])?\*(?!\*))|(?P<link>\[[^\]]+\]\([^)]+\))"
    rf"|(?P<todo>{TODO})"
)


def digest(text: str) -> str:
    return hashlib.sha1(text.strip().encode()).hexdigest()[:12]


def field(paragraph: Any, code: str, placeholder: str = "") -> None:
    for kind, text in (("begin", ""), ("", code), ("separate", ""), ("text", placeholder), ("end", "")):
        run = paragraph.add_run()
        if kind == "text":
            run.text = text
        elif kind:
            el = OxmlElement("w:fldChar")
            el.set(qn("w:fldCharType"), kind)
            run._r.append(el)
        else:
            el = OxmlElement("w:instrText")
            el.set(qn("xml:space"), "preserve")
            el.text = text
            run._r.append(el)


class Builder:
    def __init__(self, size: int = FONT_SIZE, line: float = 1.5) -> None:
        self.doc = Document()
        self.size = size
        self.line = line
        self.text_w: float = TEXT_W
        self.cell_size: float | None = None  # None = theo số cột
        self.math: dict[str, str] = json.loads((FIGURES / "cong_thuc.json").read_text("utf-8"))
        self.missing: list[str] = []
        self.list_ids = 0
        self._page(self.doc.sections[0])
        self._styles()

    # ----- khung -----------------------------------------------------------------
    @staticmethod
    def _page(section: Any, landscape: bool = False) -> None:
        section.orientation = WD_ORIENT.LANDSCAPE if landscape else WD_ORIENT.PORTRAIT
        w, h = (29.7, 21.0) if landscape else (21.0, 29.7)
        section.page_width, section.page_height = Cm(w), Cm(h)
        section.left_margin, section.right_margin = Cm(3.5), Cm(2)
        section.top_margin = section.bottom_margin = Cm(2.5)

    def _style(self, name: str, base: str | None = "Normal", **kw: Any) -> Any:
        styles = self.doc.styles
        st = styles[name] if name in [s.name for s in styles] else styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        if base and name != "Normal":
            st.base_style = styles[base]
        font = kw.get("font", FONT)
        st.font.name = font
        rpr = st.element.get_or_add_rPr()
        fonts = rpr.find(qn("w:rFonts"))
        for a in ("ascii", "hAnsi", "eastAsia", "cs"):
            fonts.set(qn(f"w:{a}"), font)
        for a in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
            fonts.attrib.pop(qn(f"w:{a}"), None)
        st.font.size = Pt(kw.get("size", self.size))
        st.font.bold = kw.get("bold", False)
        st.font.italic = kw.get("italic", False)
        st.font.color.rgb = RGBColor(0, 0, 0)
        f = st.paragraph_format
        f.space_before, f.space_after = Pt(kw.get("before", 0)), Pt(kw.get("after", 6))
        f.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
        f.line_spacing = kw.get("line", self.line)
        f.alignment = kw.get("align", WD_ALIGN_PARAGRAPH.JUSTIFY)
        f.keep_with_next = kw.get("keep", False)
        return st

    def _styles(self) -> None:
        left, center = WD_ALIGN_PARAGRAPH.LEFT, WD_ALIGN_PARAGRAPH.CENTER
        self._style("Normal")
        self._style("Heading 1", size=self.size + 2, bold=True, align=center, after=18, keep=True)
        self._style("Heading 2", size=self.size + 1, bold=True, align=left, before=12, keep=True)
        self._style("Heading 3", bold=True, align=left, before=8, keep=True)
        self._style("Heading 4", bold=True, italic=True, align=left, before=6, keep=True)
        self._style("Tiêu đề phần đầu", size=self.size + 2, bold=True, align=center, after=18, keep=True)
        self._style("Chú thích bảng", size=self.size - 1, bold=False, align=center, before=8, after=4, line=1.15, keep=True)
        self._style("Chú thích hình", size=self.size - 1, italic=True, align=center, before=4, after=12, line=1.15)
        self._style("Ô bảng", size=11, align=left, after=0, line=1.1)
        self._style("Khối mã", font=CODE_FONT, size=9, align=left, after=0, line=1.05)
        self._style("Ghi chú", size=self.size - 1, italic=True, line=1.3)
        for i, indent in ((1, 0), (2, 0.6), (3, 1.2)):
            st = self._style(f"TOC {i}", align=left, after=2, line=1.2, bold=i == 1)
            st.paragraph_format.left_indent = Cm(indent)
            st.paragraph_format.tab_stops.add_tab_stop(Cm(TEXT_W), 2, 1)  # phải, dấu chấm
        for st in ("Heading 1", "Heading 2", "Heading 3", "Heading 4"):
            self.doc.styles[st].paragraph_format.first_line_indent = Cm(0)

    def footer(self, section: Any, fmt: str | None, start: int | None) -> None:
        section.footer.is_linked_to_previous = False
        p = section.footer.paragraphs[0]
        for r in list(p.runs):
            r._r.getparent().remove(r._r)
        if fmt:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            field(p, "PAGE", "1")
        num = OxmlElement("w:pgNumType")
        if fmt:
            num.set(qn("w:fmt"), fmt)
        if start is not None:
            num.set(qn("w:start"), str(start))
        old = section._sectPr.find(qn("w:pgNumType"))
        if old is not None:
            section._sectPr.remove(old)
        cols = section._sectPr.find(qn("w:cols"))
        cols.addprevious(num) if cols is not None else section._sectPr.append(num)

    # ----- chữ trong dòng ----------------------------------------------------------
    def inline(self, p: Any, text: str, bold: bool = False, italic: bool = False, size: float | None = None) -> None:
        def add(t: str, **kw: Any) -> None:
            if not t:
                return
            r = p.add_run(t)
            r.bold, r.italic = kw.get("bold", bold) or None, kw.get("italic", italic) or None
            if size:
                r.font.size = Pt(size)
            if kw.get("code"):
                r.font.name = CODE_FONT
                r._r.get_or_add_rPr().find(qn("w:rFonts")).set(qn("w:cs"), CODE_FONT)
                r.font.size = Pt((size or p.style.font.size.pt) - 2)
            if kw.get("mark"):
                r.font.highlight_color = WD_COLOR_INDEX.YELLOW

        text = text.replace("<br/>", " ").replace("<br>", " ").replace("\\|", "|")
        pos = 0
        for m in INLINE.finditer(text):
            add(text[pos : m.start()])
            s, kind = m.group(0), m.lastgroup
            if kind == "code":
                add(s[1:-1], code=True)
            elif kind == "math":
                self._math(p, s[1:-1])
            elif kind == "bi":
                self.inline(p, s[3:-3], True, True, size)
            elif kind == "b":
                self.inline(p, s[2:-2], True, italic, size)
            elif kind == "i":
                self.inline(p, s[1:-1], bold, True, size)
            elif kind == "link":
                add(s[1 : s.index("](")])
            else:
                add(s, mark=True)
            pos = m.end()
        add(text[pos:])

    def _math(self, p: Any, tex: str) -> None:
        xml = self.math.get(digest(tex))
        if xml is None:
            self.missing.append(f"công thức {tex[:50]}")
            p.add_run(tex)
            return
        el = parse_xml(xml)
        for run in el.iter(qn("m:r")):  # đúng thứ tự lược đồ: m:rPr trước w:rPr; nor và sty loại trừ nhau
            mpr, wpr = run.find(qn("m:rPr")), run.find(qn("w:rPr"))
            if mpr is not None:
                nor, sty = mpr.find(qn("m:nor")), mpr.find(qn("m:sty"))
                if nor is not None and sty is not None:
                    mpr.remove(nor)
                run.remove(mpr)
                run.insert(0, mpr)
            if wpr is not None:
                run.remove(wpr)
                run.insert(1 if mpr is not None else 0, wpr)
        p._p.append(el)

    # ----- khối --------------------------------------------------------------------
    def para(self, text: str, style: str = "Normal") -> Any:
        p = self.doc.add_paragraph(style=style)
        self.inline(p, text)
        return p

    def picture(self, path: Path) -> None:
        pix = pymupdf.Pixmap(str(path))
        ratio = pix.height / pix.width
        natural = pix.width / 2.5 / 96 * 2.54 if path.name.startswith("mermaid") else TEXT_W
        landscape = natural > 28 and ratio < 0.5  # rộng và dẹt: đặt trên trang ngang cho đọc được chữ
        if landscape:
            self._page(self.doc.add_section(WD_SECTION.NEW_PAGE), True)
        max_w, max_h = (24.2, 13.8) if landscape else (TEXT_W, 21.0)
        width = min(max_w, natural * 0.9, max_h / ratio)
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.keep_with_next = True
        p.paragraph_format.line_spacing = 1.0
        p.add_run().add_picture(str(path), width=Cm(width))
        self.after_caption = landscape

    def table(self, rows: list[list[str]], aligns: list[str]) -> None:
        n = len(rows[0])
        rows = [(r + [""] * n)[:n] for r in rows]
        size = self.cell_size or (11 if n <= 5 else 10 if n <= 7 else 8.5)
        plain = [[re.sub(r"[*`$]", "", c) for c in r] for r in rows]
        need = [max(max((len(w) for w in r[i].split()), default=1) for r in plain) for i in range(n)]
        weight = [
            max(need[i] * 1.15, min(38, sum(len(r[i]) for r in plain) / len(plain) * 0.8 + 3), 4) for i in range(n)
        ]
        # Bề rộng tối thiểu để không ngắt giữa chữ: mọi chữ ở tiêu đề, và chữ tới 14 ký tự trong thân bảng
        char = 0.0195 * size
        least = [
            max(max(len(w) * (1.12 if k == 0 else 1.0) for w in r[i].split() if k == 0 or len(w) <= 14) * char
                if any(k == 0 or len(w) <= 14 for w in r[i].split()) else 0
                for k, r in enumerate(plain)) + 0.45
            for i in range(n)
        ]
        spare = self.text_w - sum(least)
        if spare > 0:
            extra = [max(self.text_w * w / sum(weight) - m, 0) for w, m in zip(weight, least, strict=True)]
            widths = [m + spare * e / (sum(extra) or 1) for m, e in zip(least, extra, strict=True)]
        else:
            widths = [self.text_w * m / sum(least) for m in least]
        t = self.doc.add_table(rows=len(rows), cols=n, style="Table Grid")
        t.alignment, t.autofit = WD_TABLE_ALIGNMENT.CENTER, False
        for i, row in enumerate(rows):
            tr = t.rows[i]
            pr = tr._tr.get_or_add_trPr()
            pr.append(OxmlElement("w:cantSplit"))
            if i == 0:
                pr.append(OxmlElement("w:tblHeader"))
            for j, value in enumerate(row):
                cell = tr.cells[j]
                cell.width = Cm(widths[j])
                p = cell.paragraphs[0]
                p.style = self.doc.styles["Ô bảng"]
                self.inline(p, value.strip(), bold=i == 0, size=size)
                if i == 0 or aligns[j] == "c":
                    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                if i < min(2, len(rows) - 1) or len(rows) <= 8 and i < len(rows) - 1:
                    p.paragraph_format.keep_with_next = True
                if i == 0:
                    shade = OxmlElement("w:shd")
                    for a, v in (("val", "clear"), ("color", "auto"), ("fill", "E7EFE9")):
                        shade.set(qn(f"w:{a}"), v)
                    cell._tc.get_or_add_tcPr().append(shade)
        for j, w in enumerate(widths):
            t.columns[j].width = Cm(w)
        gap = self.doc.add_paragraph()
        gap.paragraph_format.space_after = Pt(4)
        gap.paragraph_format.line_spacing = 0.6

    def _numbering(self, ordered: bool, start: int = 1) -> int:
        """Một danh sách mới (đánh số từ `start`) với 3 cấp."""
        root = self.doc.part.numbering_part.element
        self.list_ids += 1
        aid = 900 + self.list_ids
        levels = ""
        for lv in range(3):
            fmt, txt = ("decimal", f"%{lv + 1}.") if ordered and lv == 0 else ("bullet", "–" if lv == 0 else "+")
            levels += (
                f'<w:lvl w:ilvl="{lv}"><w:start w:val="{start if lv == 0 else 1}"/><w:numFmt w:val="{fmt}"/><w:lvlText w:val="{txt}"/>'
                f'<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="{425 * (lv + 1)}" w:hanging="425"/></w:pPr>'
                f'<w:rPr><w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}" w:cs="{FONT}"/></w:rPr></w:lvl>'
            )
        ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
        abstract = parse_xml(
            f'<w:abstractNum {ns} w:abstractNumId="{aid}"><w:multiLevelType w:val="multilevel"/>{levels}</w:abstractNum>'
        )
        first = root.find(qn("w:num"))
        first.addprevious(abstract) if first is not None else root.append(abstract)
        root.append(parse_xml(f'<w:num {ns} w:numId="{aid}"><w:abstractNumId w:val="{aid}"/></w:num>'))
        return aid

    def item(self, text: str, num: int, level: int) -> None:
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(3)
        ppr = p._p.get_or_add_pPr()
        ppr.append(
            parse_xml(
                '<w:numPr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                f'<w:ilvl w:val="{level}"/><w:numId w:val="{num}"/></w:numPr>'
            )
        )
        # đúng thứ tự lược đồ: numPr đứng trước spacing
        ppr.insert(1, ppr[-1])
        self.inline(p, text)

    # ----- markdown ----------------------------------------------------------------
    def markdown(self, text: str, front: bool = False) -> None:
        lines = text.replace("\r\n", "\n").split("\n")
        i = 0
        lists: dict[int, tuple[int, bool]] = {}
        self.after_caption = False
        while i < len(lines):
            line = lines[i]
            s = line.strip()
            if not s:
                i += 1
                continue
            m = re.match(r"^(\s*)([-*]|\d+\.)\s+(.*)$", line)
            if not m and not line.startswith("  "):
                lists = {}
            if s.startswith("```"):
                lang, block = s[3:].strip(), []
                i += 1
                while not lines[i].strip().startswith("```"):
                    block.append(lines[i])
                    i += 1
                i += 1
                if lang == "mermaid":
                    path = FIGURES / f"mermaid-{digest(chr(10).join(block))}.png"
                    if path.is_file():
                        self.picture(path)
                    else:
                        self.missing.append(f"sơ đồ {block[0][:40]}…")
                else:
                    for row in block:
                        p = self.doc.add_paragraph(style="Khối mã")
                        p.add_run(row)
                        p.paragraph_format.keep_with_next = True
                continue
            if h := re.match(r"^(#{1,5})\s+(.*)$", s):
                level, title = len(h[1]), h[2]
                if front:
                    self.doc.add_page_break()
                    self.para(title, "Tiêu đề phần đầu")
                else:
                    if level == 1:
                        self.doc.add_page_break() if self.started else None
                        self.started = True
                    self.para(title, f"Heading {min(level, 4)}")
                i += 1
                continue
            if re.fullmatch(r"-{3,}", s):
                i += 1
                continue
            if s.startswith(">"):
                block = []
                while i < len(lines) and lines[i].strip().startswith(">"):
                    block.append(lines[i].strip()[1:].strip())
                    i += 1
                joined = " ".join(block)
                if not re.search(r"Bản nháp|Danh mục chung", joined):
                    self.para(joined, "Ghi chú")
                continue
            if s.startswith("|"):
                rows = []
                while i < len(lines) and lines[i].strip().startswith("|"):
                    raw = lines[i].strip().strip("|")
                    rows.append([c.strip() for c in re.split(r"(?<!\\)\|", raw)])
                    i += 1
                aligns = ["c" if c.startswith(":") and c.endswith(":") else "l" for c in rows[1]]
                self.table([rows[0], *rows[2:]], aligns)
                continue
            if img := re.fullmatch(r"!\[([^\]]+)\]\(([^)]+)\)", s):
                path = DOCS / img[2]
                if path.is_file():
                    self.picture(path)
                    self.para(img[1], "Chú thích hình")
                else:
                    self.missing.append(img[2])
                i += 1
                continue
            if s.startswith("$$"):
                p = self.doc.add_paragraph()
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                self._math(p, s.strip("$"))
                i += 1
                continue
            if m:
                level, ordered = min(len(m[1]) // 2, 2), m[2][0].isdigit()
                body = m[3]
                i += 1
                while i < len(lines) and re.match(r"^\s{2,}\S", lines[i]) and not re.match(r"^\s*([-*]|\d+\.)\s", lines[i]):
                    if lines[i].strip().startswith(("```", "|")):
                        break
                    body += " " + lines[i].strip()
                    i += 1
                if level == 0 and (0 not in lists or lists[0][1] != ordered):
                    lists[0] = (self._numbering(ordered, int(m[2][:-1]) if ordered else 1), ordered)
                if 0 not in lists:
                    lists[0] = (self._numbering(False), False)
                self.item(body, lists[0][0], level)
                continue
            block = [s]
            i += 1
            while i < len(lines) and lines[i].strip() and not re.match(r"^\s*([-*]\s|\d+\.\s|#|>|\||```|\$\$)", lines[i]):
                block.append(lines[i].strip())
                i += 1
            if len(block) > 1 and all(re.fullmatch(r"\*[^*]+\*", x) for x in block):  # khối ký tên
                for x in block:
                    self.para(x).alignment = WD_ALIGN_PARAGRAPH.RIGHT
                continue
            joined = " ".join(block)
            if re.match(r"^\*\*Bảng [A-C\d]", joined):
                self.para(joined, "Chú thích bảng")
            elif c := re.match(r"^\*(Hình (\d+)\.(\d+)\..*)\*$", joined):
                extra = FIGURES / f"hinh-{c[2]}-{c[3]}.png"
                if extra.is_file():
                    self.picture(extra)
                self.para(re.sub(r"\s*Nguồn: `[^`]+`\.?", "", c[1]), "Chú thích hình")
                if self.after_caption:
                    self._page(self.doc.add_section(WD_SECTION.NEW_PAGE))
                    self.after_caption = False
            else:
                self.para(joined)

    started = False

    def cover(self) -> None:
        def line(text: str, size: int = 14, bold: bool = False, before: int = 0, mark: bool = False) -> None:
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = Pt(before)
            r = p.add_run(text)
            r.font.size, r.bold = Pt(size), bold
            if mark:
                r.font.highlight_color = WD_COLOR_INDEX.YELLOW

        line("BỘ NÔNG NGHIỆP VÀ MÔI TRƯỜNG", 13, mark=True)
        line("TRƯỜNG ĐẠI HỌC TÀI NGUYÊN VÀ MÔI TRƯỜNG HÀ NỘI", 14, True)
        line("KHOA CÔNG NGHỆ THÔNG TIN", 14, True, mark=True)
        line("[Họ và tên sinh viên]", 14, True, 90, True)
        line("KHÓA LUẬN TỐT NGHIỆP", 18, True, 50)
        line(TITLE, 15, True, 24)
        line("Ngành: Công nghệ phần mềm", 14, before=40)
        line("Mã sinh viên: [Họ tên, mã, lớp — tự điền]", 14, mark=True)
        line("Giảng viên hướng dẫn: [học hàm, học vị, họ tên]", 14, mark=True)
        line("Hà Nội – 2026", 14, True, 90)


def sections_of(text: str) -> dict[str, str]:
    parts = re.split(r"(?m)^## ", text.replace("\r\n", "\n"))
    return {p.split("\n", 1)[0].strip(): "## " + p for p in parts[1:]}


def thesis(out: Path) -> list[str]:
    b = Builder()
    b.cover()
    b.footer(b.doc.sections[0], None, None)
    front = b.doc.add_section(WD_SECTION.CONTINUOUS)
    b.footer(front, "lowerRoman", 1)
    parts = sections_of((DOCS / "phan-dau-khoa-luan.md").read_text("utf-8"))
    b.markdown("## LỜI CẢM ƠN\n\n[… phần cá nhân, người viết tự viết …]", front=True)
    for name in ("LỜI CAM ĐOAN", "TÓM TẮT", "ABSTRACT"):
        b.markdown(parts[name], front=True)
    for title, code in (
        ("MỤC LỤC", 'TOC \\o "1-3" \\h \\z \\u'),
        ("DANH MỤC HÌNH", 'TOC \\h \\z \\t "Chú thích hình,1"'),
        ("DANH MỤC BẢNG", 'TOC \\h \\z \\t "Chú thích bảng,1"'),
    ):
        b.markdown(f"## {title}", front=True)
        p = b.doc.add_paragraph()
        p.paragraph_format.space_after, p.paragraph_format.line_spacing = Pt(0), Pt(1)  # đoạn cuối mục lục, tránh trang trắng
        field(p, code, "Nhấn Ctrl+A rồi F9 để cập nhật.")
    b.markdown(parts["DANH MỤC TỪ VIẾT TẮT"], front=True)
    b.footer(b.doc.add_section(WD_SECTION.NEW_PAGE), "decimal", 1)
    for name in CHAPTERS:
        text = (DOCS / f"{name}.md").read_text("utf-8")
        b.markdown(re.split(r"(?m)^## Tài liệu tham khảo Chương", text)[0])
    # Các mục sau trang ngang nối tiếp số trang
    for s in b.doc.sections[3:]:
        num = s._sectPr.find(qn("w:pgNumType"))
        if num is not None:
            num.attrib.pop(qn("w:start"), None)
    b.doc.core_properties.title = TITLE
    b.doc.core_properties.author = ""
    b.doc.save(str(out))
    return b.missing


def form(out: Path) -> list[str]:
    b = Builder(size=12, line=1.15)
    b.markdown((ROOT / "evaluation" / "tn7" / "phieu_nguoi_tham_gia.md").read_text("utf-8"))
    b.doc.save(str(out))
    return b.missing


def manual(out: Path) -> list[str]:
    b = Builder(size=12, line=1.2)
    b.footer(b.doc.sections[0], "decimal", 1)
    b.markdown((DOCS / "so-tay.md").read_text("utf-8"))
    b.doc.core_properties.title = "Sổ tay cài đặt và sử dụng trợ lý học vụ"
    b.doc.core_properties.author = ""
    b.doc.save(str(out))
    return b.missing


def cue_card(out: Path) -> list[str]:
    """Tờ cầm tay khi demo: một trang A4 ngang, lề hẹp."""
    b = Builder(size=12, line=1.0)
    s = b.doc.sections[0]
    b._page(s, landscape=True)
    s.left_margin = s.right_margin = Cm(1.2)
    s.top_margin = s.bottom_margin = Cm(0.9)
    b.text_w, b.cell_size = 27.3, 12
    b.doc.styles["Normal"].paragraph_format.space_after = Pt(3)
    b.markdown((DOCS / "the-cam-tay-demo.md").read_text("utf-8"))
    b.doc.core_properties.title = "Tờ cầm tay khi demo"
    b.doc.core_properties.author = ""
    b.doc.save(str(out))
    return b.missing


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--phieu", action="store_true", help="xuất phiếu người tham gia TN7")
    parser.add_argument("--so-tay", action="store_true", help="xuất sổ tay cài đặt và sử dụng")
    parser.add_argument("--the-demo", action="store_true", help="xuất tờ cầm tay khi demo")
    parser.add_argument("--ra", type=Path, help="đường dẫn file .docx")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    if args.phieu:
        out = args.ra or ROOT / "evaluation" / "tn7" / "phieu_nguoi_tham_gia.docx"
        missing = form(out)
    elif args.so_tay:
        out = args.ra or HERE / "so_tay.docx"
        missing = manual(out)
    elif args.the_demo:
        out = args.ra or HERE / "the_cam_tay_demo.docx"
        missing = cue_card(out)
    else:
        out = args.ra or HERE / "khoa_luan.docx"
        missing = thesis(out)
    print("Đã ghi", out)
    for m in missing:
        print("  THIẾU (chạy dung_hinh.mjs):", m)
    return 1 if missing else 0


if __name__ == "__main__":
    raise SystemExit(main())
