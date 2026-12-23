# Hiểu 6 đoạn code cốt lõi

Hội đồng thường bảo sinh viên mở một đoạn code rồi giải thích. Tài liệu này chọn sáu đoạn dễ bị hỏi nhất. Code trích nguyên từ dự án, kèm số dòng để mở đúng chỗ (số dòng lệch đi nếu bạn sửa tệp).

**Cách học mỗi đoạn, khoảng 20 phút:**

1. Mở tệp thật, che phần giải thích, tự nói từng dòng làm gì.
2. Đọc phần giải thích, sửa chỗ hiểu sai.
3. Trả lời phần **Tự kiểm tra** rồi mới xem đáp án ở cuối tài liệu.

Nên thuộc chắc đoạn 1, 5 và 6: ngắn, dễ giải thích, và là phần cốt lõi của đề tài.

## 1. Ghi đè mã sinh viên

**Trả lời câu hỏi:** "Làm sao chắc chắn sinh viên này không xem được điểm của sinh viên khác?"

`backend/src/assistant_api/agent/registry.py`, dòng 91–103

```python
  91  def inject_context(spec: ToolSpec, llm_args: dict[str, Any], user: NguoiDung) -> dict[str, Any]:
  92      """Bỏ mọi ma_sv/ma_khoa LLM gửi; điền giá trị của tài khoản (chỉ tham số tool có khai báo)."""
  93      args = {k: v for k, v in llm_args.items() if k not in HIDDEN_PARAMS}
  94      declared = (spec.input_schema.get("properties") or {}).keys()
  95      values = {"ma_sv": user.ma_sv, "ma_khoa": user.ma_khoa}
  96      for key in INJECTED_PARAMS:
  97          if key in declared:
  98              if not values[key]:
  99                  raise ContextInjectionError(
 100                      f"Tài khoản không có {key} nên không dùng được công cụ {spec.name}."
 101                  )
 102              args[key] = values[key]
 103      return args
```

- **Dòng `args = {...}`:** chép lại các tham số LLM gửi, trừ những tên nằm trong `HIDDEN_PARAMS` (`ma_sv`, `ma_khoa`, `chi_kiem_tra`). LLM có gửi `ma_sv` thì giá trị đó bị bỏ ngay tại đây.
- **Dòng `declared`:** xem công cụ có khai báo những tham số nào.
- **Dòng `values`:** lấy mã từ `user`, tức tài khoản đang đăng nhập. Đây là nguồn duy nhất.
- **Vòng `for`:** chỉ điền tham số mà công cụ cần. Tài khoản không có mã (quản trị viên) thì báo lỗi, không gọi công cụ.

Hàm này là lớp thứ hai. Lớp thứ nhất là `strip_injected` trong cùng tệp: xóa `ma_sv` khỏi mô tả công cụ trước khi gửi cho LLM. Lớp thứ ba nằm ở MCP server (`mcp_servers/common.py`): `ma_sv` phải trùng với mã trong token.

**Tự kiểm tra**
1. Đã giấu `ma_sv` khỏi mô tả rồi, sao còn phải bỏ nó ở đây?
2. Nếu hàm này có lỗi và điền nhầm mã người khác thì chuyện gì xảy ra?

## 2. Bấm Xác nhận chỉ chạy một lần

**Trả lời câu hỏi:** "Sinh viên bấm Xác nhận hai lần thì có đăng ký hai lần không?"

`backend/src/assistant_api/routers/actions.py`, dòng 41–46

```python
  41  def confirm(ma: str, request: Request, user: Student, db: DbSession, now: Now) -> StreamingResponse:
  42      action = lock_pending(db, user, ma)
  43      close_action(db, action, "da_xac_nhan")
  44      db.commit()  # nhả khóa; từ đây mọi lần bấm sau đều nhận 409
  45      action_id, user_id = action.id, user.id
  46      db.close()
```

Hàm `lock_pending` kiểm tra thẻ:

`backend/src/assistant_api/agent/actions.py`, dòng 242–263

```python
 242  action = db.scalar(
 243      lock_for_update(
 244          select(HanhDongChoXacNhan).where(HanhDongChoXacNhan.ma == ma), HanhDongChoXacNhan
 245      )
 246  )
 247  if action is None:
 248      raise not_found("KHONG_TIM_THAY_HANH_DONG", "Không tìm thấy thao tác cần xác nhận.")
 249  if action.nguoi_dung_id != user.id:
 250      raise forbidden("KHONG_DU_QUYEN", "Bạn không có quyền xử lý thao tác này.")
 251  if action.trang_thai not in allowed:
 252      label = STATUS_LABELS.get(action.trang_thai, action.trang_thai)
 253      raise ApiError("HANH_DONG_DA_XU_LY", f"Thao tác này {label} trước đó.", 409)
 254  now = to_db(wall_clock())
 255  if action.het_han_luc <= now:
 256      _expire(action, now)
 257      db.commit()
 258      raise ApiError(
 259          "HANH_DONG_HET_HAN",
 260          "Thao tác đã hết hạn xác nhận, em hãy yêu cầu lại trợ lý nhé.",
 261          409,
 262      )
 263  return action
```

- **`lock_for_update`:** đọc thẻ và khóa hàng đó. Yêu cầu thứ hai phải chờ.
- **Bốn kiểm tra theo thứ tự:** thẻ có tồn tại, đúng chủ, đúng trạng thái, còn hạn.
- **`close_action` rồi `db.commit()`:** đổi trạng thái thành "đã xác nhận" và nhả khóa **trước khi** gọi công cụ. Yêu cầu thứ hai lúc này đọc được trạng thái mới nên nhận lỗi 409.

Đánh đổi: nếu máy chủ hỏng ngay sau `commit`, thẻ đã đóng nhưng thao tác có thể chưa chạy. Sinh viên phải kiểm tra rồi yêu cầu lại. Cách này được chọn vì chạy thiếu thì làm lại được, còn chạy hai lần thì gây hậu quả.

**Tự kiểm tra**
3. Nếu chuyển `db.commit()` xuống sau khi gọi công cụ thì hỏng chỗ nào?
4. Vì sao thẻ của người khác trả lỗi 403, chứ không âm thầm bỏ qua?

## 3. Vòng lặp Agent

**Trả lời câu hỏi:** "Agent khác chatbot thường ở chỗ nào?"

Hàm thật là `_loop` trong `backend/src/assistant_api/agent/loop.py`, dài khoảng 140 dòng vì phải xử lý nhiều trường hợp phụ. Dưới đây là **bản rút gọn để hiểu ý**, không phải code nguyên văn:

```python
messages = [chỉ_dẫn_hệ_thống, *lịch_sử_hội_thoại]
for _step in range(self.max_steps):              # mặc định tối đa 6 bước
    turn = await hỏi_LLM(messages, tools)
    if not turn.tool_calls:                      # LLM trả lời bằng chữ -> xong
        kiểm_trích_dẫn_rồi_lưu(turn.text)
        return
    messages.append(turn.assistant_message)      # ghi lại LLM vừa đòi gọi gì
    for call in turn.tool_calls:
        outcome = await self._execute(call)      # kiểm quyền, ghi đè ma_sv, chạy hoặc tạo thẻ
        messages.append(kết_quả_công_cụ)         # LLM đọc ở vòng sau
trả_lời("quá phức tạp")
```

- **Chatbot thường** hỏi LLM một lần rồi trả lời. **Agent** lặp: LLM chọn công cụ, hệ thống chạy, LLM đọc kết quả rồi quyết định bước tiếp.
- **LLM không tự chạy gì.** Nó chỉ gửi ra tên công cụ và tham số; `_execute` mới là nơi chạy.
- **Giới hạn số bước** chặn việc LLM lặp mãi, vừa tốn tiền vừa treo.

Trong `_execute`, thứ tự kiểm tra là: công cụ có tồn tại và đang bật không, tham số có đúng dạng JSON không, ghi đè `ma_sv`, rồi mới tách hai nhánh:

`backend/src/assistant_api/agent/loop.py`, dòng 905–915

```python
 905  if policy.can_xac_nhan:
 906      return await self._prepare_confirmation(
 907          db, user, conversation, policy, args, log, warning
 908      )
 909
 910  outcome = await invoke(self.registry.client, policy.server, call.name, args)
 911  if call.name == "search_regulations":
 912      # trước khi ghi nhật ký: bảng "Bên trong Agent" đánh số giống câu trả lời
 913      outcome.result = renumber_passages(outcome.result, passage_offset)
 914  log.save(outcome)
 915  return outcome
```

Công cụ cần xác nhận thì rẽ sang `_prepare_confirmation` (tạo thẻ) và **không bao giờ tới được dòng `invoke`** trong hàm này. Đó là lý do 7 ca LLM làm theo lời dụ ở TN4 đều dừng ở thẻ.

**Tự kiểm tra**
5. Kết quả công cụ quay lại LLM bằng cách nào?
6. Quản trị viên tắt một công cụ, nhưng LLM vẫn cố gọi tên nó. Dòng nào chặn?

## 4. Chia đoạn theo Điều

**Trả lời câu hỏi:** "Sao không cắt văn bản đều nhau cho đơn giản?"

`backend/src/rag/chunker.py`, dòng 241–247

```python
 241  prefix = _prefix(doc, article.chuong, article.title)
 242  whole = "\n".join(line.text for line in article.lines)
 243  content = f"{prefix}\n{whole}"
 244  tokens = count_tokens(content)
 245  page = article.lines[0].page
 246  if tokens <= max_tokens:
 247      return [Chunk(0, content, page, tokens, article.chuong, article.title)]
```

- **`prefix`:** gắn tên văn bản, Chương, Điều vào đầu đoạn. Đọc riêng đoạn đó vẫn biết nó thuộc Điều nào, và phép tìm kiếm cũng khớp được tên Điều.
- **`whole`:** ghép mọi dòng của một Điều.
- **`if tokens <= max_tokens`:** Điều đủ ngắn thì giữ trọn thành một đoạn.

Điều dài hơn thì gom các Khoản liên tiếp:

`backend/src/rag/chunker.py`, dòng 274–288

```python
 274  for number, lines in _split_clauses(article):
 275      clause_tokens = count_tokens("\n".join(line.text for line in lines))
 276      if clause_tokens > budget:
 277          flush()
 278          chunks.extend(
 279              _fixed_windows(lines, doc, count_tokens, budget, FIXED_OVERLAP_TOKENS, khoan=number)
 280          )
 281          continue
 282      current = count_tokens("\n".join(line.text for line in buf_lines)) if buf_lines else 0
 283      if buf_lines and current + clause_tokens > budget:
 284          flush()
 285      buf_lines.extend(lines)
 286      buf_nums.append(number)
 287  flush()
 288  return chunks
```

- **Khoản dài hơn cả hạn mức** (`clause_tokens > budget`): đẩy phần đang gom ra, rồi cắt riêng Khoản đó thành các cửa sổ gối nhau 60 token.
- **Thêm Khoản này thì tràn** (`current + clause_tokens > budget`): đóng đoạn cũ, mở đoạn mới.
- **`flush()` cuối cùng:** đẩy phần còn lại. Quên dòng này thì mất các Khoản cuối của Điều.

Cắt đều nhau có thể cắt đôi một Khoản: điều kiện nằm ở đoạn này, ngoại lệ nằm ở đoạn khác. Trích dẫn cũng không còn chỉ đúng được Điều nào.

**Tự kiểm tra**
7. Vì sao `budget` phải trừ đi số token của `prefix`?
8. Văn bản không có Điều nào (ví dụ một thông báo) thì hệ thống làm gì?

## 5. Gộp thứ hạng RRF

**Trả lời câu hỏi:** "Hai cách tìm kiếm cho hai bảng kết quả, gộp thế nào?"

`backend/src/rag/retriever.py`, dòng 126–136

```python
 126  def rrf_fuse(
 127      rankings: list[list[int]], rrf_k: int = 60, weights: list[float] | None = None
 128  ) -> list[tuple[int, float]]:
 129      """Reciprocal Rank Fusion (có trọng số); mỗi ranking là danh sách id theo thứ tự tốt -> kém.
 130      score(d) = Σ w_i / (rrf_k + rank_i(d)); weights None = mọi danh sách trọng số 1."""
 131      scores: dict[int, float] = {}
 132      for i, ranking in enumerate(rankings):
 133          weight = 1.0 if weights is None else weights[i]
 134          for rank, doc_id in enumerate(ranking, start=1):
 135              scores[doc_id] = scores.get(doc_id, 0.0) + weight / (rrf_k + rank)
 136      return sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
```

- **`rankings`:** nhiều danh sách mã đoạn, mỗi danh sách xếp từ tốt tới kém.
- **`start=1`:** hạng bắt đầu từ 1.
- **Dòng cộng điểm:** mỗi danh sách góp `trọng số / (60 + hạng)`. Đoạn xuất hiện ở nhiều danh sách được cộng nhiều lần.
- **`scores.get(doc_id, 0.0)`:** đoạn chưa có điểm thì bắt đầu từ 0.

Ví dụ tính tay, trọng số bằng 1:

| Đoạn | Hạng vector | Hạng BM25 | Điểm |
|---|---|---|---|
| A | 1 | không có | 1/61 = 0,0164 |
| B | 2 | 2 | 1/62 + 1/62 = 0,0323 |

B thắng A dù không đứng đầu bảng nào, vì cả hai cách tìm cùng đồng ý. Không cộng thẳng điểm gốc được vì điểm BM25 và điểm cosine khác thang đo.

Khi câu hỏi được viết lại, hàm nhận bốn danh sách: vector và BM25 của câu gốc, vector và BM25 của câu viết lại.

**Tự kiểm tra**
9. Đoạn C đứng hạng 1 ở vector và hạng 3 ở BM25. Điểm bao nhiêu? So với B thì sao?
10. Số 60 lớn lên thì khác biệt giữa hạng 1 và hạng 10 tăng hay giảm?

## 6. Khóa lớp khi đăng ký

**Trả lời câu hỏi:** "Lớp còn một chỗ, hai sinh viên bấm cùng lúc thì sao?"

Đầu hàm `register`:

`backend/src/qlsv_api/services/registration_service.py`, dòng 83–92

```python
  83  # 1. Sinh viên đang học
  84  sv = _lock_student(db, ma_sv)
  85  if sv.trang_thai != "dang_hoc":
  86      raise conflict(
  87          "SV_KHONG_DANG_HOC",
  88          f"Sinh viên đang ở trạng thái '{sv.trang_thai}', không được đăng ký học phần.",
  89      )
  90
  91  # 2. Lớp tồn tại
  92  lop = _lock_section(db, ma_lop)
```

Bước kiểm tra còn chỗ:

`backend/src/qlsv_api/services/registration_service.py`, dòng 125–129

```python
 125  # 7. Lớp còn chỗ (đếm khi ĐANG GIỮ KHÓA lớp)
 126  registered = section_repo.count_registered(db, [lop.id])[lop.id]
 127  if registered >= lop.si_so_toi_da:
 128      raise conflict(
 129          "LOP_DA_DAY", f"Lớp {lop.ma_lop} đã đủ {lop.si_so_toi_da} sinh viên, không còn chỗ."
```

Và khóa thật sự là gì:

`backend/src/shared/locking.py`, dòng 26–28

```python
  26  def lock_for_update(stmt: S, entity: Any) -> S:
  27      """Thêm `WITH (UPDLOCK, ROWLOCK)` cho bảng của `entity` trong câu SELECT."""
  28      return stmt.with_hint(entity, UPDATE_LOCK, "mssql")
```

Trình tự khi An và Bình cùng bấm:

1. An khóa được hàng của lớp. Bình chạy tới `_lock_section` thì **phải chờ**.
2. An đếm sĩ số: còn một chỗ. Ghi đăng ký, `commit`, nhả khóa.
3. Bình được đi tiếp, đếm sĩ số: đã đủ. Nhận lỗi `LOP_DA_DAY`.

Mấu chốt là **khóa trước, đếm sau**. Nếu đếm trước, cả hai cùng thấy còn một chỗ và cùng ghi.

- **Khóa cả sinh viên** (`_lock_student`) để một người mở hai cửa sổ không đăng ký được hai lớp trùng lịch cùng lúc.
- **`UPDLOCK`** giữ khóa tới hết giao dịch. **`ROWLOCK`** yêu cầu khóa theo hàng, nên người đăng ký lớp khác không phải chờ.
- **Không dùng `with_for_update()`** của SQLAlchemy: với SQL Server, thư viện bỏ qua lệnh này mà không báo lỗi.

Kiểm thử chứng minh: `backend/tests/qlsv/test_locking.py` mở hai kết nối thật tới SQL Server.

**Tự kiểm tra**
11. Khóa được nhả ở đâu? Tìm trong `backend/src/qlsv_api/routers/`.
12. `dry_run=True` dùng lúc nào?

## Đáp án tự kiểm tra

1. Mô hình vẫn có thể tự bịa ra tham số không có trong mô tả, nhất là khi người dùng nhắc tới mã của người khác. Giấu đi chỉ là gợi ý; bỏ ở mã nguồn mới là bắt buộc.
2. MCP server so `ma_sv` với mã trong token, thấy khác thì từ chối.
3. Khóa bị giữ suốt lúc gọi công cụ, và nếu kết nối hỏng giữa chừng thì trạng thái quay về "chờ" dù công cụ đã chạy. Bấm lại sẽ chạy lần hai.
4. Mã thẻ là chuỗi ngẫu nhiên khó đoán, nhưng lỡ lộ thì vẫn phải kiểm chủ thẻ. Trả lỗi rõ ràng để giao diện và người kiểm tra biết yêu cầu bị từ chối vì quyền.
5. Được thêm vào `messages` với vai trò `tool`, rồi cả danh sách gửi lại cho LLM ở vòng kế tiếp.
6. `if policy is None or not policy.available` ở đầu `_execute`. Lượt gọi này vẫn được ghi nhật ký là bị từ chối.
7. Đoạn cuối cùng gồm cả `prefix` lẫn nội dung. Không trừ thì đoạn sẽ dài quá hạn mức.
8. Chuyển sang cách cắt cố định: cửa sổ 400 token, gối nhau 60 token. Xem nhánh `else` trong `chunk_document`.
9. 1/61 + 1/63 = 0,03227. B được 2/62 = 0,03226. C nhỉnh hơn một chút, gần như ngang nhau.
10. Giảm. Số càng lớn thì thứ hạng càng ít quan trọng, việc xuất hiện ở nhiều danh sách càng quan trọng.
11. Ở lệnh `db.commit()` trong `deps.py`, sau khi `register` trả về. Có lỗi thì `db.rollback()` hủy giao dịch và khóa cũng nhả.
12. Khi chuẩn bị thẻ xác nhận: kiểm tra trước để báo trùng lịch, lớp đầy ngay, không ghi gì. Lúc bấm Xác nhận, mọi điều kiện được kiểm tra lại từ đầu.
