"""Tách từ BM25: bỏ dấu để câu hỏi gõ không dấu vẫn khớp văn bản có dấu (30/11/2026)."""

from src.rag.keyword import KeywordIndex, fold, tokenize


def test_fold_removes_vietnamese_marks() -> None:
    assert fold("Điều kiện tốt nghiệp") == "Dieu kien tot nghiep"
    assert fold("đăng ký học phần") == "dang ky hoc phan"


def test_tokenize_adds_folded_forms_once() -> None:
    tokens = tokenize("Học lại GPA")
    assert {"học", "lại", "học_lại", "hoc", "lai", "hoc_lai", "gpa", "lại_gpa", "lai_gpa"} <= set(
        tokens
    )
    # Âm tiết vốn không dấu không bị nhân đôi.
    assert tokens.count("gpa") == 1


def test_unaccented_query_matches_accented_document() -> None:
    index = KeywordIndex(
        [
            (1, "Điều 30. Điều kiện xét và công nhận tốt nghiệp"),
            (2, "Điều 12. Đăng ký khối lượng học tập mỗi học kỳ"),
            (3, "Điều 15. Cảnh báo kết quả học tập và buộc thôi học"),
        ]
    )
    assert index.search("dieu kien tot nghiep", top_n=1)[0][0] == 1
    assert index.search("canh bao hoc tap", top_n=1)[0][0] == 3
    # Câu có dấu vẫn tìm như cũ.
    assert index.search("đăng ký học kỳ", top_n=1)[0][0] == 2
