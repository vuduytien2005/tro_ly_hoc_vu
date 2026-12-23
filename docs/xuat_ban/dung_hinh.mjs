// Dựng trước ảnh sơ đồ mermaid và công thức LaTeX cho bản Word (tao_word.py đọc lại từ hinh/).
// Chỉ cần chạy lại khi SỬA sơ đồ / công thức trong docs/*.md (tao_word.py sẽ báo thiếu cái nào):
//   cd docs/xuat_ban; npm i --no-save mermaid katex mathml2omml; node dung_hinh.mjs
// Cần Google Chrome (biến CHROME nếu cài chỗ khác).
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const require = createRequire(join(process.env.THU_VIEN ?? HERE, 'x.js'))
const katex = require('katex')
const { mml2omml } = await import(pathToFileURL(require.resolve('mathml2omml')).href)
const FILES = ['chuong-1-tong-quan', 'chuong-2-co-so-ly-thuyet', 'chuong-3-phan-tich-thiet-ke', 'chuong-4-thuc-nghiem', 'ket-luan']
const hash = (s) => createHash('sha1').update(s.trim()).digest('hex').slice(0, 12)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const diagrams = []
const math = {}
for (const f of FILES) {
  const text = readFileSync(join(HERE, '..', f + '.md'), 'utf8').replaceAll('\r\n', '\n')
  for (const m of text.matchAll(/```mermaid\n([\s\S]*?)```/g)) diagrams.push(m[1].trim())
  for (const m of text.replace(/```[\s\S]*?```/g, '').matchAll(/\$\$([^$]+)\$\$|\$([^$\n]+)\$/g)) {
    const tex = (m[1] ?? m[2]).trim()
    const html = katex.renderToString(tex, { output: 'mathml', displayMode: m[1] != null, throwOnError: true })
    const mml = html.match(/<math[\s\S]*<\/math>/)[0].replace(/<annotation[\s\S]*?<\/annotation>/g, '').replace(/<\/?semantics>/g, '')
    math[hash(tex)] = mml2omml(mml)
  }
}
writeFileSync(join(HERE, 'hinh', 'cong_thuc.json'), JSON.stringify(math, null, 1))

const todo = diagrams.filter((d) => !existsSync(join(HERE, 'hinh', `mermaid-${hash(d)}.png`)))
if (todo.length) {
  const tmp = mkdtempSync(join(tmpdir(), 'mermaid-'))
  const page = join(tmp, 'x.html')
  const lib = join(dirname(require.resolve('mermaid')), 'mermaid.min.js')
  writeFileSync(page, `<meta charset="utf-8"><body style="margin:0;background:#fff"><script src="${pathToFileURL(lib)}"></script><script>mermaid.initialize({startOnLoad:false,theme:'neutral',fontFamily:'Arial',themeVariables:{fontSize:'17px'},flowchart:{nodeSpacing:28,rankSpacing:34,wrappingWidth:170,padding:8},sequence:{wrap:true,width:165,actorMargin:12,messageMargin:14,noteMargin:8,diagramMarginX:4,mirrorActors:false,actorFontSize:17,messageFontSize:17,noteFontSize:17},er:{nodeSpacing:30,rankSpacing:45}})</script>`)
  const port = 9391
  const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmp, 'p')}`, '--allow-file-access-from-files', pathToFileURL(page).href], { stdio: 'ignore' })
  try {
    let tab
    for (let i = 0; i < 50 && !tab; i++) {
      await sleep(300)
      try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page') } catch { /* chưa lên */ }
    }
    const ws = new WebSocket(tab.webSocketDebuggerUrl)
    await new Promise((r) => (ws.onopen = r))
    let id = 0
    const wait = {}
    ws.onmessage = (e) => { const m = JSON.parse(e.data); wait[m.id]?.(m) }
    const call = (method, params) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })) })
    await sleep(1500)
    // Sơ đồ ngang quá dẹt thu vào trang A4 sẽ không đọc được chữ -> vẽ theo chiều dọc
    const render = (d) => call('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async()=>{document.querySelector('#o')?.remove();const o=document.createElement('div');o.id='o';o.style.cssText='display:inline-block;padding:8px;background:#fff';document.body.append(o);const {svg}=await mermaid.render('g'+Date.now(),${JSON.stringify(d)});o.innerHTML=svg;const s=o.querySelector('svg');const v=s.viewBox.baseVal;s.style.maxWidth='none';s.setAttribute('width',v.width);s.setAttribute('height',v.height);const b=o.getBoundingClientRect();return [b.x,b.y,b.width,b.height]})()` })
    for (const d of todo) {
      let r = await render(d)
      const size = r.result.result?.value
      if (size && size[2] > 1000 && size[2] / size[3] > 3) r = await render(d.replace(/^flowchart LR/, 'flowchart TB'))
      if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500))
      const [x, y, width, height] = r.result.result.value
      await call('Emulation.setDeviceMetricsOverride', { width: Math.ceil(width) + 20, height: Math.ceil(height) + 20, deviceScaleFactor: 1, mobile: false })
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x, y, width, height, scale: 2.5 } })
      writeFileSync(join(HERE, 'hinh', `mermaid-${hash(d)}.png`), Buffer.from(shot.result.data, 'base64'))
      console.log(`mermaid-${hash(d)}.png`, Math.round(width), 'x', Math.round(height))
    }
  } finally { chrome.kill() }
}
console.log(`${diagrams.length} sơ đồ, ${Object.keys(math).length} công thức`)
process.exit(0)
