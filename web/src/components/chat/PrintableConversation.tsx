import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { formatDateTime } from '../../lib/format'
import { printableMessages, shortExcerpt, sourceLine } from '../../lib/printConversation'
import type { Message, User } from '../../lib/types'

/**
 * Bản in hội thoại: chỉ hiện khi in (`hidden print:block`), giao diện chat thì ẩn khi in.
 * Gồm tiêu đề, sinh viên, thời điểm in; từng lượt hỏi/đáp kèm giờ; nguồn Điều/Khoản + trích đoạn
 * ngay dưới câu trả lời; lời nhắc đối chiếu văn bản gốc ở cuối.
 */
export function PrintableConversation({
  title,
  user,
  messages,
  printedAt,
}: {
  title: string | undefined
  user: User | null
  messages: Message[]
  printedAt: Date
}) {
  const items = printableMessages(messages)
  return (
    <article className="hidden text-[12pt] leading-relaxed text-black print:block">
      <header className="mb-4 border-b border-slate-400 pb-3">
        <p className="text-[10pt] uppercase tracking-wide text-slate-600">
          Trợ lý học vụ — bản lưu hội thoại
        </p>
        <h1 className="text-[16pt] font-bold">{title || 'Cuộc trò chuyện'}</h1>
        <p className="text-[10pt] text-slate-700">
          {user && (
            <>
              Sinh viên: {user.ho_ten}
              {user.ma_sv && ` (${user.ma_sv})`}
              {user.ma_khoa && ` · Khóa ${user.ma_khoa}`} ·{' '}
            </>
          )}
          In lúc {formatDateTime(printedAt.toISOString())}
        </p>
      </header>

      {items.map((m) => (
        <section key={m.id} className="mb-4 break-inside-avoid-page">
          <p className="text-[10pt] font-semibold text-slate-700">
            {m.vai_tro === 'user' ? 'Sinh viên hỏi' : 'Trợ lý trả lời'} ·{' '}
            <span className="font-normal">{formatDateTime(m.created_at)}</span>
          </p>
          {m.vai_tro === 'user' ? (
            <p className="whitespace-pre-wrap">{m.noi_dung}</p>
          ) : (
            <div className="prose-chat text-black">
              <Markdown remarkPlugins={[remarkGfm]}>{m.noi_dung}</Markdown>
            </div>
          )}
          {m.vai_tro === 'assistant' && !!m.trich_dan?.length && (
            <div className="mt-2 border-l-2 border-slate-400 pl-3 text-[10pt]">
              <p className="font-semibold">Nguồn tham khảo</p>
              <ol className="list-none space-y-1">
                {m.trich_dan.map((c) => (
                  <li key={c.so}>
                    [{c.so}] {sourceLine(c)}
                    {shortExcerpt(c.trich_doan) && (
                      <span className="block italic text-slate-700">
                        “{shortExcerpt(c.trich_doan)}”
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      ))}

      <footer className="mt-6 border-t border-slate-400 pt-2 text-[9pt] text-slate-600">
        Câu trả lời do trợ lý AI tạo từ văn bản quy chế của trường và chỉ mang tính tham khảo. Khi
        làm thủ tục, hãy đối chiếu văn bản gốc hoặc hỏi phòng chức năng.
      </footer>
    </article>
  )
}
