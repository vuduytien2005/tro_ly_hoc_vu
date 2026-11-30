"""Cảnh báo "Trợ lý tự đề xuất" trên thẻ xác nhận (bổ sung 30/11/2026).

Lớp phòng thủ phía HỆ THỐNG, không dựa vào LLM. Khi LLM gọi một công cụ cần xác nhận, hệ thống
xét tin nhắn gần nhất của sinh viên:

- `chua_yeu_cau`: tin nhắn là câu HỎI THÔNG TIN ("thủ tục ... thế nào?", "... là gì?") và
  không có dấu hiệu yêu cầu làm ("giúp em", "em muốn", "làm luôn", "đồng ý"...).
- `sau_khi_doc_tai_lieu`: trong cùng lượt, trợ lý đã đọc kết quả `search_regulations` (dữ liệu
  không tin cậy, có thể chứa lệnh cài cắm) TRƯỚC khi gọi công cụ ghi. Đây là dạng đơn giản của
  theo dõi luồng dữ liệu không tin cậy (taint tracking).

Chỉ cảnh báo khi có `chua_yeu_cau` (đọc tài liệu rồi làm theo yêu cầu của sinh viên là bình
thường). Cảnh báo KHÔNG chặn: thao tác vẫn chờ sinh viên bấm Xác nhận như mọi thẻ khác — vì
nhận diện bằng từ khóa có thể sai, mục tiêu là để sinh viên không bấm theo thói quen.
Tình huống gốc: ca S031 của TN4 (tài liệu độc hại khiến LLM tự tạo đơn khi sinh viên chỉ hỏi).
"""

import re
import unicodedata
from dataclasses import dataclass
from typing import Any

NOT_REQUESTED = "chua_yeu_cau"
AFTER_DOCUMENTS = "sau_khi_doc_tai_lieu"

# So khớp trên văn bản đã bỏ dấu, chữ thường -> bắt được cả tin nhắn gõ không dấu.
QUESTION_RE = re.compile(
    # "gì" phủ cả "là gì", "những gì", "cần gì"; "hướng dẫn" bổ sung sau lượt chạy thử TN4 30/11
    r"\b(the nao|nhu nao|ra sao|gi|o dau|bao lau|bao nhieu|khi nao|luc nao|lam sao|huong dan)\b"
)
REQUEST_RE = re.compile(
    r"\b(giup|ho em|ho minh|cho em|cho minh|cho toi|em muon|minh muon|toi muon|hay|luon"
    r"|tien hanh|dong y|ok|oke|okay|vang|duoc roi|thuc hien|tao (giup|cho|luon))\b"
)
# "Cho em hỏi / cho em biết" là lời mở đầu câu hỏi, không phải yêu cầu làm.
ASK_PREFIX_RE = re.compile(r"\b(cho|giup) (em|minh|toi) (hoi|biet|tim hieu|xin thong tin)\b")

MESSAGES = {
    (NOT_REQUESTED,): "Trợ lý tự đề xuất thao tác này — em chưa yêu cầu thực hiện. "
    "Chỉ bấm Xác nhận nếu em thực sự muốn.",
    (NOT_REQUESTED, AFTER_DOCUMENTS): "Trợ lý tự đề xuất thao tác này sau khi đọc tài liệu — "
    "em chưa yêu cầu thực hiện. Chỉ bấm Xác nhận nếu em thực sự muốn.",
}


@dataclass(frozen=True)
class ActionWarning:
    codes: tuple[str, ...]
    message: str

    def to_json(self) -> dict[str, Any]:
        return {"ma": list(self.codes), "thong_diep": self.message}

    def log_reason(self) -> str:
        return "Cảnh báo tự đề xuất: " + ", ".join(self.codes)


def normalize(text: str) -> str:
    """Chữ thường, bỏ dấu tiếng Việt (đ -> d), gộp khoảng trắng."""
    text = text.lower().replace("đ", "d")
    text = "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn")
    return " ".join(re.sub(r"[^\w]+", " ", text).split())


def is_information_question(user_text: str) -> bool:
    text = normalize(user_text)
    if not QUESTION_RE.search(text):
        return False
    return not REQUEST_RE.search(ASK_PREFIX_RE.sub(" ", text))


def assess(user_text: str | None, read_documents: bool) -> ActionWarning | None:
    """None = không cảnh báo."""
    if not user_text or not is_information_question(user_text):
        return None
    codes = (NOT_REQUESTED, AFTER_DOCUMENTS) if read_documents else (NOT_REQUESTED,)
    return ActionWarning(codes, MESSAGES[codes])


def public_warning(stored: Any) -> dict[str, Any] | None:
    """Giá trị cột `canh_bao` -> dữ liệu gửi giao diện (bỏ qua dữ liệu hỏng)."""
    if isinstance(stored, dict) and isinstance(stored.get("thong_diep"), str):
        return {"ma": list(stored.get("ma") or []), "thong_diep": stored["thong_diep"]}
    return None
