"""Cấu hình toàn hệ thống, đọc DUY NHẤT từ file .env ở thư mục gốc dự án.

Mọi service import `get_settings()` thay vì đọc os.environ trực tiếp, nhờ vậy
không có mật khẩu/khoá/URL nào bị hard-code trong code.
"""

from datetime import datetime
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, ValidationInfo, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL

# backend/src/shared/config.py -> parents[3] = thư mục gốc dự án (tro-ly-hoc-vu/)
PROJECT_ROOT: Path = Path(__file__).resolve().parents[3]
MIN_SECRET_LENGTH = 32  # JWT_SECRET, INTERNAL_API_TOKEN
ENV_FILE: Path = PROJECT_ROOT / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ---------- SQL Server ----------
    db_server: str = r"localhost\SQLEXPRESS01"  # "<máy>\<instance>" hoặc "<máy>,<cổng>"
    db_driver: str = "ODBC Driver 18 for SQL Server"
    # Bỏ trống DB_USER -> Windows Authentication (Trusted_Connection)
    db_user: str = ""
    db_password: str = ""
    # Driver 18 bật mã hóa mặc định; SQL Server cục bộ dùng chứng chỉ tự ký
    db_trust_server_certificate: bool = True
    db_qlsv: str = "tlhv_qlsv"
    db_assistant: str = "tlhv_assistant"

    # ---------- Bảo mật ----------
    jwt_secret: str
    jwt_expire_minutes: int = 480
    # Cookie phiên đăng nhập của web (HttpOnly). True khi chạy HTTPS (cookie chỉ gửi qua HTTPS);
    # máy dev dùng http://localhost nên để False.
    auth_cookie_secure: bool = False
    # Giới hạn tần suất (assistant_api/rate_limit.py); 0 = tắt.
    # Đăng nhập sai LOGIN_MAX_FAILURES lần trong LOGIN_LOCK_MINUTES phút -> tạm khóa theo email
    login_max_failures: int = 5
    login_lock_minutes: int = 15
    # Mỗi sinh viên gửi tối đa CHAT_MAX_PER_MINUTE tin nhắn mỗi phút (bảo vệ hạn mức LLM)
    chat_max_per_minute: int = 10
    internal_api_token: str

    # ---------- Dịch vụ ----------
    qlsv_api_url: str = "http://127.0.0.1:8001"
    qlsv_api_port: int = 8001
    assistant_api_port: int = 8000
    mcp_dao_tao_port: int = 9101
    mcp_ctsv_port: int = 9102
    mcp_tai_chinh_port: int = 9103
    mcp_quy_che_port: int = 9104
    mcp_thu_vien_port: int = 9105  # server bổ sung: quản trị viên thêm trên giao diện

    # ---------- OAuth cho MCP (23/11/2026, docs/superpowers/specs/2026-11-23-oauth-mcp-design.md)
    # oauth = token JWT ngắn hạn gắn server/công cụ/sinh viên
    # token = Bearer INTERNAL_API_TOKEN dùng chung (cách cũ)
    mcp_auth_mode: Literal["oauth", "token"] = "oauth"
    # Khóa ký Ed25519 của assistant_api (tự sinh lần đầu, KHÔNG commit). MCP server chỉ cần JWKS.
    oauth_key_path: Path = Path("./data/keys/mcp_oauth_ed25519.pem")
    # Định danh authorization server (`iss`); trống = http://127.0.0.1:<ASSISTANT_API_PORT>
    oauth_issuer: str = ""
    oauth_token_ttl_seconds: int = 60
    cors_origins: str = "http://localhost:5173"

    demo_now: datetime | None = None
    # Chế độ trình bày (demo trước hội đồng): bật API trace + bảng "Bên trong Agent" trên web.
    # Mặc định tắt: triển khai thật không lộ tên công cụ / tham số nội bộ cho sinh viên.
    che_do_trinh_bay: bool = False
    ten_truong: str = "Trường Đại học"

    # ---------- LLM ----------
    llm_model: str = ""
    # Bỏ trống = không gửi temperature (Claude Opus 5.5/Sonnet 5.5... từ chối tham số này)
    llm_temperature: float | None = None
    # Với Claude, token "thinking" tính vào max_tokens -> để rộng
    llm_max_tokens: int = 16000
    # Mô hình dự phòng: khi mô hình chính từ chối trả lời (stop_reason "refusal") hoặc hết hạn
    # mức / quá tải (429, 503). Vd ollama/qwen2.5:7b; trống = không dự phòng
    llm_fallback_model: str = ""
    llm_timeout_seconds: float = 120.0
    # Cửa sổ ngữ cảnh khi chạy mô hình cục bộ qua Ollama (ollama/..., ollama_chat/...).
    # Trống = OLLAMA_DEFAULT_NUM_CTX. Mặc định của chính Ollama (2–4 nghìn token) LẶNG LẼ cắt
    # mất danh sách công cụ.
    llm_num_ctx: int | None = None
    # Số lần LiteLLM tự thử lại (có giãn cách) khi lỗi 429 / quá tải — cần cho gói miễn phí
    # (vd Gemini giới hạn số lượt mỗi phút)
    llm_num_retries: int = 2
    # Gặp 429/503 thì chờ đúng thời gian nhà cung cấp yêu cầu rồi gọi lại, tổng tối đa bấy
    # nhiêu giây cho một lượt (0 = báo lỗi ngay). Gemini miễn phí (5 lượt/phút): đặt 90.
    llm_rate_limit_wait_seconds: float = 0.0
    # Kiểm chứng câu trả lời quy chế bằng một lượt LLM "giám khảo" (agent/verifier.py): chỉ chạy
    # ở lượt có search_regulations; tắt khi cần đo/so sánh. VERIFIER_MODEL trống = dùng LLM_MODEL.
    answer_verify: bool = True
    verifier_model: str = ""
    verifier_timeout_seconds: float = 20.0

    # ---------- RAG ----------
    embedding_model: str = "intfloat/multilingual-e5-base"
    reranker_model: str = "BAAI/bge-reranker-v2-m3"
    rerank_enabled: bool = False
    # Số đoạn đầu (sau RRF) đưa vào rerank, số token tối đa mỗi cặp (câu hỏi, đoạn): giảm -> rerank
    # nhanh hơn trên CPU (bổ sung 07/12/2026, xem docs/06-rag.md mục 3c)
    rerank_top: int = Field(default=15, ge=1, le=50)
    rerank_max_length: int = Field(default=512, ge=64, le=8192)
    # Nạp sẵn mô hình embedding (và reranker nếu bật) ngay khi quy_che khởi động, chạy nền nên
    # server vẫn nhận kết nối ngay: câu hỏi quy chế đầu tiên khi demo không phải chờ 10-30 giây.
    # Tốn ~1 GB RAM từ lúc khởi động; máy thiếu RAM thì đặt false (bổ sung 09/12/2026).
    rag_preload: bool = True
    chroma_dir: Path = Path("./data/chroma")
    upload_dir: Path = Path("./data/van_ban")
    chunk_max_tokens: int = 512
    # Trang PDF chỉ có ảnh quét -> nhận dạng chữ tiếng Việt (Tesseract trong pymupdf), ~1 giây/trang
    ocr_enabled: bool = True
    retrieve_top_k: int = 5
    # Viết lại câu hỏi bằng LLM trước khi tra cứu (rag/rewriter.py): tìm bằng cả câu gốc và câu
    # viết lại rồi gộp RRF. QUERY_REWRITE_MODEL trống = dùng LLM_MODEL. Lỗi/quá thời gian -> dùng
    # câu gốc và tạm ngắt bước này 2 phút.
    query_rewrite: bool = True
    query_rewrite_model: str = ""
    # Chỉ viết lại câu có dấu hiệu văn nói / viết tắt / không dấu (rewriter.needs_rewrite): TN1
    # 07/12/2026 cho chất lượng ngang viết lại mọi câu (R7c 76% so với R7 77% Hit@1) nhưng gọi LLM
    # ít hơn ~4/5 lần.
    query_rewrite_selective: bool = True
    # Chế độ chọn lọc: viết lại cả câu xưng ngôi thứ nhất ("em", "mình", "tôi"...) — Bảng 4.3h
    query_rewrite_personal: bool = True
    query_rewrite_timeout_seconds: float = 5.0

    # ---------- Agent ----------
    agent_max_steps: int = 6
    agent_history_messages: int = 20
    action_expire_minutes: int = 10
    # Việc nền chuyển thẻ xác nhận quá hạn sang `het_han` (giây giữa hai lần quét; 0 = tắt)
    action_sweep_seconds: int = 60

    @field_validator("demo_now", "llm_temperature", "llm_num_ctx", mode="before")
    @classmethod
    def _empty_demo_now(cls, v: object) -> object:
        # "DEMO_NOW=" (bỏ trống) nghĩa là dùng giờ hệ thống
        if isinstance(v, str) and not v.strip():
            return None
        return v

    @field_validator("jwt_secret", "internal_api_token", mode="after")
    @classmethod
    def _strong_secret(cls, v: str, info: ValidationInfo) -> str:
        # Quy tắc bảo mật 4: chuỗi mẫu của .env.example công khai trên Git -> ai cũng ký được JWT
        # admin / gọi được MCP server. Từ chối khởi động thay vì chạy với bí mật yếu.
        name = (info.field_name or "").upper()
        weak = len(v.strip()) < MIN_SECRET_LENGTH or len(set(v.strip())) < 10  # vd "AAAA…"
        if v.strip().lower().startswith("thay_bang") or weak:
            raise ValueError(
                f"{name} trong .env phải là chuỗi ngẫu nhiên dài ít nhất {MIN_SECRET_LENGTH} ký tự "
                "(không dùng giá trị mẫu). Tạo bằng: "
                'python -c "import secrets; print(secrets.token_urlsafe(48))"'
            )
        return v.strip()

    @field_validator("chroma_dir", "upload_dir", "oauth_key_path", mode="after")
    @classmethod
    def _resolve_from_root(cls, v: Path) -> Path:
        # Đường dẫn tương đối tính từ thư mục gốc dự án, không phụ thuộc thư mục đang đứng
        return v if v.is_absolute() else (PROJECT_ROOT / v).resolve()

    @property
    def oauth_issuer_url(self) -> str:
        return (self.oauth_issuer or f"http://127.0.0.1:{self.assistant_api_port}").rstrip("/")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def _mssql_url(self, database: str) -> URL:
        query: dict[str, str] = {"driver": self.db_driver}
        if self.db_trust_server_certificate:
            query["TrustServerCertificate"] = "yes"
        if not self.db_user:
            query["Trusted_Connection"] = "yes"  # đăng nhập bằng tài khoản Windows
        return URL.create(
            "mssql+pyodbc",
            username=self.db_user or None,
            password=self.db_password or None,
            host=self.db_server,
            database=database,
            query=query,
        )

    @property
    def qlsv_db_url(self) -> URL:
        return self._mssql_url(self.db_qlsv)

    @property
    def assistant_db_url(self) -> URL:
        return self._mssql_url(self.db_assistant)


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # giá trị bắt buộc đến từ .env
