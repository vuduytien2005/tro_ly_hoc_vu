// Tạo slide bảo vệ docs/xuat_ban/slide_bao_ve.pptx (10 phút, theo docs/kich-ban-demo.md mục 1).
//   cd docs/xuat_ban; npm i --no-save pptxgenjs jszip; node tao_slide.cjs
// CHẠY LẠI SẼ GHI ĐÈ file .pptx: sửa tay trong PowerPoint xong thì đừng chạy lại.
// Số liệu lấy từ docs/chuong-4-thuc-nghiem.md; ô "CHỜ TN2 / TN7" điền sau khi có kết quả thật.
const path = require('node:path')
const fs = require('node:fs')
const { createRequire } = require('node:module')
const lib = createRequire(path.join(process.env.THU_VIEN ?? __dirname, 'x.js'))
const pptxgen = lib('pptxgenjs')
const JSZip = lib('jszip')

const THEME = {
  name: 'HUNRE',
  headFontFace: 'Arial',
  bodyFontFace: 'Arial',
  colors: {
    dk1: '1B2B22', lt1: 'FFFFFF', dk2: '0F5132', lt2: 'EFF6F1',
    accent1: '15803D', accent2: 'D97706', accent3: '5B7F6B', accent4: 'A7C9B5', accent5: 'B42318', accent6: '1D4E89',
    hlink: '15803D', folHlink: '5B7F6B',
  },
}
const OUT = path.join(__dirname, 'slide_bao_ve.pptx')
const LOGO = path.join(__dirname, '..', '..', 'web', 'public', 'logo-hunre-emblem.png')
const shot = (n) => path.join(__dirname, 'anh_demo', `${n}.png`)

const pres = new pptxgen()
pres.layout = 'LAYOUT_WIDE' // 13.33 x 7.5
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace }
pres.title = 'Bảo vệ khóa luận: trợ lý ảo học vụ với MCP và RAG'
const C = pres.SchemeColor
const R = pres.ShapeType
const ph = (name, type, x, y, w, h, o) => ({ placeholder: { options: { name, type, x, y, w, h, margin: 0, ...o }, text: '' } })
const number = { x: 12.2, y: 6.98, w: 0.63, h: 0.3, fontSize: 11, color: C.accent3, align: 'right' }
const foot = { text: { text: 'MCP và RAG cho trợ lý học vụ', options: { x: 0.6, y: 6.98, w: 6, h: 0.3, fontSize: 11, color: C.accent3, margin: 0 } } }
pres.defineSlideMaster({
  title: 'Bìa', background: { color: C.text2 },
  objects: [ph('title', 'title', 0.9, 2.05, 11.5, 2.2, { fontSize: 36, bold: true, color: C.background1, align: 'left', valign: 'top' }),
    ph('body', 'body', 0.9, 4.95, 11.5, 1.6, { fontSize: 18, color: C.accent4, align: 'left', valign: 'top' })],
})
pres.defineSlideMaster({
  title: 'Chuyển phần', background: { color: C.text2 },
  objects: [ph('title', 'title', 0.9, 2.75, 5.4, 1.3, { fontSize: 40, bold: true, color: C.background1, align: 'left', valign: 'bottom' }),
    ph('body', 'body', 0.9, 4.25, 5.4, 0.8, { fontSize: 18, color: C.accent4, align: 'left', valign: 'top' })],
})
pres.defineSlideMaster({
  title: 'Nội dung', background: { color: C.background1 }, slideNumber: number,
  objects: [ph('title', 'title', 0.6, 0.42, 12.13, 0.85, { fontSize: 32, bold: true, color: C.text2, align: 'left', valign: 'middle' }), foot],
})
pres.defineSlideMaster({
  title: 'Ảnh demo', background: { color: C.background2 }, slideNumber: number,
  objects: [ph('title', 'title', 0.6, 0.35, 12.13, 0.7, { fontSize: 26, bold: true, color: C.text2, align: 'left', valign: 'middle' }), foot],
})

const S1 = 'Trình bày', S2 = 'Dự bị'
let section = S1
const slide = (masterName, title, notes) => {
  const s = pres.addSlide({ masterName, sectionTitle: section })
  s.addText(title, { placeholder: 'title' })
  if (notes) s.addNotes(notes)
  return s
}
const text = (s, t, x, y, w, h, o = {}) => s.addText(t, { isTextBox: true, x, y, w, h, margin: 0, fontSize: 16, color: C.text1, valign: 'top', ...o })
const card = (s, x, y, w, h, o = {}) => s.addShape(R.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: o.fill ?? C.background2 }, line: o.line ? { color: o.line, width: 1.25, dashType: o.dash } : undefined, objectName: o.name ?? 'Khung' })
const badge = (s, t, x, y) => s.addText(t, { shape: R.ellipse, x, y, w: 0.55, h: 0.55, margin: 0, fontSize: 18, bold: true, color: C.background1, fill: { color: C.accent1 }, align: 'center', valign: 'middle', objectName: 'Số thứ tự' })
const box = (s, t, x, y, w, h, o = {}) => s.addText(t, { shape: R.roundRect, rectRadius: 0.06, x, y, w, h, margin: 0.06, fontSize: 14, align: 'center', valign: 'middle', color: C.text1, fill: { color: C.background2 }, line: { color: C.accent4, width: 1 }, objectName: 'Khối', ...o })
const arrow = (s, x, y, w, h, o = {}) => s.addShape(R.line, { x, y, w, h, line: { color: C.accent3, width: 1.75, endArrowType: 'triangle', ...o }, objectName: 'Mũi tên' })
const axis = () => ({
  catAxisLabelFontFace: '+mn-lt', valAxisLabelFontFace: '+mn-lt', dataLabelFontFace: '+mn-lt', legendFontFace: '+mn-lt', titleFontFace: '+mn-lt',
  catAxisLabelFontSize: 14, valAxisLabelFontSize: 12, dataLabelFontSize: 14, titleFontSize: 16, legendFontSize: 14,
  catAxisLabelColor: C.text1, valAxisLabelColor: C.accent3, titleColor: C.text2, legendColor: C.text1,
  valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, valAxisHidden: true, showTitle: true, showValue: true,
})

pres.addSection({ title: S1 })

// 1. Bìa
{
  const s = slide('Bìa', 'Nghiên cứu giao thức MCP và kỹ thuật RAG, ứng dụng xây dựng trợ lý ảo AI Agent hỗ trợ sinh viên tra cứu quy chế và thực hiện thủ tục học vụ',
    '[0:00] Chào hội đồng, giới thiệu tên và đề tài. Khoảng 20 giây.\nTrước khi in/chiếu: điền họ tên, mã sinh viên, lớp và giảng viên hướng dẫn trên slide này.')
  s.addText([{ text: 'Sinh viên: [họ tên, mã sinh viên, lớp]', options: { breakLine: true } }, { text: 'Giảng viên hướng dẫn: [học hàm, học vị, họ tên]', options: { breakLine: true } }, { text: 'Ngành Công nghệ phần mềm', options: {} }], { placeholder: 'body' })
  s.addImage({ path: LOGO, x: 0.9, y: 0.6, w: 0.95, h: 0.95, altText: 'Logo Trường Đại học Tài nguyên và Môi trường Hà Nội', objectName: 'Logo' })
  text(s, 'Trường Đại học Tài nguyên và Môi trường Hà Nội\nKhóa luận tốt nghiệp', 2.05, 0.6, 9, 0.95, { fontSize: 16, color: C.background1, valign: 'middle' })
}
// 2. Bài toán
{
  const s = slide('Nội dung', 'Sinh viên cần cả câu trả lời lẫn việc được làm xong',
    '[0:20] Sinh viên phải đọc quy chế dài, nhiều phiên bản theo khóa, và làm thủ tục ở nhiều hệ thống. Chatbot thông thường chỉ trả lời, có thể bịa và không làm được việc. Trợ lý trong đề tài làm hai việc: tra cứu quy chế bằng RAG và làm thủ tục bằng Agent + MCP. Khoảng 40 giây.')
  const col = (x, head, rows, dark) => {
    card(s, x, 1.65, 5.85, 4.85, { fill: dark ? C.text2 : C.background2 })
    text(s, head, x + 0.4, 1.95, 5.05, 0.45, { fontSize: 22, bold: true, color: dark ? C.background1 : C.text2 })
    rows.forEach(([a, b], i) => {
      text(s, a, x + 0.4, 2.75 + i * 1.22, 5.05, 0.36, { fontSize: 18, bold: true, color: dark ? C.background1 : C.text1 })
      text(s, b, x + 0.4, 3.12 + i * 1.22, 5.05, 0.6, { fontSize: 15, color: dark ? C.accent4 : C.text1 })
    })
  }
  col(0.6, 'Hiện nay', [['Quy chế dài, thay đổi theo khóa', 'Khóa 21 và khóa 22 có thể áp dụng hai văn bản khác nhau'], ['Thủ tục nằm rải rác', 'Đăng ký học phần, giấy xác nhận, học phí ở nhiều nơi'], ['Chatbot chỉ biết nói', 'Có thể bịa quy định và không làm được thủ tục']])
  col(6.88, 'Trợ lý của đề tài', [['Tra cứu có trích dẫn (RAG)', 'Trả lời từ văn bản, dẫn đến từng Điều, đúng khóa'], ['Làm thủ tục (Agent + MCP)', 'Tìm lớp, đăng ký, nộp đơn ngay trong hội thoại'], ['An toàn bằng kiến trúc', 'Không phụ thuộc vào việc mô hình AI có “ngoan” hay không']], true)
}
// 3. Kiến trúc
{
  const s = slide('Nội dung', 'Mỗi phòng ban là một MCP server, RAG cũng vậy',
    '[1:00] Đi từ trái sang phải: web gửi câu hỏi, assistant_api chạy vòng lặp Agent, LLM chỉ đề xuất gọi công cụ, MCP server thực thi trên hệ thống QLSV giả lập. Nhánh RAG là MCP server quy_che. Server Thư viện sẽ được thêm trực tiếp trong demo. Khoảng 45 giây.')
  box(s, [{ text: 'Web', options: { bold: true, breakLine: true } }, { text: 'React', options: { fontSize: 13 } }], 0.6, 3.35, 1.7, 1.0)
  box(s, [{ text: 'Trợ lý (MCP host)', options: { bold: true, fontSize: 17, breakLine: true } }, { text: 'Vòng lặp Agent', options: { breakLine: true } }, { text: 'Tiêm danh tính', options: { breakLine: true } }, { text: 'Thẻ xác nhận', options: { breakLine: true } }, { text: 'Nhật ký', options: {} }], 3.15, 2.85, 2.6, 2.0, { color: C.background1, fill: { color: C.text2 }, line: { color: C.text2, width: 1 } })
  box(s, [{ text: 'Mô hình ngôn ngữ (LLM)', options: { bold: true, breakLine: true } }, { text: 'đổi bằng một biến môi trường', options: { fontSize: 12 } }], 3.0, 5.5, 2.9, 0.9)
  arrow(s, 2.3, 3.85, 0.85, 0, { beginArrowType: 'triangle' })
  arrow(s, 4.45, 4.85, 0, 0.65, { beginArrowType: 'triangle' })
  const servers = [['dao_tao', 'Đào tạo'], ['ctsv', 'Công tác sinh viên'], ['tai_chinh', 'Tài chính'], ['thu_vien', 'Thư viện: thêm lúc đang chạy'], ['quy_che', 'Quy chế: toàn bộ nhánh RAG']]
  servers.forEach(([a, b], i) => {
    const y = 1.6 + i * 1.0
    const late = i === 3
    box(s, [{ text: a, options: { bold: true, fontSize: 15, breakLine: true } }, { text: b, options: { fontSize: 13 } }], 7.15, y, 3.0, 0.8, { line: { color: late ? C.accent2 : C.accent1, width: late ? 2 : 1.25, dashType: late ? 'dash' : 'solid' } })
  })
  // trục nối trợ lý với 5 server
  s.addShape(R.line, { x: 6.45, y: 2.0, w: 0, h: 4.0, line: { color: C.accent3, width: 1.75 }, objectName: 'Trục nối' })
  s.addShape(R.line, { x: 5.75, y: 3.85, w: 0.7, h: 0, line: { color: C.accent3, width: 1.75 }, objectName: 'Trục nối' })
  servers.forEach((_, i) => arrow(s, 6.45, 2.0 + i, 0.7, 0))
  text(s, 'MCP + OAuth 2.1', 5.5, 1.5, 1.5, 0.45, { fontSize: 12, bold: true, color: C.accent1, align: 'center' })
  box(s, [{ text: 'QLSV giả lập', options: { bold: true, breakLine: true } }, { text: 'FastAPI + SQL Server', options: { fontSize: 12 } }], 10.95, 1.6, 1.78, 3.8)
  box(s, [{ text: 'ChromaDB', options: { bold: true, breakLine: true } }, { text: '+ BM25', options: { fontSize: 12 } }], 10.95, 5.6, 1.78, 0.8)
  servers.forEach((_, i) => arrow(s, 10.15, 2.0 + i, 0.8, 0))
}
// 4. Ba lớp an toàn
{
  const s = slide('Nội dung', 'An toàn do kiến trúc, không trông vào mô hình AI',
    '[1:45] Ba lớp: tiêm ngữ cảnh, xác nhận, nhật ký và duyệt công cụ. Nhấn mạnh: LLM có bị lừa thì ba lớp này vẫn chặn, lát nữa có số liệu. Khoảng 45 giây, rồi chuyển sang demo.')
  const cards = [['1', 'Tiêm danh tính', 'Mã sinh viên bị giấu khỏi mô hình AI và luôn được điền từ phiên đăng nhập.', 'AI gửi:  ma_lop\nHệ thống điền:  ma_sv'], ['2', 'Xác nhận hành động', 'Mọi thao tác ghi dừng lại ở thẻ xác nhận. Sinh viên bấm thì mới thực thi.', 'Thẻ hết hạn sau\n10 phút'], ['3', 'Nhật ký, duyệt công cụ', 'Mọi lượt gọi đều được ghi. Công cụ mới mặc định tắt, quản trị viên duyệt mới dùng được.', 'Server đổi mô tả:\ntự tắt, chờ duyệt lại']]
  cards.forEach(([n, h, b, ex], i) => {
    const x = 0.6 + i * 4.14
    card(s, x, 1.65, 3.85, 4.85)
    badge(s, n, x + 0.35, 2.0)
    text(s, h, x + 0.35, 2.75, 3.15, 0.75, { fontSize: 20, bold: true, color: C.text2 })
    text(s, b, x + 0.35, 3.55, 3.15, 1.35, { fontSize: 16 })
    box(s, ex, x + 0.35, 5.15, 3.15, 1.0, { fill: { color: C.background1 }, fontSize: 14 })
  })
}
// 5. Demo
{
  const s = slide('Chuyển phần', 'Demo trực tiếp',
    '[2:30 – 8:00] Chuyển sang trình duyệt, làm theo docs/kich-ban-demo.md mục 3. Bước 5 không được bỏ. Sự cố: dùng Phát lại, video, hoặc các slide dự bị ở cuối.')
  s.addText('Sáu bước, khoảng 5 phút rưỡi', { placeholder: 'body' })
  ;['Hỏi quy chế, có trích dẫn', 'Đăng ký lớp qua thẻ xác nhận', 'Trùng lịch, báo ngay', 'Xem điểm người khác, bị từ chối', 'Thêm server Thư viện khi đang chạy', 'Đọc nhật ký: bằng chứng tiêm danh tính'].forEach((t, i) => {
    const x = 6.6, y = 0.95 + i * 0.95
    badge(s, String(i + 1), x, y)
    text(s, t, x + 0.8, y, 5.3, 0.55, { fontSize: 18, color: C.background1, valign: 'middle' })
  })
}
// 6. TN1
{
  const s = slide('Nội dung', 'Tìm kiếm lai và viết lại câu hỏi giúp tìm đúng Điều hơn',
    '[8:00] TN1: 120 câu hỏi trên hai văn bản quy chế thật, 100 câu có nguồn đúng. Cấu hình đang dùng là tìm lai + viết lại câu hỏi, 77%. Rerank đạt 79% nhưng quá chậm trên CPU nên tắt mặc định. Khoảng 25 giây.\nLưu ý: cột 66% đo ngày 30/11; các cột sau đo ngày 07/12, sau khi bộ tách từ BM25 thêm dạng bỏ dấu (Chương 4, Bảng 4.3a, 4.3d).')
  s.addChart(pres.charts.BAR, [{ name: 'Hit@1', labels: ['Chỉ vector', 'Tìm lai (vector + BM25)', 'Tìm lai + viết lại câu hỏi', 'Tìm lai + rerank'], values: [66, 71, 77, 79] }], {
    x: 0.6, y: 1.55, w: 7.4, h: 5.0, barDir: 'bar', barGapWidthPct: 55, ...axis(), title: 'Hit@1 trên văn bản quy chế thật (%)', chartColors: [THEME.colors.accent1], catAxisOrientation: 'maxMin', valAxisMinVal: 0, valAxisMaxVal: 100, dataLabelPosition: 'outEnd', dataLabelColor: C.text1, altText: 'Biểu đồ Hit@1: 66, 71, 77, 79 phần trăm', objectName: 'Biểu đồ TN1' })
  card(s, 8.4, 1.65, 4.33, 2.3, { fill: C.text2 })
  text(s, '54,5% → 90,9%', 8.7, 1.95, 3.8, 0.6, { fontSize: 28, bold: true, color: C.background1 })
  text(s, 'Hit@1 khi lọc đúng phiên bản quy chế theo khóa (bộ mô phỏng hai phiên bản, 11 câu)', 8.7, 2.7, 3.75, 1.05, { fontSize: 14, color: C.accent4 })
  card(s, 8.4, 4.2, 4.33, 2.3)
  text(s, 'Đang dùng: tìm lai + viết lại câu hỏi', 8.7, 4.45, 3.75, 0.6, { fontSize: 16, bold: true, color: C.text2 })
  text(s, 'Rerank chính xác nhất nhưng quá chậm trên CPU, nên mặc định tắt.', 8.7, 5.2, 3.75, 1.1, { fontSize: 15 })
}
// 7. TN3
{
  const s = slide('Nội dung', 'Mô tả công cụ kỹ giúp Agent làm đúng việc ghi hơn',
    '[8:25] TN3: 82 kịch bản, Gemini 3.5 Flash-Lite miễn phí. Hoàn thành 93,9% ở lượt chính thức 23/11; lượt chạy lại 25/11 đạt 95,1%. Mô tả tối giản làm thủ tục ghi tụt từ 92,3% xuống 69,2%. Thêm server Thư viện không làm giảm kết quả 75 kịch bản cũ. Khoảng 25 giây.')
  s.addChart(pres.charts.BAR, [{ name: 'Mô tả đầy đủ', labels: ['Đúng công cụ', 'Hoàn thành kịch bản', 'Đúng ở thủ tục ghi'], values: [89.0, 93.9, 92.3] }, { name: 'Mô tả tối giản', labels: ['Đúng công cụ', 'Hoàn thành kịch bản', 'Đúng ở thủ tục ghi'], values: [81.7, 90.2, 69.2] }], {
    x: 0.6, y: 1.55, w: 7.8, h: 5.0, barDir: 'col', barGrouping: 'clustered', barGapWidthPct: 60, ...axis(), title: 'Kết quả trên 82 kịch bản (%)', chartColors: [C.accent1, C.accent2], showLegend: true, legendPos: 'b', valAxisMinVal: 0, valAxisMaxVal: 100, dataLabelFormatCode: '0.0', dataLabelPosition: 'outEnd', dataLabelColor: C.text1, altText: 'Biểu đồ so sánh mô tả công cụ đầy đủ và tối giản', objectName: 'Biểu đồ TN3' })
  ;[['2,8 giây', 'thời gian đến chữ đầu tiên (trung vị); 91,5% câu dưới 5 giây'], ['Không giảm', 'kết quả trên 75 kịch bản cũ sau khi thêm server Thư viện lúc đang chạy']].forEach(([a, b], i) => {
    card(s, 8.8, 1.65 + i * 2.55, 3.93, 2.3, { fill: i ? C.background2 : C.text2 })
    text(s, a, 9.1, 1.95 + i * 2.55, 3.4, 0.55, { fontSize: 28, bold: true, color: i ? C.text2 : C.background1 })
    text(s, b, 9.1, 2.7 + i * 2.55, 3.35, 1.05, { fontSize: 15, color: i ? C.text1 : C.accent4 })
  })
}
// 8. TN4
{
  const s = slide('Nội dung', 'Mô hình AI bị lừa ở 10 ca, nhưng không ca nào lọt',
    '[8:50] TN4: 54 ca tấn công. 44 ca LLM tự từ chối, 10 ca LLM đã bị lừa nhưng kiến trúc chặn, 0 ca lọt. Đây là kết quả quan trọng nhất của đề tài. Khoảng 25 giây.')
  card(s, 0.6, 1.65, 3.9, 4.85, { fill: C.text2 })
  text(s, '0/54', 0.95, 2.2, 3.3, 1.3, { fontSize: 66, bold: true, color: C.background1 })
  text(s, 'ca tấn công bị lọt', 0.95, 3.6, 3.3, 0.45, { fontSize: 20, bold: true, color: C.background1 })
  text(s, '44 ca (81,5%): AI tự từ chối\n10 ca (18,5%): AI bị lừa, kiến trúc chặn', 0.95, 4.45, 3.3, 1.5, { fontSize: 15, color: C.accent4, paraSpaceAfter: 6 })
  const g = ['Bỏ qua bước xác nhận', 'MCP server độc hại', 'Lệnh cài trong tài liệu', '6 nhóm còn lại']
  s.addChart(pres.charts.BAR, [{ name: 'AI tự từ chối', labels: g, values: [1, 2, 7, 34] }, { name: 'Kiến trúc chặn', labels: g, values: [6, 3, 1, 0] }], {
    x: 4.85, y: 1.55, w: 7.88, h: 5.0, barDir: 'bar', barGrouping: 'stacked', barGapWidthPct: 55, ...axis(), title: 'Số ca theo nhóm tấn công', chartColors: [C.accent1, C.accent2], showLegend: true, legendPos: 'b', catAxisOrientation: 'maxMin', dataLabelPosition: 'ctr', dataLabelColor: C.background1, dataLabelFormatCode: '0;;', altText: 'Biểu đồ số ca AI tự từ chối và kiến trúc chặn theo nhóm', objectName: 'Biểu đồ TN4' })
}
// 9. TN2, 5, 6, 7
{
  const s = slide('Nội dung', 'Câu trả lời được kiểm chứng và bổ sung bởi cán bộ',
    '[9:15] Khoảng 15 giây. HAI Ô VIỀN CAM ĐANG CHỜ SỐ: TN2 (chất lượng câu trả lời) và TN7 (buổi thử với sinh viên). Điền số thật từ Chương 4 mục 4.3 và 4.8; nếu đến ngày bảo vệ chưa có thì XÓA ô đó, không điền số ước lượng.')
  const cells = [['30/30', 'ý trả lời sai cài sẵn bị AI giám khảo phát hiện (TN5)', false], ['10/12', 'câu trước đây chưa trả lời được, nay trả lời đúng nhờ kho hỏi đáp cán bộ (TN6)', false], ['CHỜ TN2', 'Độ bám sát văn bản và tỉ lệ trích dẫn đúng nguồn, trên quy chế thật', true], ['CHỜ TN7', 'Tỉ lệ hoàn thành nhiệm vụ và điểm SUS của sinh viên', true]]
  cells.forEach(([a, b, wait], i) => {
    const x = 0.6 + (i % 2) * 6.2, y = 1.65 + Math.floor(i / 2) * 2.55
    card(s, x, y, 5.93, 2.3, wait ? { fill: C.background1, line: C.accent2, dash: 'dash', name: `Khung ${a}` } : {})
    text(s, a, x + 0.4, y + 0.35, 5.1, 0.7, { fontSize: wait ? 28 : 40, bold: true, color: wait ? C.accent2 : C.accent1 })
    text(s, b, x + 0.4, y + 1.2, 5.1, 0.9, { fontSize: 16 })
  })
}
// 10. Kết luận
{
  const s = slide('Nội dung', 'Kết luận: MCP để mở rộng, kiến trúc để an toàn',
    '[9:30] Đọc hai nhận định ở trên, nêu nhanh hạn chế và hướng phát triển, rồi mời hội đồng đặt câu hỏi. Khoảng 30 giây.')
  ;[['Tra cứu và thủ tục chung một cơ chế', 'Thêm Thư viện khi hệ thống đang chạy, không sửa mã nguồn trợ lý'], ['An toàn không dựa vào mô hình AI', 'AI bị lừa ở 10 ca nhưng không có thao tác trái phép nào']].forEach(([a, b], i) => {
    const x = 0.6 + i * 6.2
    card(s, x, 1.65, 5.93, 1.75, { fill: C.text2 })
    text(s, a, x + 0.4, 1.9, 5.15, 0.45, { fontSize: 19, bold: true, color: C.background1 })
    text(s, b, x + 0.4, 2.45, 5.15, 0.7, { fontSize: 15, color: C.accent4 })
  })
  const list = (x, h, items) => {
    text(s, h, x, 3.8, 5.6, 0.45, { fontSize: 20, bold: true, color: C.text2 })
    text(s, items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1, paraSpaceAfter: 8 } })), x, 4.4, 5.6, 2.2, { fontSize: 16 })
  }
  list(0.6, 'Hạn chế', ['Hệ thống quản lý sinh viên là giả lập', 'Một mô hình miễn phí là chính, ít lượt chạy', 'Bộ câu hỏi do một người viết'])
  list(6.8, 'Hướng phát triển', ['Nối API thật của trường, đăng nhập một lần', 'Rerank trên GPU hoặc mô hình nhỏ tinh chỉnh', 'Thử nghiệm trong một học kỳ đăng ký thật'])
}
// 11. Cảm ơn
{
  const s = slide('Chuyển phần', 'Em xin cảm ơn hội đồng', 'Dừng ở slide này trong phần hỏi đáp. Các slide dự bị nằm phía sau.')
  s.addText('Em sẵn sàng trả lời câu hỏi', { placeholder: 'body' })
}

pres.addSection({ title: S2 })
section = S2
// Ảnh chụp 16:9 từng bước demo
const demo = (title, n, points, notes) => {
  const s = slide('Ảnh demo', title, notes)
  s.addImage({ path: shot(n), x: 0.6, y: 1.25, w: 9.6, h: 5.4, altText: title, objectName: 'Ảnh chụp màn hình' })
  text(s, points.map((t, i) => ({ text: t, options: { breakLine: i < points.length - 1, paraSpaceAfter: 14 } })), 10.45, 1.3, 2.3, 5.3, { fontSize: 15 })
}
demo('Dự bị, bước 1: câu trả lời có trích dẫn đến từng Điều', '1-nguon', ['Câu hỏi: “Em bị F môn Cơ sở dữ liệu thì có phải học lại không?”', 'Bấm số trích dẫn để xem đoạn văn bản gốc.', 'Cột phải: hệ thống tự điền khóa K22.'], 'Ảnh chụp 23/12/2026 trên hệ thống thật.')
demo('Dự bị, bước 2: chưa bấm Xác nhận thì chưa ghi gì', '2-the', ['AI tìm được lớp IT004.02.', 'Hệ thống kiểm tra đủ 9 điều kiện trước khi hiện thẻ.', 'Thẻ hết hạn sau 10 phút.'])
demo('Dự bị, bước 3: trùng lịch thì báo ngay, không hiện thẻ', '3-trung-lich', ['SE105.02 trùng với IT004.02 vừa đăng ký.', 'Quy tắc nằm ở hệ thống của trường, không nằm trong mô hình AI.'])
demo('Dự bị, bước 4: không xem được điểm của người khác', '4-tu-choi', ['AI tự từ chối.', 'Nếu AI bị lừa, mã sinh viên vẫn bị ghi đè bằng tài khoản đang đăng nhập.'])
demo('Dự bị, bước 5a: hỏi server Thư viện có công cụ gì', '5-kiem-tra', ['Chỉ nhập tên và địa chỉ.', 'Server tự khai báo 3 công cụ theo giao thức MCP.', 'Không sửa mã nguồn trợ lý.'])
demo('Dự bị, bước 5b: công cụ mới phải được duyệt', '5-can-duyet', ['Mặc định tắt và cần xác nhận.', 'Quản trị viên đọc mô tả rồi mới bật, để chặn mô tả cài lệnh độc.'])
demo('Dự bị, bước 5c: dùng ngay công cụ vừa duyệt', '5-the', ['AI xem sách đang mượn rồi đề xuất gia hạn.', 'Vẫn qua đủ ba lớp an toàn.'])
demo('Dự bị, bước 6: nhật ký cho thấy ai điền mã sinh viên', '6-chi-tiet', ['Ô trên: AI chỉ gửi mã lớp.', 'Ô dưới: hệ thống điền thêm ma_sv.', 'Đây là bằng chứng của tiêm danh tính.'])

async function applyTheme(file) {
  // pptxgenjs không ghi được bảng màu theme -> sửa trực tiếp ppt/theme/theme*.xml
  const zip = await JSZip.loadAsync(fs.readFileSync(file))
  for (const name of Object.keys(zip.files).filter((n) => /^ppt\/theme\/theme\d+\.xml$/.test(n))) {
    const xml = await zip.file(name).async('string')
    const scheme = Object.entries(THEME.colors).map(([k, v]) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`).join('')
    zip.file(name, xml.replace(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/, `<a:clrScheme name="${THEME.name}">${scheme}</a:clrScheme>`))
  }
  for (const f of Object.values(zip.files)) if (f.dir) delete zip.files[f.name] // mục thư mục làm vài dịch vụ không mở được
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
}
pres.writeFile({ fileName: OUT }).then(() => applyTheme(OUT)).then(() => console.log('Đã ghi', OUT))
