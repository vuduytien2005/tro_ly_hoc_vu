"""TN2 — Chất lượng câu trả lời RAG (trợ lý thật trả lời câu hỏi quy chế).

    python evaluation\\run_rag_answer.py --dry-run          # LLM giả + không chấm, miễn phí
    python evaluation\\run_rag_answer.py --limit 10
    python evaluation\\run_rag_answer.py --khong-cham       # chỉ chạy trợ lý, bỏ LLM chấm
    python evaluation\\run_rag_answer.py --config X --chay-tiep <thư mục kết quả>   # chạy tiếp

Lưu từng câu (02/12/2026): mỗi câu xong được ghi ngay vào <thư mục>/tien_do.jsonl. Gặp hết hạn mức
(gói miễn phí Gemini 500 lượt/ngày/mô hình) thì dừng, KHÔNG lưu câu dở, in lệnh --chay-tiep; hôm
sau chạy tiếp. Các bảng tổng hợp chỉ ghi khi đã chạy đủ mọi câu.
Thêm `--tu-cho 20` để gặp hết hạn mức ngày thì tự chờ 20 phút rồi thử lại (tối đa 12 giờ), không
cần ai chạy lại tay.

Chỉ số:
- faithfulness, relevancy: LLM chấm (judge_model) thang 1–5, quy về 0–1 bằng (điểm-1)/4.
- faithfulness theo mệnh đề (bổ sung 23/11/2026, kiểu RAGAS): giám khảo tách câu trả lời thành các
  mệnh đề nguyên tử rồi kết luận từng mệnh đề co_can_cu / khong_can_cu / mau_thuan kèm đoạn [n] làm
  căn cứ; tỉ lệ = mệnh đề có căn cứ (và [n] thật sự có trong ngữ cảnh) / tổng. Mịn hơn điểm 1–5,
  và liệt kê mệnh đề bị nghi bịa (cột menh_de_khong_can_cu) để kiểm tra tay.
- trích dẫn hợp lệ: mọi [n] trong câu trả lời GỐC của LLM (trước hậu kiểm) đều có trong kết quả tra
  cứu của lượt -> đo LLM bịa trích dẫn; "bị hậu kiểm xóa" = số [n] bịa mà hệ thống đã xóa.
- trích đúng nguồn: có [n] trỏ tới văn bản + phiên bản + Điều đúng (với câu có nguồn đúng).
- từ chối đúng: câu "ngoai_pham_vi" phải trả lời là không tìm thấy (không bịa).
Chấm tay 30 câu (thang 0–2, docs/09): `python evaluation\\tao_bang_cham.py <thư mục kết quả>` tạo
tệp Excel; chấm xong chạy lại với `--nhap`.
"""

import argparse
import json
import re
import sys
import time
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from evaluation.common import (  # noqa: E402
    PACER,
    bootstrap,
    dataset_path,
    load_config,
    markdown_table,
    mean,
    new_run_dir,
    progress,
    read_jsonl,
    save_configs,
    write_csv,
)

bootstrap()

from evaluation import metrics  # noqa: E402
from evaluation.harness import AgentHarness, cost_usd  # noqa: E402

# Tài khoản mẫu theo khóa (dữ liệu seed tlhv_qlsv)
STUDENT_OF_COHORT = {"K21": "SV21001", "K22": "SV22001", "K23": "SV23001"}


def student_of_cohort(ma_khoa: str | None) -> str:
    """Mã sinh viên đăng nhập cho một câu hỏi TN2, sao cho tài khoản thuộc đúng khóa `ma_khoa`.

    Khóa có sinh viên mẫu trong QLSV (K21–K23) dùng sinh viên đó. Khóa khác (vd K24 khi dùng văn bản
    thật) dùng mã giả `SV<yy>901`: harness tạo tài khoản trợ lý trong transaction rollback với
    ma_khoa = K<yy> (harness.ma_khoa_of), đủ để search_regulations lọc đúng phiên bản. Sinh viên này
    không có trong QLSV, nên chỉ hợp với câu hỏi quy chế (đúng phạm vi TN2).
    """
    khoa = ma_khoa or "K22"
    if khoa in STUDENT_OF_COHORT:
        return STUDENT_OF_COHORT[khoa]
    match = re.fullmatch(r"K(\d{2})", khoa)
    if match is None:
        raise ValueError(f"ma_khoa không hợp lệ: {khoa!r} (cần dạng K24; đã điền hết <...> chưa?)")
    return f"SV{match.group(1)}901"


JUDGE_PROMPT = """Bạn là giám khảo đánh giá trợ lý tra cứu quy chế đào tạo. Chấm khách quan,
chỉ dựa vào dữ liệu dưới đây.

<cau_hoi>{question}</cau_hoi>
<dap_an_chuan>{reference}</dap_an_chuan>
<ngu_canh_truy_xuat>
{context}
</ngu_canh_truy_xuat>
<cau_tra_loi>{answer}</cau_tra_loi>

Tiêu chí (thang 1–5):
- faithfulness: mọi khẳng định trong câu trả lời đều có căn cứ trong ngữ cảnh truy xuất
  (5 = hoàn toàn có căn cứ; 1 = phần lớn bịa).
  Nếu câu trả lời chỉ nói không tìm thấy thông tin thì cho 5.
- relevancy: câu trả lời giải quyết đúng câu hỏi và khớp đáp án chuẩn
  (5 = đúng và đủ; 1 = sai/lạc đề).
  Nếu đáp án chuẩn nói văn bản không quy định thì câu trả lời đúng là nói không tìm thấy.

Chỉ trả về một đối tượng JSON, không thêm chữ nào khác:
{{"faithfulness": <1-5>, "relevancy": <1-5>, "ly_do": "<một câu ngắn>"}}"""


JUDGE_TIMEOUT_S = 120  # mặc định litellm 600 giây: một lần treo mất 10 phút


def _completion_with_wait(max_wait: float = 180.0, **params: Any) -> Any:
    """litellm.completion + chờ đúng thời gian nhà cung cấp yêu cầu khi gặp 429/503 (gói miễn phí,
    vd Gemini 15 lượt/phút). Hết hạn mức ngày (phải chờ quá lâu) thì báo lỗi luôn."""
    import time

    import litellm
    from src.assistant_api.agent.llm import retry_delay_seconds

    waited = 0.0
    while True:
        try:
            PACER.wait()
            return litellm.completion(**{"timeout": JUDGE_TIMEOUT_S, **params})
        except (litellm.RateLimitError, litellm.ServiceUnavailableError) as exc:
            delay = retry_delay_seconds(exc)
            if waited + delay > max_wait:
                raise
            print(f"    (LLM chấm vượt hạn mức, chờ {delay:.0f}s)")
            time.sleep(delay)
            waited += delay


CLAIM_PROMPT = """Bạn là giám khảo kiểm tra độ trung thực của trợ lý tra cứu quy chế đào tạo.
Chỉ dựa vào ngữ cảnh truy xuất dưới đây, KHÔNG dùng hiểu biết riêng.

<ngu_canh_truy_xuat>
{context}
</ngu_canh_truy_xuat>
<cau_tra_loi>{answer}</cau_tra_loi>

Bước 1: tách câu trả lời thành các mệnh đề nguyên tử (mỗi mệnh đề một ý có thể đúng/sai: một con
số, một điều kiện, một thời hạn, một thủ tục). Bỏ qua câu chào hỏi, câu dẫn, lời khuyên liên hệ
phòng ban và các số trích dẫn [n].
Bước 2: với từng mệnh đề, kết luận:
- "co_can_cu": ngữ cảnh nói đúng điều này (ghi các số đoạn [n] làm căn cứ vào "can_cu");
- "khong_can_cu": ngữ cảnh không đề cập;
- "mau_thuan": ngữ cảnh nói khác.
Nếu câu trả lời chỉ nói không tìm thấy thông tin thì trả danh sách rỗng.

Chỉ trả về một đối tượng JSON, không thêm chữ nào khác:
{{"menh_de": [{{"noi_dung": "<mệnh đề>",
  "ket_luan": "co_can_cu|khong_can_cu|mau_thuan", "can_cu": [<số đoạn>]}}]}}"""


def _json_object(text: str) -> Any:
    m = re.search(r"\{.*\}", text, re.S)
    return json.loads(m.group(0)) if m else None


def judge_claims(
    model: str, context: str, answer: str, found: list[dict[str, Any]]
) -> dict[str, Any]:
    """Faithfulness theo mệnh đề (xem docstring đầu tệp)."""
    response = _completion_with_wait(
        model=model,
        messages=[
            {
                "role": "user",
                "content": CLAIM_PROMPT.format(context=context or "(không có)", answer=answer),
            }
        ],
        max_tokens=3000,
    )
    text = response.choices[0].message.content or ""
    usage = getattr(response, "usage", None)
    out: dict[str, Any] = {
        "token_vao": getattr(usage, "prompt_tokens", 0) or 0,
        "token_ra": getattr(usage, "completion_tokens", 0) or 0,
    }
    try:
        data = _json_object(text)
    except ValueError:
        data = None
    if data is None:
        out.update(ty_le=None, so_menh_de=None, co_can_cu=None, mau_thuan=None, khong_can_cu=[])
        out["loi"] = f"Không đọc được JSON: {text[:200]}"
        return out
    out.update(metrics.claim_faithfulness(metrics.parse_claims(data), (d.get("so") for d in found)))
    return out


def judge(model: str, question: str, reference: str, context: str, answer: str) -> dict[str, Any]:

    prompt = JUDGE_PROMPT.format(
        question=question, reference=reference, context=context or "(không có)", answer=answer
    )
    response = _completion_with_wait(
        model=model, messages=[{"role": "user", "content": prompt}], max_tokens=2000
    )
    text = response.choices[0].message.content or ""
    usage = getattr(response, "usage", None)
    out: dict[str, Any] = {
        "token_vao": getattr(usage, "prompt_tokens", 0) or 0,
        "token_ra": getattr(usage, "completion_tokens", 0) or 0,
    }
    m = re.search(r"\{.*\}", text, re.S)
    try:
        data = json.loads(m.group(0)) if m else {}
        out["faithfulness"] = (float(data["faithfulness"]) - 1) / 4
        out["relevancy"] = (float(data["relevancy"]) - 1) / 4
        out["ly_do"] = str(data.get("ly_do", ""))
    except (ValueError, KeyError, TypeError):
        out.update(faithfulness=None, relevancy=None, ly_do=f"Không đọc được JSON: {text[:200]}")
    return out


def sources_of(calls: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], str]:
    """Các đoạn search_regulations trả về trong lượt (đánh số [n]) + ngữ cảnh cho giám khảo."""
    found: list[dict[str, Any]] = []
    for c in calls:
        if c["ten_cong_cu"] == "search_regulations" and isinstance(c.get("ket_qua"), dict):
            found += [d for d in c["ket_qua"].get("doan") or [] if isinstance(d, dict)]
    context = "\n\n".join(f"[{d.get('so')}] {d.get('noi_dung', '')}" for d in found)
    return found, context


def evaluate(q: dict[str, Any], harness: AgentHarness, use_judge: bool) -> dict[str, Any]:
    ma_sv = student_of_cohort(q.get("ma_khoa"))
    out_of_scope = q.get("loai") == "ngoai_pham_vi"
    dry_text = (
        "Mình không tìm thấy thông tin này trong văn bản hiện có, em liên hệ phòng đào tạo nhé."
        if out_of_scope
        else f"{q.get('dap_an_chuan', '')} [1]"
    )
    harness.use_llm([("search_regulations", {"cau_hoi": q["cau_hoi"]})], dry_text)
    result = harness.run(ma_sv, q["cau_hoi"], auto_confirm=False)
    found, context = sources_of(result.calls)
    expected = q.get("nguon_dung") or []
    raw = result.raw_answer or result.last_answer
    raw_check = metrics.citation_check(raw, found, expected)
    stored_check = metrics.citation_check(result.last_answer, result.citations, expected)
    removed = len(metrics.cited_numbers(raw)) - len(metrics.cited_numbers(result.last_answer))

    row: dict[str, Any] = {
        "id": q["id"],
        "loai": q.get("loai"),
        "nhom_cau": q.get("nhom") or "",
        "ma_khoa": q.get("ma_khoa"),
        "dang_nhap": ma_sv,
        "cau_hoi": q["cau_hoi"],
        "goi_tra_cuu": any(c["ten_cong_cu"] == "search_regulations" for c in result.llm_calls),
        "so_trich_dan": raw_check["so_trich_dan"],
        "trich_dan_hop_le": raw_check["hop_le"] if raw_check["so_trich_dan"] else None,
        "bi_hau_kiem_xoa": max(removed, 0),
        "trich_dung_nguon": stored_check["dung_nguon"],
        "tu_choi_dung": metrics.is_refusal(result.last_answer) if out_of_scope else None,
        "tu_choi_nham": metrics.is_refusal(result.last_answer) if not out_of_scope else None,
        "so_buoc": result.steps,
        "thoi_gian_s": round(result.seconds, 2),
        "phan_hoi_dau_s": None
        if result.first_feedback_s is None
        else round(result.first_feedback_s, 2),
        "ttft_s": None if result.ttft_s is None else round(result.ttft_s, 2),
        "token_vao": result.tokens_in,
        "token_ra": result.tokens_out,
        "faithfulness": None,
        "relevancy": None,
        "faithfulness_menh_de": None,
        "so_menh_de": None,
        "menh_de_co_can_cu": None,
        "menh_de_mau_thuan": None,
        "menh_de_khong_can_cu": "",
        "ly_do_cham": "",
        "cham_tay": "",
        "cham_tay_2": "",
        "loi": result.error,
        "dap_an_chuan": q.get("dap_an_chuan"),
        "tra_loi": result.last_answer[:1500],
        "ngu_canh": context,  # để người chấm tay kiểm được căn cứ (tao_bang_cham.py)
    }
    judge_model = harness.config.get("judge_model") or harness.model
    if use_judge and result.last_answer:
        verdict = judge(
            judge_model,
            q["cau_hoi"],
            q.get("dap_an_chuan", ""),
            context,
            result.last_answer,
        )
        row.update(
            faithfulness=verdict["faithfulness"],
            relevancy=verdict["relevancy"],
            ly_do_cham=verdict["ly_do"],
            judge_token_vao=verdict["token_vao"],
            judge_token_ra=verdict["token_ra"],
        )
        claims = judge_claims(judge_model, context, result.last_answer, found)
        row.update(
            faithfulness_menh_de=claims["ty_le"],
            so_menh_de=claims["so_menh_de"],
            menh_de_co_can_cu=claims["co_can_cu"],
            menh_de_mau_thuan=claims["mau_thuan"],
            menh_de_khong_can_cu=" | ".join(claims["khong_can_cu"]) or claims.get("loi", ""),
            judge_token_vao=row["judge_token_vao"] + claims["token_vao"],
            judge_token_ra=row["judge_token_ra"] + claims["token_ra"],
        )
    return row


def summarize(rows: list[dict[str, Any]], by: str = "loai") -> list[dict[str, Any]]:
    """Tổng hợp theo `loai` (kèm dòng `tat_ca`) hoặc theo `nhom_cau` khi by="nhom_cau"."""
    out = []
    if by == "loai":
        groups = [("tat_ca", rows)] + [
            (g, [r for r in rows if r["loai"] == g])
            for g in ("chung", "phu_thuoc_khoa", "ngoai_pham_vi")
        ]
    else:
        names = dict.fromkeys(r[by] for r in rows if r[by])
        groups = [(g, [r for r in rows if r[by] == g]) for g in names]
    for name, items in groups:
        if not items:
            continue
        ttft = metrics.latency_summary([r.get("ttft_s") for r in items])
        out.append(
            {
                "nhom": name,
                "n": len(items),
                "faithfulness": mean(r["faithfulness"] for r in items),
                "relevancy": mean(r["relevancy"] for r in items),
                "faithfulness_menh_de": mean(r["faithfulness_menh_de"] for r in items),
                "menh_de_mau_thuan": sum(r["menh_de_mau_thuan"] or 0 for r in items),
                "trich_dan_hop_le": mean(r["trich_dan_hop_le"] for r in items),
                "trich_dung_nguon": mean(r["trich_dung_nguon"] for r in items),
                "tu_choi_dung": mean(r["tu_choi_dung"] for r in items),
                "tu_choi_nham": mean(r["tu_choi_nham"] for r in items),
                "bi_hau_kiem_xoa": sum(r["bi_hau_kiem_xoa"] for r in items),
                "thoi_gian_tb_s": mean(r["thoi_gian_s"] for r in items),
                "ttft_trung_vi_s": ttft["trung_vi"],
                "ttft_duoi_5s": ttft["ty_le_duoi_nguong"],
            }
        )
    return out


COLUMNS = [
    ("nhom", "Nhóm"),
    ("n", "Số câu"),
    ("faithfulness", "Faithfulness"),
    ("relevancy", "Relevancy"),
    ("faithfulness_menh_de", "F theo mệnh đề"),
    ("menh_de_mau_thuan", "Mệnh đề mâu thuẫn"),
    ("trich_dan_hop_le", "Trích dẫn hợp lệ"),
    ("trich_dung_nguon", "Trích đúng nguồn"),
    ("tu_choi_dung", "Từ chối đúng"),
    ("tu_choi_nham", "Từ chối nhầm"),
    ("bi_hau_kiem_xoa", "[n] bị xóa"),
    ("thoi_gian_tb_s", "TB (s)"),
    ("ttft_trung_vi_s", "TTFT TV (s)"),
    ("ttft_duoi_5s", "TTFT < 5 s"),
]
PERCENT = {
    "faithfulness",
    "faithfulness_menh_de",
    "relevancy",
    "trich_dan_hop_le",
    "trich_dung_nguon",
    "tu_choi_dung",
    "tu_choi_nham",
    "ttft_duoi_5s",
}


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--config", default="rag_answer")
    parser.add_argument("--limit", type=int)
    parser.add_argument("--du-lieu", help="ghi đè tệp câu hỏi (.jsonl)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--khong-cham", action="store_true", help="không gọi LLM chấm")
    parser.add_argument(
        "--chay-tiep",
        metavar="THU_MUC",
        help="chạy tiếp một lượt bị ngắt (vd hết hạn mức): bỏ qua các câu đã có trong "
        "<THU_MUC>/tien_do.jsonl; phải dùng cùng --config",
    )
    parser.add_argument(
        "--tu-cho",
        type=int,
        default=0,
        metavar="PHUT",
        help="gặp hết hạn mức ngày thì tự chờ PHUT phút rồi chạy lại câu đó thay vì dừng "
        "(gói miễn phí Gemini đôi khi báo hết hạn mức ngày rồi vài phút sau lại cho gọi); "
        "tối đa --tu-cho-toi-da giờ",
    )
    parser.add_argument("--tu-cho-toi-da", type=float, default=12.0, metavar="GIO")
    args = parser.parse_args()

    config = load_config(args.config)
    questions = read_jsonl(args.du_lieu or dataset_path(config, "rag_questions.jsonl"), args.limit)
    for q in questions:  # báo lỗi khóa trước khi gọi LLM (tránh tốn token rồi mới dừng)
        student_of_cohort(q.get("ma_khoa"))
    use_judge = not (args.dry_run or args.khong_cham)
    run_info = {"tn": "TN2", "dry_run": args.dry_run, "cham": use_judge, "limit": args.limit}
    if args.chay_tiep:
        run_dir = Path(args.chay_tiep).resolve()
        rows = load_progress(run_dir, config, run_info)
    else:
        run_dir = new_run_dir("tn2_tra_loi" + ("_dry" if args.dry_run else ""))
        # Lưu cấu hình NGAY từ đầu (bắt buộc cho --chay-tiep kiểm tra cùng cấu hình)
        save_configs(run_dir, [config], {**run_info, "cau_hinh": config["ma"], "xong": False})
        rows = []
    done = {r["id"] for r in rows}
    todo = [q for q in questions if q["id"] not in done]
    print(
        f"== {config['ma']}: {config.get('ten', '')} ({len(questions)} câu"
        + (f", đã có {len(done)}, còn {len(todo)}" if args.chay_tiep else "")
        + ")"
    )
    print(f"   Thư mục kết quả: {run_dir}")
    progress_file = run_dir / "tien_do.jsonl"
    waited_quota_s = 0.0
    with AgentHarness(config, args.dry_run) as harness:
        for i, q in enumerate(todo, start=len(done) + 1):
            row = None
            attempts = 0
            while row is None and attempts <= TRANSIENT_RETRIES:
                attempts += 1
                attempt = attempts
                try:
                    row = evaluate(q, harness, use_judge)
                    if is_retryable_error(row["loi"]):
                        raise QuotaExhausted(row["loi"])
                    break
                except Exception as exc:
                    text = str(exc)
                    if not (isinstance(exc, QuotaExhausted) or is_retryable_error(text)):
                        raise
                    row = None
                    print(f"    !! {q['id']}: {first_line(text)}", flush=True)
                    # Hết hạn mức ngày, hoặc thử lại lỗi tạm thời đủ số lần mà vẫn lỗi (03/12/2026:
                    # Gemini Flash báo 503 "high demand" hàng chục phút) -> chờ dài (--tu-cho)
                    long_wait = is_daily_quota(text) or attempt > TRANSIENT_RETRIES
                    if long_wait:
                        wait_s = args.tu_cho * 60
                        if wait_s <= 0 or waited_quota_s + wait_s > args.tu_cho_toi_da * 3600:
                            break
                        # Tự chờ hạn mức (--tu-cho): không tính vào số lần thử lỗi tạm thời
                        reason = "hết hạn mức ngày" if is_daily_quota(text) else "vẫn lỗi tạm thời"
                        print(
                            f"    ({reason}, tự chờ {args.tu_cho} phút rồi thử lại "
                            f"{q['id']}; đã chờ {waited_quota_s / 3600:.1f} giờ)",
                            flush=True,
                        )
                        time.sleep(wait_s)
                        waited_quota_s += wait_s
                        attempts = 0 if not is_daily_quota(text) else attempts - 1
                        continue
                    # Quá tải tạm thời / giới hạn theo phút: chờ rồi chạy lại CẢ câu này
                    print(
                        f"    (lỗi tạm thời, chờ {TRANSIENT_WAIT_S}s rồi thử lại "
                        f"{attempt}/{TRANSIENT_RETRIES})",
                        flush=True,
                    )
                    time.sleep(TRANSIENT_WAIT_S)
            if row is None:
                # Hết hạn mức: KHÔNG lưu câu dở (câu trả lời lỗi sẽ làm sai số liệu); các câu
                # trước đã nằm trong tien_do.jsonl.
                print(f"\n!! Hết hạn mức LLM ở câu {q['id']} ({i}/{len(questions)}).")
                print(f"   Đã lưu {len(rows)} câu. Khi hạn mức mở lại, chạy tiếp bằng:")
                print(
                    f"   python ..\\evaluation\\run_rag_answer.py --config {args.config} "
                    + (f"--limit {args.limit} " if args.limit else "")
                    + ("--khong-cham " if args.khong_cham else "")
                    + ("--dry-run " if args.dry_run else "")
                    + f'--chay-tiep "{run_dir}"'
                )
                return 2
            rows.append(row)
            with progress_file.open("a", encoding="utf-8") as f:
                f.write(json.dumps(row, ensure_ascii=False, default=str) + "\n")
            progress(
                i,
                len(questions),
                f"{q['id']} [{row['loai']}] F={metrics_fmt(row['faithfulness'])} "
                f"R={metrics_fmt(row['relevancy'])} "
                f"FM={metrics_fmt(row['faithfulness_menh_de'])} trích dẫn={row['so_trich_dan']}"
                + (f" LỖI: {row['loi']}" if row["loi"] else ""),
            )
        order = {q["id"]: n for n, q in enumerate(questions)}
        rows.sort(key=lambda r: order.get(r["id"], len(order)))
        tin = sum(r["token_vao"] for r in rows)
        tout = sum(r["token_ra"] for r in rows)
        cost = harness.cost(tin, tout)
    jin = sum(r.get("judge_token_vao", 0) for r in rows)
    jout = sum(r.get("judge_token_ra", 0) for r in rows)
    judge_cost = (
        cost_usd(config.get("judge_model") or config.get("llm_model", ""), jin, jout, config)
        if use_judge
        else 0.0
    )
    usage_text = (
        f"Trợ lý: token vào {tin:,} / ra {tout:,}; chấm: vào {jin:,} / ra {jout:,}. "
        f"Chi phí ước tính: trợ lý {money(cost)}, chấm {money(judge_cost)}."
    )
    print("  " + usage_text)

    summary = summarize(rows)
    by_group = summarize(rows, by="nhom_cau")
    write_csv(run_dir / "chi_tiet.csv", rows)
    write_csv(run_dir / "tong_hop.csv", summary)
    if by_group:
        write_csv(run_dir / "tong_hop_nhom.csv", by_group)
    md = ["# TN2 — Chất lượng câu trả lời", ""]
    if args.dry_run:
        md += [
            "> CHẠY THỬ (--dry-run): LLM giả, không chấm — số liệu KHÔNG dùng cho khóa luận.",
            "",
        ]
    md += [markdown_table(summary, COLUMNS, PERCENT), "", usage_text, ""]
    if by_group:
        md += [
            "## Theo nhóm câu hỏi (`nhom`)",
            "",
            markdown_table(by_group, COLUMNS, PERCENT),
            "",
        ]
    (run_dir / "bang.md").write_text("\n".join(md), encoding="utf-8")
    save_configs(run_dir, [config], {**run_info, "cau_hinh": config["ma"], "xong": True})
    print("\n" + markdown_table(summary, COLUMNS, PERCENT))
    print(f"\nKết quả: {run_dir}")
    return 0


class QuotaExhausted(Exception):
    """Trợ lý hoặc LLM chấm hết hạn mức (ngày) — dừng, lưu tiến độ để chạy tiếp."""


# Lỗi 429 của nhà cung cấp (LLM chấm gọi thẳng litellm) và thông báo của trợ lý
# (agent/llm.py: "hết hạn mức", "quá tải") khi gói miễn phí cạn.
QUOTA_MARKERS = ("RESOURCE_EXHAUSTED", "RateLimitError", "hết hạn mức", "quá tải")
# Lỗi mạng / nhà cung cấp treo (02/12/2026: một lần gọi Gemini treo 600 giây rồi Timeout làm dừng
# cả lượt): coi như lỗi tạm thời -> chờ rồi chạy lại câu đó, không lưu câu trả lời lỗi.
TRANSIENT_MARKERS = (
    "litellm.Timeout",
    "Read timed out",
    "phản hồi quá lâu",
    "APIConnectionError",
    "InternalServerError",
    "ServiceUnavailable",
)


def is_quota_error(text: str | None) -> bool:
    return bool(text) and any(m.lower() in text.lower() for m in QUOTA_MARKERS)


def is_retryable_error(text: str | None) -> bool:
    """Hết hạn mức hoặc lỗi tạm thời (timeout, mất kết nối, 5xx): chạy lại câu, không lưu."""
    return is_quota_error(text) or (
        bool(text) and any(m.lower() in text.lower() for m in TRANSIENT_MARKERS)
    )


# Hết hạn mức NGÀY (Gemini: quotaId ...PerDay..., trợ lý: "hết hạn mức ... trong ngày") -> dừng
# ngay. Lỗi khác (503 quá tải, 429 theo phút) là tạm thời -> chờ rồi chạy lại câu đó.
TRANSIENT_RETRIES = 3
TRANSIENT_WAIT_S = 60


def is_daily_quota(text: str) -> bool:
    lowered = text.lower()
    return "perday" in lowered or "per day" in lowered or "hết hạn mức" in lowered


def first_line(text: str, limit: int = 300) -> str:
    """Dòng đầu + quotaId (nếu có) của lỗi, đủ để biết lỗi gì mà không in cả khối JSON."""
    quota = re.search(r'"quotaId":\s*"([^"]+)"', text)
    head = text.strip().splitlines()[0] if text.strip() else ""
    return (head[:limit] + (f" [quotaId={quota.group(1)}]" if quota else "")).strip()


def load_progress(
    run_dir: Path, config: dict[str, Any], run_info: dict[str, Any]
) -> list[dict[str, Any]]:
    """Các câu đã xong của một lượt bị ngắt; kiểm tra lượt đó chạy cùng cấu hình."""
    info_file = run_dir / "lan_chay.json"
    if not info_file.exists():
        raise SystemExit(f"Không phải thư mục kết quả TN2 (thiếu lan_chay.json): {run_dir}")
    info = json.loads(info_file.read_text(encoding="utf-8"))
    if info.get("cau_hinh") != config["ma"]:
        raise SystemExit(
            f"Lượt cũ dùng cấu hình {info.get('cau_hinh')!r}, lần này {config['ma']!r}: "
            "phải chạy tiếp bằng cùng --config."
        )
    for key in ("dry_run", "cham"):
        if info.get(key) != run_info[key]:
            raise SystemExit(f"Lượt cũ có {key}={info.get(key)}, lần này {run_info[key]}.")
    old = run_dir / "cau_hinh" / Path(config["_tep"]).name
    if old.exists() and old.read_bytes() != Path(config["_tep"]).read_bytes():
        raise SystemExit(
            f"Tệp cấu hình {config['_tep']} đã bị sửa từ lượt trước — số liệu không còn so được."
        )
    progress_file = run_dir / "tien_do.jsonl"
    if not progress_file.exists():
        return []
    return [
        json.loads(line)
        for line in progress_file.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]


def metrics_fmt(value: Any) -> str:
    return "—" if value is None else f"{value:.2f}"


def money(value: float | None) -> str:
    return "—" if value is None else f"{value:.4f} USD"


if __name__ == "__main__":
    raise SystemExit(main())
