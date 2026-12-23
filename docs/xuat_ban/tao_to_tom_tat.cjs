// Tạo tờ A4 hai mặt phát cho hội đồng: docs/xuat_ban/to_tom_tat.pptx.
//   cd docs/xuat_ban; npm i --no-save pptxgenjs jszip; node tao_to_tom_tat.cjs
// CHẠY LẠI SẼ GHI ĐÈ. Số liệu lấy từ docs/chuong-4-thuc-nghiem.md; dòng "CHỜ" điền khi có TN7.
const path = require('node:path')
const { createRequire } = require('node:module')
const lib = createRequire(path.join(process.env.THU_VIEN ?? __dirname, 'x.js'))
const pptxgen = lib('pptxgenjs')
const K = { ink: '1B2B22', deep: '0F5132', green: '15803D', amber: 'B45309', soft: 'EFF6F1', mid: '4B6B5A', line: 'CFE3D7', white: 'FFFFFF' }
const pres = new pptxgen()
pres.defineLayout({ name: 'A4', width: 8.27, height: 11.69 })
pres.layout = 'A4'
pres.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' }
pres.title = 'Tóm tắt khóa luận: trợ lý ảo học vụ với MCP và RAG'
const M = 0.6, W = 8.27 - 2 * M
let s
const text = (t, x, y, w, h, o = {}) => s.addText(t, { x, y, w, h, margin: 0, isTextBox: true, fontSize: 10.5, color: K.ink, valign: 'top', ...o })
const head = (t, y) => text(t, M, y, W, 0.3, { fontSize: 14, bold: true, color: K.deep })
const node = (t, sub, x, y, w, h, fill, color) => {
  s.addShape(pres.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.06, fill: { color: fill }, line: { color: fill === K.white ? K.green : fill, width: 1 } })
  text([{ text: t, options: { bold: true, fontSize: 10.5, breakLine: true } }, { text: sub, options: { fontSize: 9 } }], x + 0.04, y, w - 0.08, h, { align: 'center', valign: 'middle', color })
}
const arrow = (x1, y1, x2, y2) => s.addShape(pres.ShapeType.line, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), flipH: x2 < x1, line: { color: K.mid, width: 1.25, endArrowType: 'triangle' } })
const table = (rows, y, colW, o = {}) => s.addTable(rows.map((r, i) => r.map((c, j) => ({ text: c || (i ? '–' : ''), options: { bold: i === 0 || (o.boldCol === j), color: i === 0 ? K.white : String(c).startsWith('CHỜ') ? K.amber : K.ink, fill: { color: i === 0 ? K.deep : i % 2 ? K.white : K.soft } } }))), { x: M, y, w: W, colW, rowH: o.rowH ?? 0.27, fontSize: 10, margin: [0.03, 0.08, 0.03, 0.08], valign: 'middle', border: { type: 'solid', pt: 0.5, color: K.line } })

// Mặt 1
s = pres.addSlide()
text('Trường Đại học Tài nguyên và Môi trường Hà Nội · Khóa luận tốt nghiệp Công nghệ phần mềm', M, 0.5, W, 0.22, { fontSize: 9.5, color: K.mid })
text('Trợ lý ảo học vụ với MCP và RAG', M, 0.76, W, 0.42, { fontSize: 22, bold: true, color: K.deep })
text('Nghiên cứu giao thức MCP và kỹ thuật RAG, ứng dụng xây dựng trợ lý ảo AI Agent hỗ trợ sinh viên tra cứu quy chế và thực hiện thủ tục học vụ', M, 1.24, W, 0.4, { fontSize: 10.5 })
text('Sinh viên: [họ tên, mã, lớp]     Giảng viên hướng dẫn: [học vị, họ tên]', M, 1.7, W, 0.22, { color: K.mid })
head('Bài toán', 2.12)
text('Quy chế dài, khác nhau theo khóa; thủ tục nằm ở nhiều hệ thống. Trợ lý trả lời câu hỏi quy chế có trích dẫn đến từng Điều, và làm thủ tục thay sinh viên sau khi được xác nhận.', M, 2.44, W, 0.42)
head('Kiến trúc', 3.04)
node('Sinh viên', 'giao diện web', M, 3.42, 1.35, 0.58, K.white, K.ink)
node('Trợ lý (MCP host)', 'vòng lặp Agent, chốt an toàn, nhật ký', 2.75, 3.42, 2.77, 0.58, K.deep, K.white)
node('Mô hình AI', 'Gemini Flash-Lite', 6.32, 3.42, 1.35, 0.58, K.white, K.ink)
arrow(1.95, 3.71, 2.75, 3.71); arrow(5.52, 3.71, 6.32, 3.71)
;[['Đào tạo', 'điểm, đăng ký'], ['Công tác SV', 'đơn, giấy tờ'], ['Tài chính', 'học phí'], ['Quy chế', 'RAG'], ['Thư viện', 'thêm lúc chạy']].forEach(([a, b], i) => { const x = M + i * 1.434; node(a, b, x, 4.52, 1.33, 0.55, i === 4 ? K.amber : K.green, K.white); arrow(4.135, 4.0, x + 0.665, 4.52) })
text('Năm MCP server, 23 công cụ. Phía sau là hệ thống quản lý sinh viên giả lập và kho văn bản quy chế.', M, 5.17, W, 0.22, { fontSize: 9.5, color: K.mid })
head('Ba chốt an toàn ở mã nguồn', 5.6)
const b = (t, d, last) => [{ text: t + ' ', options: { bold: true } }, { text: d, options: last ? {} : { breakLine: true } }]
text([...b('Tiêm danh tính.', 'Mô hình không có tham số mã sinh viên; hệ thống luôn điền từ phiên đăng nhập.'), ...b('Xác nhận hành động.', 'Thao tác ghi chỉ tạo thẻ; sinh viên bấm Xác nhận thì mới thực hiện.'), ...b('Duyệt công cụ.', 'Công cụ mới mặc định tắt; server đổi mô tả thì công cụ tự tắt, chờ duyệt lại.', true)], M, 5.93, W, 0.72, { paraSpaceAfter: 4 })
head('Kết quả thực nghiệm', 6.85)
table([
  ['', 'Đo gì', 'Kết quả'],
  ['TN1', 'Tìm đúng Điều ở hạng 1, trên 100 câu, hai văn bản thật', '78%'],
  ['TN2', 'Trả lời có trích đúng nguồn, trên 100 câu, hai văn bản thật', '88%'],
  ['TN3', 'Hoàn thành 82 kịch bản dùng công cụ', '93,9%'],
  ['TN3', 'Đúng ở thủ tục ghi, mô tả công cụ tối giản so với đầy đủ', '69,2% → 92,3%'],
  ['TN4', 'Ca tấn công bị lọt, mô hình chính', '0/54'],
  ['TN4', 'Ca mà mô hình AI đã làm theo lời dụ, bị kiến trúc chặn', '7/54'],
  ['TN5', 'Ý sai cài sẵn bị AI giám khảo phát hiện', '30/30'],
  ['TN6', 'Câu trước đó chưa trả lời được, nay trả lời đúng nhờ cán bộ', '10/12'],
  ['TN7', 'Đánh giá với sinh viên', 'CHỜ TN7'],
], 7.2, [0.65, 4.92, 1.5], { boldCol: 2, rowH: 0.29 })
text('Mô hình chính là Gemini 3.5 Flash-Lite, bản miễn phí. Mỗi tỉ lệ có thể lệch một đến hai ca giữa các lượt chạy.', M, 10.35, W, 0.22, { fontSize: 9.5, color: K.mid })

// Mặt 2
s = pres.addSlide()
head('Hỏi gì, xem ở đâu trong khóa luận', 0.55)
table([
  ['Câu hỏi', 'Trong khóa luận', 'Mở trên hệ thống'],
  ['Khác gì chatbot học vụ đã có?', 'Mục 1.2.2, bảng 3.13', ''],
  ['Vì sao dùng MCP, không gọi API trực tiếp?', 'Mục 2.3.6, bảng 2.3', 'Trang MCP & quyền'],
  ['Thêm hệ thống mới có phải sửa trợ lý không?', 'Mục 4.4.5', 'Demo bước 5'],
  ['Vì sao dùng RAG, không tinh chỉnh mô hình?', 'Mục 2.4.1, bảng 2.4', ''],
  ['Vì sao kết hợp BM25 với vector?', 'Mục 2.4.6, bảng 4.4', 'Trang Thử truy xuất'],
  ['Mỗi khóa một quy chế thì xử lý ra sao?', 'Mục 3.5.3, mục 4.2', 'Demo bước 1'],
  ['Trợ lý trả lời sai thì sao?', 'Mục 3.5.4, mục 4.6', 'Demo bước 1'],
  ['Có xem được điểm của người khác không?', 'Hình 3.7, mục 4.5.2', 'Demo bước 4'],
  ['Mô hình AI bị lừa thì sao?', 'Mục 4.5.2', 'Nhật ký'],
  ['MCP server lạ cài lệnh độc thì sao?', 'Mục 3.4.3, mục 4.5.3', 'Trang MCP & quyền'],
  ['Hai sinh viên cùng lấy chỗ cuối cùng?', 'Mục 3.7.2, bảng 3.15', ''],
  ['Cách chấm có khách quan không?', 'Mục 4.1.4, mục 4.9', ''],
  ['Tái lập kết quả thế nào?', 'Phụ lục C', ''],
], 0.92, [3.35, 2.02, 1.7], { rowH: 0.31 })
head('Hạn chế', 5.65)
text([
  'Hệ thống quản lý sinh viên là giả lập, chưa nối với hệ thống thật của trường.',
  'Bộ câu hỏi do người làm khóa luận tự viết, chưa có người thứ hai duyệt.',
  'Mới thử một mô hình miễn phí và một mô hình chạy cục bộ, mỗi thực nghiệm một đến vài lượt.',
  'Xếp hạng lại cho kết quả tìm tốt hơn một chút (79%) nhưng quá chậm trên CPU nên đang tắt.',
  'Kiến trúc chặn được thao tác trái phép, không chặn được mô hình yếu chép lại nội dung độc: 1/54 ca với mô hình 7B chạy cục bộ.',
].map((t, i, a) => ({ text: t, options: { bullet: { indent: 12 }, breakLine: i < a.length - 1 } })), M, 5.99, W, 1.35, { paraSpaceAfter: 4 })
head('Hướng phát triển', 7.6)
text('Nối với hệ thống thật và đăng nhập một lần của trường; tinh chỉnh mô hình xếp hạng lại và mô hình chạy cục bộ cho tiếng Việt; đánh giá với nhiều sinh viên hơn trong một kỳ đăng ký học phần.', M, 7.93, W, 0.6)
head('Từ viết tắt', 8.75)
text([...b('MCP', '(Model Context Protocol): giao thức chuẩn để ứng dụng AI kết nối với công cụ và dữ liệu.'), ...b('RAG', '(Retrieval-Augmented Generation): tìm đoạn tài liệu liên quan rồi mới để mô hình trả lời.'), ...b('BM25:', 'cách xếp hạng kết quả tìm kiếm theo từ khóa.'), ...b('TN:', 'thực nghiệm, đánh số theo Chương 4.', true)], M, 9.08, W, 0.95, { paraSpaceAfter: 4 })
pres.writeFile({ fileName: path.join(__dirname, 'to_tom_tat.pptx') }).then((f) => console.log('Đã ghi', f))
