// Tạo poster A3 dọc docs/xuat_ban/poster.pptx (một trang tóm tắt đề tài).
//   cd docs/xuat_ban; npm i --no-save pptxgenjs jszip; node tao_poster.cjs
// CHẠY LẠI SẼ GHI ĐÈ. Số liệu lấy từ docs/chuong-4-thuc-nghiem.md; hai ô "CHỜ" điền khi có TN2, TN7.
const path = require('node:path')
const { createRequire } = require('node:module')
const lib = createRequire(path.join(process.env.THU_VIEN ?? __dirname, 'x.js'))
const pptxgen = lib('pptxgenjs')
const K = { ink: '1B2B22', deep: '0F5132', green: '15803D', amber: 'B45309', soft: 'EFF6F1', mid: '4B6B5A', pale: 'CFE3D7', white: 'FFFFFF' }
const pres = new pptxgen()
pres.defineLayout({ name: 'A3', width: 11.69, height: 16.54 })
pres.layout = 'A3'
pres.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' }
pres.title = 'Poster: trợ lý ảo học vụ với MCP và RAG'
const s = pres.addSlide()
s.background = { color: K.white }
const M = 0.6, W = 11.69 - 2 * M
const text = (t, x, y, w, h, o = {}) => s.addText(t, { x, y, w, h, margin: 0, isTextBox: true, fontSize: 14, color: K.ink, valign: 'top', ...o })
const box = (x, y, w, h, fill, o = {}) => s.addShape(pres.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { color: o.line ?? fill, width: o.line ? 1.5 : 0, dashType: o.dash ?? 'solid' }, objectName: o.name })
const head = (t, y) => text(t, M, y, W, 0.42, { fontSize: 22, bold: true, color: K.deep })
const arrow = (x1, y1, x2, y2) => s.addShape(pres.ShapeType.line, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), flipH: x2 < x1, line: { color: K.mid, width: 1.75, endArrowType: 'triangle' } })

// Đầu trang
s.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 11.69, h: 2.75, fill: { color: K.deep }, line: { color: K.deep, width: 0 } })
s.addImage({ path: path.join(__dirname, '..', '..', 'web', 'public', 'logo-hunre-emblem.png'), x: M, y: 0.5, w: 1.25, h: 1.25, altText: 'Logo trường' })
text('Trường Đại học Tài nguyên và Môi trường Hà Nội · Khóa luận tốt nghiệp Công nghệ phần mềm', 2.15, 0.48, 8.9, 0.3, { fontSize: 13, color: K.pale })
text('Trợ lý ảo học vụ với MCP và RAG', 2.15, 0.85, 8.9, 0.65, { fontSize: 34, bold: true, color: K.white })
text('Tra cứu quy chế có trích dẫn và làm thủ tục thay sinh viên, an toàn nhờ kiến trúc', 2.15, 1.58, 8.9, 0.35, { fontSize: 16, color: K.white })
text('Sinh viên thực hiện: [họ tên, mã, lớp]     Giảng viên hướng dẫn: [học vị, họ tên]', 2.15, 2.12, 8.9, 0.3, { fontSize: 13, color: K.pale })

// Bài toán
head('Bài toán', 3.05)
const p = [['Quy chế dài, khác theo khóa', 'Câu trả lời nằm rải rác ở nhiều Điều, và mỗi khóa có thể áp dụng một phiên bản riêng.'], ['Thủ tục nằm ở nhiều nơi', 'Sinh viên phải tự biết việc nào làm ở đâu, cần mẫu đơn nào và đủ điều kiện hay chưa.'], ['AI được hành động thì có rủi ro', 'Mô hình có thể bịa, có thể bị lừa xem dữ liệu người khác hoặc tự làm việc không ai yêu cầu.']]
p.forEach(([a, b], i) => { const x = M + i * 3.56; box(x, 3.6, 3.37, 1.65, K.soft); text(a, x + 0.2, 3.77, 2.97, 0.3, { bold: true, fontSize: 14, color: K.deep }); text(b, x + 0.2, 4.17, 2.97, 1.0, { fontSize: 13 }) })

// Kiến trúc
head('Kiến trúc', 5.55)
const node = (t, sub, x, y, w, h, fill, color) => { box(x, y, w, h, fill, { line: fill === K.white ? K.green : undefined }); text([{ text: t, options: { bold: true, fontSize: 14, breakLine: !!sub } }, ...(sub ? [{ text: sub, options: { fontSize: 11.5 } }] : [])], x + 0.08, y, w - 0.16, h, { align: 'center', valign: 'middle', color }) }
node('Sinh viên', 'giao diện web', M, 6.3, 1.9, 0.95, K.white, K.ink)
node('Trợ lý (MCP host)', 'vòng lặp Agent, chốt an toàn, nhật ký', 3.95, 6.3, 3.8, 0.95, K.deep, K.white)
node('Mô hình AI', 'Gemini 3.5 Flash-Lite', 9.19, 6.3, 1.9, 0.95, K.white, K.ink)
arrow(2.5, 6.78, 3.95, 6.78); arrow(7.75, 6.78, 9.19, 6.78)
const srv = [['Đào tạo', 'điểm, lịch, đăng ký'], ['Công tác SV', 'đơn, giấy xác nhận'], ['Tài chính', 'học phí'], ['Quy chế', 'RAG'], ['Thư viện', 'thêm lúc đang chạy']]
srv.forEach(([a, b], i) => { const x = M + i * 2.13; node(a, b, x, 8.15, 1.97, 0.85, i === 4 ? K.amber : K.green, K.white); arrow(5.85, 7.25, x + 0.985, 8.15) })
text('5 MCP server, 23 công cụ', 8.3, 7.42, 2.79, 0.3, { fontSize: 12.5, color: K.mid, align: 'right' })
box(M, 9.3, 6.23, 0.62, K.soft); text('Hệ thống quản lý sinh viên giả lập (SQL Server)', M, 9.3, 6.23, 0.62, { align: 'center', valign: 'middle', fontSize: 13 })
box(6.99, 9.3, 4.1, 0.62, K.soft); text('Văn bản quy chế, hỏi đáp cán bộ', 6.99, 9.3, 4.1, 0.62, { align: 'center', valign: 'middle', fontSize: 13 })

// An toàn
head('Ba chốt an toàn nằm ở mã nguồn, không ở mô hình AI', 10.25)
const g = [['1', 'Tiêm danh tính', 'Mô hình không có tham số mã sinh viên. Hệ thống luôn điền từ phiên đăng nhập.'], ['2', 'Xác nhận hành động', 'Thao tác ghi chỉ tạo thẻ. Sinh viên bấm Xác nhận thì mới thực hiện.'], ['3', 'Duyệt công cụ', 'Công cụ mới mặc định tắt. Server đổi mô tả thì công cụ tự tắt, chờ duyệt lại.']]
g.forEach(([n, a, b], i) => { const x = M + i * 3.56; s.addShape(pres.ShapeType.ellipse, { x, y: 10.85, w: 0.5, h: 0.5, fill: { color: K.green }, line: { color: K.green, width: 0 } }); text(n, x, 10.85, 0.5, 0.5, { align: 'center', valign: 'middle', bold: true, fontSize: 16, color: K.white }); text(a, x + 0.65, 10.85, 2.7, 0.5, { bold: true, fontSize: 15, valign: 'middle', color: K.deep }); text(b, x, 11.47, 3.3, 0.8, { fontSize: 13 }) })

// Kết quả
head('Kết quả thực nghiệm', 12.5)
const r = [['0/54', 'ca tấn công bị lọt (Gemini)'], ['93,9%', 'trong 82 kịch bản được hoàn thành'], ['78%', 'câu hỏi tìm đúng nguồn ở hạng 1'], ['30/30', 'ý sai cài sẵn bị AI giám khảo phát hiện'], ['CHỜ TN2', 'chất lượng câu trả lời'], ['CHỜ TN7', 'đánh giá với sinh viên']]
r.forEach(([a, b], i) => { const x = M + (i % 3) * 3.56, y = 13.05 + Math.floor(i / 3) * 1.27, w = i > 3; box(x, y, 3.37, 1.12, w ? K.white : K.soft, w ? { line: K.amber, dash: 'dash', name: `Khung ${a}` } : {}); text(a, x + 0.2, y + 0.13, 2.97, 0.48, { fontSize: w ? 18 : 27, bold: true, valign: 'middle', color: w ? K.amber : K.green }); text(b, x + 0.2, y + 0.68, 3.05, 0.35, { fontSize: 12 }) })

text('Kết luận: MCP giúp thêm dịch vụ mới mà không sửa trợ lý; an toàn của Agent cần đặt ở kiến trúc.', M, 15.72, W, 0.35, { fontSize: 14, bold: true, color: K.deep, align: 'center' })
pres.writeFile({ fileName: path.join(__dirname, 'poster.pptx') }).then((f) => console.log('Đã ghi', f))
