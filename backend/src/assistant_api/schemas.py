"""Schema vào/ra của assistant_api (Pydantic v2). Thời gian trả về ISO 8601, múi giờ +07:00."""

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from src.shared.time import from_db

NonEmpty = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


def _aware(value: datetime | None) -> datetime | None:
    return from_db(value)


class LoginIn(BaseModel):
    email: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=255)]
    mat_khau: Annotated[str, StringConstraints(min_length=1, max_length=200)]


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    ho_ten: str
    vai_tro: str
    ma_sv: str | None
    ma_khoa: str | None


class ChangePasswordIn(BaseModel):
    mat_khau_cu: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    # Độ mạnh kiểm tra ở router (cùng quy tắc với quản trị viên đặt mật khẩu, lỗi MAT_KHAU_YEU)
    mat_khau_moi: Annotated[str, StringConstraints(max_length=200)]


class LoginOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    het_han_luc: datetime
    nguoi_dung: UserOut


class ConversationIn(BaseModel):
    tieu_de: Annotated[str, StringConstraints(strip_whitespace=True, max_length=255)] | None = None


class ConversationPatch(BaseModel):
    tieu_de: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tieu_de: str
    kenh: str
    created_at: datetime
    updated_at: datetime

    _tz = field_validator("created_at", "updated_at", mode="after")(_aware)


class SearchHitOut(BaseModel):
    """Một cuộc trò chuyện có tin nhắn khớp câu tìm; đoạn trích = truoc + khop + sau."""

    hoi_thoai_id: int
    tieu_de: str
    tin_nhan_id: int
    vai_tro: Literal["user", "assistant"]
    truoc: str
    khop: str
    sau: str
    created_at: datetime

    _tz = field_validator("created_at", mode="after")(_aware)


class MessageIn(BaseModel):
    noi_dung: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
    ]
    # Sửa câu hỏi vừa gửi: id tin nhắn user CUỐI CÙNG; lượt đó (câu hỏi + trả lời) bị thay bằng
    # `noi_dung`. Nhật ký gọi công cụ của lượt cũ GIỮ NGUYÊN (quy tắc 3).
    sua_tu: int | None = None


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    vai_tro: Literal["user", "assistant"]
    noi_dung: str
    trich_dan: list[dict[str, Any]] | None = None
    # Kết quả LLM giám khảo kiểm chứng (agent/verifier.Verification); None = không kiểm chứng
    kiem_chung: dict[str, Any] | None = None
    danh_gia: int | None = None  # điểm người dùng đã đánh giá tin này (1 / -1)
    created_at: datetime

    _tz = field_validator("created_at", mode="after")(_aware)


class PendingActionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    ma: str
    ten_cong_cu: str
    mo_ta: str
    het_han_luc: datetime
    # MCP elicitation: biểu mẫu server cần sinh viên điền {thong_diep, schema}; None = thẻ thường
    bo_sung: dict[str, Any] | None = None
    # Cảnh báo "trợ lý tự đề xuất, em chưa yêu cầu" {ma, thong_diep} (agent/intent.py)
    canh_bao: dict[str, Any] | None = None

    _tz = field_validator("het_han_luc", mode="after")(_aware)


class ActionInputIn(BaseModel):
    """Dữ liệu sinh viên điền vào biểu mẫu bổ sung (khóa = tên trường trong schema của server)."""

    du_lieu: dict[str, str | int | float | bool | None]


class MessagesOut(BaseModel):
    tin_nhan: list[MessageOut]
    hanh_dong_cho_xac_nhan: list[PendingActionOut] = Field(default_factory=list)
    # Gợi ý câu hỏi tiếp theo cho câu trả lời CUỐI (agent/followups.py); rỗng = không gợi ý
    goi_y: list[str] = Field(default_factory=list)


class TraceStepOut(BaseModel):
    """Một lượt gọi công cụ cho bảng "Bên trong Agent" (KHÔNG có kết quả công cụ)."""

    id: int
    thoi_diem: datetime
    ten_cong_cu: str
    nhan: str
    mcp_server: str
    tham_so_llm: dict[str, Any] | None  # None = hệ thống tự gọi
    tham_so_he_thong_dien: dict[str, Any]
    trang_thai: str
    ly_do: str | None
    thoi_gian_ms: int | None
    # search_regulations: câu hệ thống đã viết lại để tra cứu (rag/rewriter.py); None = tìm bằng câu
    # LLM gửi. Chỉ lấy đúng trường này từ kết quả, không lộ nội dung đoạn văn bản.
    cau_hoi_tra_cuu: str | None = None
    # Claim token OAuth assistant_api cấp cho lượt này (dựng lại theo src/shared/oauth.py, KHÔNG
    # có chuỗi token); None = server không được gọi (bị từ chối / chờ xác nhận / đã hủy)
    token: "TraceTokenOut | None" = None
    # search_regulations: tóm tắt các đoạn tìm được (không có nội dung); None = không phải tra cứu
    doan: "list[TracePassageOut] | None" = None
    # Công cụ cần xác nhận: trạng thái thẻ + tin "Xác nhận:"/"Hủy:" của sinh viên (tin_nhan_id
    # None = chưa bấm). Lượt này hiện ở CẢ câu gốc (chờ xác nhận) và câu đó (thực thi / hủy).
    # None = công cụ không cần xác nhận
    xac_nhan: "TraceConfirmOut | None" = None

    _tz = field_validator("thoi_diem", mode="after")(_aware)


class TraceConfirmOut(BaseModel):
    trang_thai: str  # cho | cho_bo_sung | da_xac_nhan | da_huy | het_han
    tin_nhan_id: int | None


class TraceTokenOut(BaseModel):
    che_do: Literal["oauth", "token"]  # token = Bearer INTERNAL_API_TOKEN (MCP_AUTH_MODE=token)
    aud: str | None = None
    scope: str | None = None
    sub: str | None = None
    song_giay: int | None = None


class TracePassageOut(BaseModel):
    so: int | None = None
    van_ban: str | None = None
    phien_ban: str | None = None
    loai: str | None = None  # hoi_dap = kho hỏi đáp cán bộ
    dieu: str | None = None
    khoan: str | None = None
    trang: int | None = None
    boc_tai_lieu: bool  # nội dung gửi LLM được bọc <tai_lieu> (chống prompt injection)


class TraceAnswerOut(BaseModel):
    tin_nhan_id: int
    thoi_gian_ms: int | None
    so_token_vao: int | None
    so_token_ra: int | None
    mo_hinh: str | None
    kiem_chung: dict[str, Any] | None


class TraceQuestionOut(BaseModel):
    """Một câu hỏi của sinh viên + các lượt gọi công cụ khi trả lời câu đó."""

    tin_nhan_id: int
    noi_dung: str  # cắt 200 ký tự
    thoi_diem: datetime
    cong_cu_dua_llm: dict[str, Any] | None  # None = tin cũ (trước nâng cấp 17)
    luot_goi_ids: list[int]
    tra_loi: TraceAnswerOut | None  # None = chưa có câu trả lời cuối (đang chạy / chờ xác nhận)

    _tz = field_validator("thoi_diem", mode="after")(_aware)


class TraceOut(BaseModel):
    luot_goi: list[TraceStepOut]
    cau_hoi: list[TraceQuestionOut] = []


TraceStepOut.model_rebuild()  # token/doan tham chiếu lớp khai báo sau


class FeedbackIn(BaseModel):
    diem: Literal[1, -1]
    gop_y: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] | None = None


class FeedbackOut(BaseModel):
    tin_nhan_id: int
    diem: int
    gop_y: str | None


class ActionCancelOut(BaseModel):
    ma: str
    trang_thai: str
    tin_nhan: MessageOut
