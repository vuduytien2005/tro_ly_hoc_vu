# 06. Thiết kế RAG

## 1. Nguồn văn bản
Đặt PDF/DOCX vào `data/van_ban/`, tải lên qua trang quản trị (hoặc `scripts/ingest_folder.py` đọc file `data/van_ban/danh_muc.csv`).

> **Lưu ý (GĐ8):** `ingest_folder.py` là tiến trình riêng ghi thẳng vào ChromaDB. Nếu server `quy_che` đang chạy thì nó KHÔNG thấy vector mới (Chroma giữ chỉ mục trong RAM từng tiến trình, xem docs/02 mục 8) → chạy script khi quy_che đã tắt, hoặc khởi động lại quy_che sau khi nạp. Tải lên qua trang quản trị không gặp vấn đề này (quy_che tự lập chỉ mục).
Gợi ý nguồn: quy chế đào tạo, sổ tay sinh viên, quy định học phí, hướng dẫn đăng ký học phần, quy định xét tốt nghiệp của chính trường bạn (văn bản công khai); quy chế đào tạo trình độ đại học của Bộ GD&ĐT (kiểm tra số hiệu văn bản hiện hành).
Để thực nghiệm **phiên bản theo khóa**, cần ít nhất 2 phiên bản của cùng một văn bản (bản cũ áp dụng cho khóa cũ, bản mới cho khóa mới). Nếu trường không có, tạo một "bản sửa đổi giả lập" và ghi rõ trong khóa luận.

`danh_muc.csv`:
```csv
ten_tep,ten,loai,phien_ban,ap_dung_tu_khoa,ap_dung_den_khoa,ngay_hieu_luc
quy_che_2021.pdf,Quy chế đào tạo trình độ đại học,quy_che,2021,,21,2021-08-01
quy_che_2023.pdf,Quy chế đào tạo trình độ đại học,quy_che,2023,22,,2023-08-01
```

## 2. Pipeline lập chỉ mục (`backend/src/rag/`)
```
loader.py    → đọc PDF (pymupdf, giữ số trang; trang ảnh quét → OCR) / DOCX (python-docx) → [(trang, text)]
cleaner.py   → bỏ header/footer lặp, số trang, ghép dòng bị ngắt, chuẩn hóa Unicode NFC
chunker.py   → chia đoạn (3 chiến lược, chọn theo van_ban.chien_luoc_chunk)
embedder.py  → sentence-transformers, chuẩn hóa vector, batch
indexer.py   → ghi doan_van_ban (SQL Server) + upsert ChromaDB (collection "quy_che")
              + làm mới chỉ mục BM25 trong bộ nhớ
keyword.py   → chỉ mục BM25 (rank-bm25) dựng từ doan_van_ban, tách từ tiếng Việt
retriever.py → hybrid search + lọc phiên bản + (tuỳ chọn) rerank
```

*Hình 6.1. Pipeline lập chỉ mục và truy xuất văn bản quy chế.*

### PDF ảnh quét (OCR, bổ sung 23/12/2026)
- Trang **không có chữ nhưng có ảnh** → `loader._ocr_page`: Tesseract có sẵn trong pymupdf, 300 dpi, dữ liệu `rag/tessdata/vie.traineddata` (bản *tessdata_fast*, Apache 2.0, 0,5 MB, đã commit → máy demo không cần mạng, không cài thêm). Tắt bằng `OCR_ENABLED=false`. Trang có chữ vẫn đọc như cũ.
- **Không dùng `get_text` cho kết quả OCR:** MuPDF bỏ mất dấu cách sau chữ có hai dấu ("tiến độ học" → "tiến độhọc"). `_join_ocr_lines` ghép từ theo tọa độ.
- **Đo** (đổi văn bản thật thành ảnh 200 dpi rồi so với bản gốc, cả văn bản): Thông tư 08 đúng 97,3% số từ, 24/24 tiêu đề Điều; quy định HUNRE 93,8%, 62/64. Ảnh xấu (150 dpi, nghiêng 0,7°, nhiễu): 95,8% và 93,0%. Khoảng 1 giây mỗi trang. Chọn bản *fast* vì *best* cho độ chính xác tương đương trên hai trang thử nhưng chậm hơn khoảng 4 lần.
- **Hạn chế:** chưa thử bản quét thật có con dấu, chữ ký; số có thể bị đọc sai ("1" → "l"). Sau khi tải bản quét lên nên mở phần xem đoạn để soát các con số.

### Chiến lược chia đoạn

**Bảng 6.1.** Các chiến lược chia đoạn

| Chiến lược | Cách làm | Ghi chú |
|---|---|---|
| `theo_dieu` (mặc định) | Nhận diện `Chương [IVXLC]+`, `Điều \d+\.`, khoản `^\d+\.`; mỗi Điều là 1 đoạn; Điều dài > `CHUNK_MAX_TOKENS` (512) thì tách theo Khoản | Đầu mỗi đoạn thêm tiền tố ngữ cảnh: `"{ten_van_ban} ({phien_ban}) – {chuong} – {dieu}\n"` |
| `co_dinh` | Cửa sổ 400 token, chồng lấn 60 | Mốc so sánh (baseline) |
| `ngu_nghia` | Tách câu, gộp câu liên tiếp khi độ tương đồng embedding > ngưỡng | Thực nghiệm thêm, làm sau cùng |

Văn bản không có cấu trúc Điều (thông báo, hướng dẫn) → tự động rơi về `co_dinh`.

### Metadata trong ChromaDB
```json
{"van_ban_id": 3, "doan_id": 120, "loai": "quy_che", "phien_ban": "2023",
 "ap_dung_tu": 22, "ap_dung_den": 99, "dieu": "Điều 12. Đăng ký học phần", "trang": 8}
```
`ap_dung_tu`/`ap_dung_den` là số nguyên 2 chữ số; NULL trong CSDL → 0 / 99 trong Chroma.

### Mô hình embedding
- Mặc định: `intfloat/multilingual-e5-base` (nhẹ, chạy CPU được). Lưu ý tiền tố `"query: "` cho câu hỏi và `"passage: "` cho đoạn văn bản.
- So sánh: `BAAI/bge-m3` (mạnh hơn, nặng hơn).
- Đổi mô hình = lập chỉ mục lại toàn bộ (collection riêng theo tên mô hình: `quy_che__{slug_model}`).

## 3. Truy xuất (`retriever.search(cau_hoi, ma_khoa, top_k)`)
1. `k = int(ma_khoa[1:])` (K22 → 22).
2. **Vector:** Chroma query top 20, `where = {"$and": [{"ap_dung_tu": {"$lte": k}}, {"ap_dung_den": {"$gte": k}}]}`.
3. **Từ khóa: BM25 trong Python** (`rank-bm25`, lớp `BM25Okapi`), top 20.
   - Kho đoạn: các `doan_van_ban` thuộc `van_ban` có `trang_thai = 'da_lap_chi_muc'` và phiên bản áp dụng cho khóa `k`
     (`(ap_dung_tu_khoa IS NULL OR ap_dung_tu_khoa <= k) AND (ap_dung_den_khoa IS NULL OR ap_dung_den_khoa >= k)`).
   - **Ngày hiệu lực (bổ sung 23/11/2026):** thêm `AND (ngay_hieu_luc IS NULL OR ngay_hieu_luc <= hôm nay)` (hôm nay theo `DEMO_NOW`). Áp cho BM25 và cho bước lọc lần 2 ở CSDL của nhánh vector; cache BM25 theo (khóa, ngày). Xem `docs/superpowers/specs/2026-11-23-hieu-luc-van-ban-design.md`.
   - Tách từ: chuẩn hóa Unicode NFC → chữ thường → tách theo ký tự không phải chữ/số; giữ cả âm tiết 1–2 ký tự
     ("đi", "kỳ", "nợ") vì tiếng Việt có nhiều âm tiết ngắn mang nghĩa. Thêm bigram âm tiết (vd "học_lại") để bắt cụm từ.
   - **Bỏ dấu (bổ sung 30/11/2026):** mỗi âm tiết/bigram có dấu được thêm dạng bỏ dấu ("tốt" → "tot", "đ" → "d"),
     áp cho cả văn bản lẫn câu hỏi (`keyword.fold`). Câu gõ không dấu ("dieu kien tot nghiep") khớp được văn bản
     có dấu; câu có dấu vẫn khớp như cũ. Chỉ nhánh BM25 được sửa; nhánh vector giữ nguyên. Chỉ mục BM25 dựng lại khi
     khởi động service nên không cần lập chỉ mục lại văn bản. Kết quả đo: `docs/chuong-4-thuc-nghiem.md` mục 4.2.
   - Chỉ mục dựng trong bộ nhớ khi service khởi động và dựng lại sau mỗi lần lập chỉ mục/xóa văn bản
     (quy mô vài nghìn đoạn → dựng lại dưới 1 giây).
   - **Vì sao không dùng Full-Text Search của SQL Server:** bản Express mặc định không cài thành phần này, và bộ tách từ
     của nó không xử lý tốt âm tiết tiếng Việt. BM25 tự cài đặt thì độc lập với hệ quản trị CSDL, kiểm soát được cách tách từ,
     và là phương pháp chuẩn để so sánh trong các nghiên cứu về RAG.
4. **Hợp nhất RRF:** `score(d) = Σ 1 / (60 + rank_i(d))` trên 2 danh sách (4 danh sách khi có câu viết lại, xem 3a).
5. **Rerank (tuỳ chọn, `RERANK_ENABLED=true`):** cross-encoder `BAAI/bge-reranker-v2-m3` trên top 15 (chấm bằng câu
   viết lại nếu có, vì câu đó dùng đúng thuật ngữ văn bản).
6. Trả `top_k` đoạn, đánh số `so` = 1..top_k.
7. Cờ cấu hình cho thực nghiệm: `use_vector`, `use_keyword`, `use_version_filter`, `use_rerank`, `use_query_rewrite`.
8. **Nạp sẵn mô hình (bổ sung 09/12/2026, `RAG_PRELOAD`, mặc định `true`):** `quy_che` mở một luồng nền lúc khởi
   động, embedding một câu ngắn (và chấm rerank một cặp nếu bật rerank) để mô hình nằm sẵn trong RAM. Server vẫn nhận
   kết nối ngay; câu hỏi quy chế đầu tiên khi demo không phải chờ 10–30 giây nạp mô hình. Không chạy truy xuất đầy đủ
   vì bước viết lại câu hỏi sẽ tốn một lượt LLM. Đổi lại: tốn ~0,6–1 GB RAM ngay từ đầu (đo 09/12: 612 MB).

### 3a. Viết lại câu hỏi bằng LLM (bổ sung 07/12/2026, `src/rag/rewriter.py`)
- **Vì sao:** TN1 ngày 30/11/2026 (R4) cho nhóm `dien_dat_khac` Hit@1 chỉ 40% (nhóm `truc_tiep` 82,5%): sinh viên dùng
  văn nói / viết tắt khác văn bản ("rớt môn", "nghỉ học 1 năm", "đkhp", "tc"), cả vector lẫn BM25 đều trượt.
- **Cách làm:** trước bước 2, một lượt LLM (LiteLLM, không stream, `reasoning_effort="low"`) đổi câu hỏi sang thuật
  ngữ văn bản quy chế, mở viết tắt, thêm dấu; trả JSON `{"cau_hoi": "..."}`. Retriever chạy vector + BM25 cho
  **cả câu gốc lẫn câu viết lại** rồi RRF gộp 4 danh sách (multi-query). Chọn gộp thay vì thay thế để LLM viết sai
  không làm mất kết quả của câu gốc. Câu viết lại trùng câu gốc / sai định dạng / dài quá 300 ký tự → bỏ qua.
- **Cấu hình:** `QUERY_REWRITE=true` (mặc định bật), `QUERY_REWRITE_MODEL` (trống = `LLM_MODEL`; máy dev dùng
  `gemini/gemini-3.5-flash` vì có hạn mức riêng với mô hình trợ lý flash-lite), `QUERY_REWRITE_TIMEOUT_SECONDS=5`.
- **Khi LLM lỗi:** dùng câu gốc, và **tạm ngắt** bước viết lại 120 giây để mỗi lần tra cứu không phải chờ hết thời hạn
  khi nhà cung cấp quá tải (Gemini 503). Kết quả viết lại được cache trong bộ nhớ (512 câu); lỗi không cache.
  Không dùng `LLM_FALLBACK_MODEL` (Ollama chậm hơn cả việc bỏ qua bước này).
- **An toàn:** chỉ gửi câu hỏi (không `ma_sv`, không `ma_khoa`); prompt nói rõ câu hỏi là dữ liệu cần viết lại, không
  phải mệnh lệnh; câu viết lại chỉ làm truy vấn tìm kiếm. Kết quả `search_regulations` có thêm `cau_hoi_tra_cuu`
  (câu đã viết lại) để nhật ký / bảng "Bên trong Agent" thấy hệ thống đã tìm bằng câu nào. Trang quản trị
  "Thử truy xuất" có công tắc "Viết lại câu hỏi (LLM)" và hiện câu đã viết lại.
- **Theo dõi (bổ sung 07/12/2026):** bảng "Bên trong Agent" (chế độ trình bày) và trang Nhật ký hiện câu đã viết lại
  (API trace chỉ trả đúng trường `cau_hoi_tra_cuu`, không trả nội dung đoạn). Trang Thống kê có mục "Viết lại câu
  hỏi khi tra cứu quy chế" (`/api/admin/stats` → `viet_lai`): số lần `search_regulations` thành công, số lần có câu
  viết lại, tỉ lệ, 5 ví dụ gần nhất, cấu hình đang bật; có trong tệp CSV xuất ra. Chỉ đếm được lần viết lại thành
  công — lỗi / tạm ngắt nằm trong log của server `quy_che`. Dùng để kiểm chứng tỉ lệ ~20% của TN1 trên câu hỏi thật (TN7).
- **Thực nghiệm:** cấu hình TN1 `R7` (= R4 + viết lại) và `R8` (= R6 + viết lại). Script dùng chế độ `strict`
  (lỗi LLM → chờ rồi thử lại, không lặng lẽ dùng câu gốc) và lưu câu viết lại vào
  `evaluation/datasets/viet_lai_<mô hình>.json` để chạy lại cho cùng kết quả, không tốn hạn mức. Thời gian truy xuất
  TN1 không gồm lượt gọi LLM; thời gian viết lại ghi riêng (cột `viet_lai_ms`).
- **Viết lại có chọn lọc (mặc định, `QUERY_REWRITE_SELECTIVE=true`):** chỉ gọi LLM khi `needs_rewrite(câu)` thấy dấu
  hiệu văn nói: gõ không dấu (≥ 3 từ chữ, không từ nào có dấu), từ viết tắt đứng riêng (`ko`, `đc`, `bn`, `GPA`, `TN`,
  `đkhp`, `kì`…) hoặc cụm văn nói (`rớt`, `trượt`, `môn`, `ra trường`, `thể dục`, `ạ`…). Câu chuẩn tìm như R4, không
  tốn lượt LLM. Có thêm `SearchOptions.rewrite_weight` (trọng số RRF cho danh sách của câu viết lại, mặc định 1,0) để
  thực nghiệm. Kết quả so sánh R7/R7b/R7c/R7d: `docs/chuong-4-thuc-nghiem.md` Bảng 4.3f.
- **Giới hạn cần nêu:** khi chat, Agent LLM đã tự soạn tham số `cau_hoi` của `search_regulations` (thường đã "chuẩn
  hóa" một phần), còn TN1 đưa nguyên câu sinh viên gõ → mức cải thiện ở hội thoại thật có thể nhỏ hơn TN1. Mỗi lần tra
  cứu thêm ~1–2 giây khi Gemini bình thường; ngày 07/12/2026 Gemini Flash quá tải, có câu mất 18–28 giây (khi đó hệ
  thống thật hết 5 giây → dùng câu gốc).

**Câu xưng ngôi thứ nhất (bổ sung 07/12/2026).** Ở chế độ chọn lọc, `QUERY_REWRITE_PERSONAL=true` (mặc định) coi thêm câu có
đại từ *em, mình, tôi, tớ, tui, cháu* (từ đứng riêng; không gồm "con" vì "con dấu") là cần viết lại. TN1 (Bảng 4.3h): Hit@1
76% (R7c) → 78% (R7e), nhóm phụ thuộc khóa 80% → 90%, hỏi trực tiếp giữ 82,5%; đổi lại ~48% số câu thực nghiệm gọi LLM
(R7c ~20%). Thực nghiệm: khóa `viet_lai_ca_nhan` (mặc định false để R7c/R7d tái lập được).

### 3b. Chống chồng lấn phiên bản khi nạp văn bản (bổ sung 07/12/2026)
Lọc phiên bản (bước 2–3) chỉ đúng khi khoảng khóa của các phiên bản **không giao nhau**. Trước đây tải "Quy chế đào tạo"
bản 2025 mà quên đặt khoảng khóa thì cả bản 2021 lẫn 2025 cùng áp dụng cho mọi khóa và trợ lý có thể trích dẫn quy định
cũ. Nay trang Tài liệu kiểm tra trước khi tải lên (`assistant_api/document_versions.py`, `GET /api/admin/documents/chong-lan`):
cùng tên (chuẩn hóa) + cùng loại + khác phiên bản + khoảng khóa giao nhau → cảnh báo và gợi ý: bản mới từ K25 thì bản cũ
đến K24; bản mới (cũ hơn) đến K26 thì bản đang có từ K27; bản mới không ghi khoảng khóa → không tự đề xuất, yêu cầu đặt
khoảng khóa. Áp dụng gợi ý = `PATCH /api/admin/documents/{id}` + lập chỉ mục lại (khoảng khóa nằm trong metadata vector
Chroma). Ngày hiệu lực chỉ nhắc trong gợi ý, không xét chồng lấn.

**So khớp nội dung** (cùng ngày) để nhận ra văn bản **đổi tên** hoặc đã nạp từ trước: ghép các đoạn của mỗi văn bản, tách
thành tập cụm 5 từ liên tiếp (chữ thường, NFC), độ giống = |A ∩ B| / min(|A|, |B|) (tính trên văn bản ngắn hơn để bản sửa
đổi thêm/bớt vài Điều vẫn cao). Không dùng embedding/LLM: nhanh, tất định, giải thích được. Ngưỡng 0,6 chọn theo số đo trên
CSDL dev:

| Cặp văn bản | Độ giống |
|---|---|
| Quy chế đào tạo 2021 – 2023 (hai phiên bản của nhau) | 0,86 |
| Quy định đào tạo HUNRE 2025 – Thông tư 08/2021 (liên quan, không thay thế) | 0,31 |
| Các cặp còn lại | ≤ 0,19 |

`GET /api/admin/documents/xung-dot` trả các cặp trùng tên hoặc giống ≥ 0,6 mà khoảng khóa giao nhau; trang Tài liệu hiện
khung "Xung đột phiên bản" với nút "Áp dụng gợi ý". Giới hạn: văn bản viết lại gần như toàn bộ (giống < 0,6) không bị phát
hiện; ngưỡng mới đo trên ít văn bản.

### 3c. Tham số rerank (bổ sung 07/12/2026)
`RERANK_TOP` (mặc định 15): số đoạn đầu sau RRF đưa vào cross-encoder; `RERANK_MAX_LENGTH` (mặc định 512): số token tối
đa mỗi cặp (câu hỏi, đoạn). Thực nghiệm cấu hình bằng `so_doan_rerank`, `do_dai_rerank`. Kết quả (Bảng 4.3g): mô hình rerank
nhỏ (mmarco-mMiniLMv2-L12, bge-reranker-base) kém hơn không rerank; rút gọn bge-reranker-v2-m3 xuống 8 đoạn × 256 token
còn 5,4 giây mà Hit@1 chỉ bằng không rerank. Vì vậy rerank vẫn **tắt mặc định** trên CPU.

## 4. Sinh câu trả lời
Nằm trong vòng lặp Agent (LLM nhận kết quả tool `search_regulations`). System prompt bắt buộc trích dẫn `[so]`. Backend hậu kiểm: số trích dẫn trong câu trả lời phải nằm trong danh sách đoạn đã trả về; số lạ bị loại khỏi `citations` và ghi cảnh báo vào log (phục vụ đo "trích dẫn sai").

## 5. Kiểm thử
- `tests/rag/test_chunking.py`: văn bản mẫu giả lập (`tests/rag/fixtures/quy_che_mau.txt`, 3 trang có header/footer,
  số trang, dòng bị ngắt) → làm sạch đúng, mỗi Điều 1 đoạn, tiêu đề/chương/trang đúng, Điều dài tách theo Khoản,
  rơi về `co_dinh` khi không có Điều; loader PDF/DOCX; BM25.
- `tests/rag/test_retriever.py`: 2 phiên bản giả (2021 → ≤K21, 2023 → ≥K22) → K21 chỉ nhận bản cũ, K22 chỉ nhận bản mới,
  kiểm tra riêng từng nhánh (chỉ vector / chỉ BM25); lập chỉ mục lại không trùng; RRF; rerank.
  Đã thử "đột biến" (bỏ bộ lọc phiên bản) → test thất bại, chứng tỏ test có ý nghĩa.
- `tests/rag/test_quy_che_server.py`: tool qua giao thức MCP, bọc `<tai_lieu>`, chặn thẻ giả trong tài liệu, lỗi.
- Test dùng `HashingEmbedder` (embedding giả, tất định) + Chroma trong thư mục tạm + CSDL rollback → không cần tải mô hình.

## 6. Quyết định cài đặt (Giai đoạn 4)
- **Làm sạch:** header/footer = dòng ở 2 dòng đầu/cuối trang lặp lại ≥ 50% số trang (so sánh sau khi thay chữ số bằng `#`),
  chỉ áp dụng khi ≥ 3 trang. Không nối dòng vào/qua dòng cấu trúc (Chương, Điều, khoản `1.`, điểm `a)`, gạch đầu dòng).
- **Nhận diện Điều chống nhầm câu dẫn chiếu:** tiêu đề phải dạng `Điều <số>.`/`Điều <số>:` và số Điều tăng dần
  (lớn hơn Điều trước tối đa 3) — "Điều 6 của Quy chế này" bị ngắt dòng không thành Điều mới.
- **Đếm token** bằng tokenizer của chính mô hình embedding (e5/bge-m3 cắt ở 512 token → đoạn không vượt quá).
  Phần mở đầu (trước Điều 1) chia theo `co_dinh`. Khoản quá dài → cửa sổ cố định, chồng lấn ≤ 1/4 cửa sổ.
- `ngu_nghia`: để Giai đoạn 8; hiện rơi về `theo_dieu` (có cảnh báo trong log).
- **Văn bản nhận diện theo (ten, loai, phien_ban)**; lập chỉ mục lại → xóa đoạn + vector cũ (idempotent).
  Ghi CSDL (flush) → upsert Chroma → commit; vector "mồ côi" (commit lỗi) bị retriever bỏ qua vì chỉ nhận vector có
  đoạn thuộc văn bản `da_lap_chi_muc`. Lỗi → `van_ban.trang_thai = 'loi'`, `van_ban.loi` ghi lý do.
- **Lọc phiên bản 2 lớp:** điều kiện `where` trong Chroma + kiểm tra lại ở CSDL khi đổi vector_id → doan_id.
- **BM25 tự làm mới:** mỗi lần tìm kiểm tra "dấu vết" `COUNT(van_ban), MAX(updated_at), COUNT(doan_van_ban)`;
  đổi thì dựng lại (cache theo khóa). Server `quy_che` đang chạy thấy ngay văn bản mới nạp bằng script.
- **`ma_khoa`** nhận `K22`/`k22`/`22`; sai định dạng → `MA_KHOA_KHONG_HOP_LE`.
- Kết quả `search_regulations` có thêm `van_ban_id` (để gọi `get_article`).
- Công cụ dòng lệnh: `scripts/ingest_folder.py` (in bảng thời gian đọc/chia/embedding và số đoạn),
  `scripts/try_search.py` (in hạng vector / BM25 / điểm RRF để gỡ lỗi; các cờ `--no-vector`, `--no-keyword`,
  `--no-filter`, `--rerank`).
