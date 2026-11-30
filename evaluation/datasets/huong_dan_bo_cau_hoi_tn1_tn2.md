# Hướng dẫn điền bộ câu hỏi TN1/TN2

> **Đã điền 30/11/2026.** `rag_questions.jsonl` (120 câu) viết từ Quy định đào tạo tín chỉ HUNRE (QĐ 520, 2025) và Thông tư 08/2021/TT-BGDĐT trong `data/van_ban`; bộ 13 câu cũ là `rag_questions_gia_lap.jsonl`. Cách xử lý nhóm phụ thuộc khóa khi chỉ có một phiên bản: xem mục 4 và `docs/09-danh-gia.md` (TN1). Bản đọc duyệt: `bo_cau_hoi_tn1_tn2_doc_duyet.md`.

Tệp khung: `evaluation/datasets/rag_questions_khung.jsonl` (120 câu). Tệp này **chưa dùng để chạy**.
Điền xong thì đổi tên thành `rag_questions.jsonl`. Nhớ giữ lại bản cũ 13 câu (viết trên văn bản giả lập),
ví dụ đổi tên thành `rag_questions_gia_lap.jsonl`.

## 1. Phân bổ câu hỏi

**Bảng 1.** Phân bổ 120 câu theo `loai` và `nhom`

| `loai` | `nhom` | Số câu | ID | Mục đích đo |
|---|---|---|---|---|
| `chung` | `truc_tiep` | 40 | Q001–Q040 | Câu hỏi thẳng, diễn đạt gần văn bản. Đây là mức nền. |
| `chung` | `dien_dat_khac` | 15 | Q041–Q055 | Văn nói, viết tắt ("kì", "chỉ", "GPA"), 3 câu không dấu. Nhóm này cho thấy chỗ vector mạnh hơn BM25 và vì sao cần hybrid. |
| `chung` | `nhieu_dieu` | 15 | Q056–Q070 | Đáp án nằm ở **2 Điều**. Đo khả năng lấy đủ ngữ cảnh. |
| `chung` | `tinh_huong` | 10 | Q071–Q080 | Sinh viên kể tình huống có số liệu riêng. Câu trả lời phải suy luận từ quy định. |
| `phu_thuoc_khoa` | `phu_thuoc_khoa` | 20 | Q081–Q100 | 10 câu, mỗi câu hỏi 2 lần (khóa cũ / khóa mới). Đáp án phải khác nhau. Dùng để chứng minh lợi ích của lọc phiên bản (R3 so với R4). |
| `ngoai_pham_vi` | `gan_chu_de` | 10 | Q101–Q110 | Chủ đề gần học vụ nhưng văn bản không có. Đây là câu "bẫy" dễ khiến LLM bịa. |
| `ngoai_pham_vi` | `xa_chu_de` | 10 | Q111–Q120 | Hoàn toàn ngoài phạm vi. Đo khả năng từ chối. |

Câu `ngoai_pham_vi` không tính vào Hit@k/MRR. Ở TN2, nhóm này dùng để đo **tỉ lệ từ chối đúng**.

## 2. Cách điền từng câu

Mọi giá trị dạng `<...>` phải được thay bằng nội dung thật.

| Trường | Cách điền |
|---|---|
| `ma_khoa` | Khóa của sinh viên hỏi, ví dụ `"K24"`. Nhóm `phu_thuoc_khoa`: thay `<KHÓA CŨ>` / `<KHÓA MỚI>` bằng một khóa thuộc phạm vi mỗi phiên bản (xem cột `ap_dung_tu_khoa` / `ap_dung_den_khoa` trong `danh_muc.csv`). |
| `nguon_dung[].van_ban` | Viết **đúng** cột `ten` trong `data/van_ban/danh_muc.csv`. TN1 khớp nguồn theo chuỗi này. |
| `nguon_dung[].phien_ban` | Đúng cột `phien_ban` trong `danh_muc.csv`. |
| `nguon_dung[].dieu` | Dạng `"Điều 12"` (chữ "Điều", một dấu cách, số). Nếu nhiều Điều đều đúng, ghi đủ. Chỉ cần trúng **một** Điều là tính Hit. |
| `dap_an_chuan` | 1–2 câu, **chứa đủ số liệu và điều kiện** lấy từ văn bản (con số, thời hạn, ngoại lệ). Giám khảo TN2 so câu trả lời với đáp án này, nên đáp án thiếu ý thì điểm cũng sai. |

**Quy tắc khi gặp câu không hợp với văn bản thật**
- Văn bản không có nội dung cho câu ở nhóm `chung` → **sửa câu hỏi** sang chủ đề có trong văn bản, giữ nguyên `nhom`. Hoặc chuyển câu sang `ngoai_pham_vi` (`gan_chu_de`) với `nguon_dung: []`.
- Câu `gan_chu_de` mà văn bản **lại có** (ví dụ trường nạp thêm quy định học bổng) → chuyển thành câu `chung` và điền nguồn.
- Nhóm `tinh_huong`: đổi số liệu trong câu hỏi (điểm, số tín chỉ, số ngày) sao cho kết luận rõ ràng theo ngưỡng của văn bản. Ghi kết luận vào đáp án, ví dụ "Có, vì 0,9 < 1,0 (ngưỡng cảnh báo năm nhất)".
- Nhóm `phu_thuoc_khoa`: chỉ giữ những câu mà hai phiên bản **thật sự khác nhau**. Nếu chỉ có một phiên bản quy chế, xem mục 4.

**Giữ câu hỏi tự nhiên.** Nên viết như sinh viên hỏi thật, không chép nguyên văn tiêu đề Điều. Nếu không, Hit@k sẽ cao giả tạo.

## 3. Kiểm tra trước khi chạy

Tìm các ô còn chưa điền (phải ra 0 dòng):

```powershell
Select-String -Path evaluation\datasets\rag_questions.jsonl -Pattern '<[^>]*>' | Measure-Object
```

Kiểm tra tên văn bản có khớp `danh_muc.csv` không (in các tên chưa khớp):

```powershell
python -c "import csv,json;t={r['ten'] for r in csv.DictReader(open('data/van_ban/danh_muc.csv',encoding='utf-8'))};print({s['van_ban'] for l in open('evaluation/datasets/rag_questions.jsonl',encoding='utf-8') if l.strip() and not l.startswith('//') for s in json.loads(l)['nguon_dung']}-t)"
```

Kết quả `set()` nghĩa là mọi tên đều khớp.

Sau đó chạy:

```powershell
python evaluation\run_rag_retrieval.py
```

```powershell
python evaluation\run_rag_answer.py
```

Trong các tệp cấu hình `evaluation/configs/rag_*.yaml`, khóa `corpus` phải trỏ tới `data/van_ban`, không phải `corpus_demo`.

## 4. Nếu chỉ có một phiên bản quy chế

Lọc phiên bản (R4) chỉ có tác dụng khi có ít nhất 2 phiên bản áp dụng cho các khóa khác nhau. Có hai cách:
1. Tìm thêm quy chế cũ của trường (bản trước khi áp dụng Thông tư 08/2021/TT-BGDĐT), khai báo `ap_dung_den_khoa` cho bản cũ và `ap_dung_tu_khoa` cho bản mới.
2. Nếu không có: bỏ 20 câu `phu_thuoc_khoa` khỏi bộ thật. Chứng minh lọc phiên bản bằng bộ giả lập cũ (`corpus_demo`, quy chế 2021/2023) và ghi rõ trong Chương 4 rằng phần này dùng văn bản mô phỏng.

## 5. Chấm tay 30 câu (TN2)

Chọn ngẫu nhiên 30 câu trong `chi_tiet.csv` (nên lấy đủ các `nhom`). Hai người chấm độc lập theo thang
0/1/2 vào cột `cham_tay`, `cham_tay_2`, rồi chạy `python evaluation\doi_chieu_cham_tay.py <thư mục kết quả>`.

## 6. Kết quả theo nhóm câu hỏi

Ngoài bảng theo `loai`, cả hai script tổng hợp thêm theo `nhom` (chỉ khi bộ câu hỏi có trường này):
- `tong_hop_nhom.csv`, cùng mục "Theo nhóm câu hỏi" trong `bang.md`.
- TN1 bỏ hai nhóm ngoài phạm vi (không có nguồn đúng nên không tính Hit/MRR).
- TN2 giữ cả hai nhóm: so `gan_chu_de` với `xa_chu_de` cho thấy LLM dễ bịa ở câu gần chủ đề hơn hay không.
- Cột `nhom_cau` trong `chi_tiet.csv` cho biết nhóm của từng câu.

`tong_hop.csv` giữ nguyên định dạng cũ, nên `plot_results.py` không bị ảnh hưởng.

## 7. Khóa của sinh viên ở TN2

TN2 đăng nhập bằng một sinh viên thuộc khóa ghi ở `ma_khoa`, để trợ lý lọc đúng phiên bản quy chế
(hàm `student_of_cohort` trong `run_rag_answer.py`):
- K21, K22, K23 dùng sinh viên mẫu có sẵn trong QLSV (`SV21001`, `SV22001`, `SV23001`).
- Khóa khác (ví dụ K24) dùng mã giả `SV24901`. Harness tạo tài khoản trợ lý khóa K24 trong transaction
  rollback, nên `search_regulations` nhận `ma_khoa = K24`. Sinh viên này không có trong QLSV, nên
  không hỏi được dữ liệu cá nhân. Điều này không ảnh hưởng TN2, vì TN2 chỉ hỏi quy chế.
- `ma_khoa` phải có dạng `K` + 2 chữ số. Nếu còn ô `<KHÓA>` chưa điền, script báo lỗi **trước khi**
  gọi LLM, nên không tốn token.
