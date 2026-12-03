"""Gợi ý câu hỏi tiếp theo dưới câu trả lời cuối (bổ sung 03/12/2026).

Chọn THEO QUY TẮC từ các công cụ vừa dùng trong lượt (không gọi thêm LLM -> không tốn hạn mức).
Mỗi gợi ý ghi công cụ mà nó sẽ dẫn tới: công cụ đó đang tắt / server không cung cấp thì không
gợi ý (cùng tinh thần quy tắc 6). Bấm gợi ý chỉ là gửi một câu hỏi thường -> mọi thao tác ghi
vẫn đi qua thẻ xác nhận (quy tắc 2).
"""

from collections.abc import Iterable
from typing import Any

MAX_FOLLOWUPS = 3

# (câu gợi ý, công cụ mà câu đó cần)
Followup = tuple[str, str]

GRADUATION = ("Em còn thiếu bao nhiêu tín chỉ để tốt nghiệp?", "get_graduation_progress")
TRANSCRIPT = ("Cho em xem bảng điểm", "get_transcript")
SCHEDULE = ("Lịch học hiện tại của em thế nào?", "get_current_schedule")
EXAMS = ("Lịch thi sắp tới của em thế nào?", "get_exam_schedule")
TUITION = ("Học phí của em đã đóng đủ chưa?", "get_tuition_status")
PLAN = ("Gợi ý kế hoạch học kỳ tới cho em", "plan_next_semester")
MY_REQUESTS = ("Xem các đơn em đã gửi", "list_my_requests")
CERTIFICATE = ("Xin giấy xác nhận sinh viên giúp em", "request_student_certificate")
ASK_STAFF = ("Gửi câu hỏi này cho cán bộ giúp em", "ask_staff")
BORROWED = ("Sách em đang mượn còn hạn không?", "get_borrowed_books")

RULES: dict[str, list[Followup]] = {
    "search_regulations": [ASK_STAFF, TRANSCRIPT],
    "get_article": [ASK_STAFF],
    "get_student_profile": [TRANSCRIPT, TUITION],
    "get_transcript": [
        GRADUATION,
        ("Điều kiện xét học bổng là gì?", "search_regulations"),
    ],
    "get_graduation_progress": [PLAN, TRANSCRIPT],
    "get_exam_schedule": [SCHEDULE, ("Quy định về hoãn thi thế nào?", "search_regulations")],
    "get_current_schedule": [EXAMS],
    "search_course_sections": [PLAN, SCHEDULE],
    "plan_next_semester": [
        ("Đăng ký cả gói kế hoạch này giúp em", "register_courses_bundle"),
        GRADUATION,
    ],
    "register_course": [SCHEDULE, TUITION],
    "register_courses_bundle": [SCHEDULE, TUITION],
    "cancel_course_registration": [SCHEDULE],
    "confirm_registration_results": [SCHEDULE, EXAMS],
    "get_tuition_status": [
        ("Quy định về miễn giảm học phí thế nào?", "search_regulations"),
        CERTIFICATE,
    ],
    "request_student_certificate": [MY_REQUESTS],
    "submit_deferral_request": [MY_REQUESTS],
    "submit_regrade_request": [MY_REQUESTS],
    "ask_staff": [MY_REQUESTS],
    "list_my_requests": [CERTIFICATE],
    "get_request_status": [MY_REQUESTS],
    "get_borrowed_books": [
        ("Gia hạn sách giúp em", "renew_book"),
        ("Tìm sách về cấu trúc dữ liệu", "search_books"),
    ],
    "search_books": [BORROWED],
    "renew_book": [BORROWED],
}


def tool_names(tool_calls: list[dict[str, Any]] | None) -> list[str]:
    """Tên công cụ trong `tin_nhan.tool_calls` (định dạng OpenAI: {function: {name}})."""
    names = []
    for call in tool_calls or []:
        function = call.get("function") if isinstance(call, dict) else None
        name = function.get("name") if isinstance(function, dict) else None
        if isinstance(name, str):
            names.append(name)
    return names


def followups(used: list[str], available: Iterable[str], limit: int = MAX_FOLLOWUPS) -> list[str]:
    """Gợi ý cho lượt đã dùng `used` (theo thứ tự gọi): công cụ gọi SAU ưu tiên trước; bỏ gợi ý
    dẫn tới công cụ không khả dụng hoặc vừa dùng trong lượt (không gợi ý lại việc vừa làm)."""
    allowed = set(available)
    just_used = set(used)
    picked: list[str] = []
    for name in reversed(used):
        for text, needs in RULES.get(name, []):
            if needs in allowed and needs not in just_used and text not in picked:
                picked.append(text)
            if len(picked) == limit:
                return picked
    return picked
