// [QA-Claude-3] Barrido estático: archivos del frontend con texto en español fuera de un par es/en. Uso: node qa/en-estatico.cjs <dir_frontend_src>
const fs = require('fs'), path = require('path'); const root = process.argv[2]
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])
const ES = /[áéíóúñ¿¡ÁÉÍÓÚÑ]|\b(el|la|los|las|de|del|para|con|por|tu|tus|una|un|que|no|se|en|y|o|al|mi|más|ya|aún|aquí)\b\s+\b(el|la|los|las|de|del|para|con|por|tu|tus|una|un|que|no|se|en|mi|más)\b/
const out = []
for (const f of walk(root).filter(f => /\.(tsx?|ts)$/.test(f) && !/\.test\./.test(f))) {
  const rel = path.relative(root, f).replace(/\\/g, '/'); const L = fs.readFileSync(f, 'utf8').split('\n')
  const hasEn = L.some(l => /\ben\s*:\s*[{'`"]|lang\s*===?\s*'en'|isEn\b|\ben:\s*\{|'en'\s*\?|useLanguage|\bt\(/.test(l))
  L.forEach((l, i) => { const s = l.trim(); if (!ES.test(s)) return; if (/^(\/\/|\*|\/\*)/.test(s)) return; const code = s.replace(/\/\/.*$/, '').replace(/\{\/\*.*?\*\/\}/g, '').replace(/\/\*.*?\*\//g, ''); if (!ES.test(code)) return
    // ¿es literal de usuario? comillas con letras o texto JSX
    const lit = code.match(/(['"`])((?:(?!\1).)*[A-Za-zÁ-ú]{3,}(?:(?!\1).)*)\1/g) || []; const jsx = />[^<>{}]*[A-Za-zÁ-ú]{3,}[^<>{}]*</.test(code)
    if (!lit.some(x => ES.test(x)) && !(jsx && ES.test(code))) return
    out.push({ rel, line: i + 1, hasEn, text: s.slice(0, 200) }) }) }
// salida: por archivo, número de líneas con español y si el archivo tiene alguna marca de idioma
const by = {}; out.forEach(o => { (by[o.rel] ||= []).push(o) })
const rows = Object.entries(by).map(([f, a]) => ({ f, n: a.length, hasEn: a[0].hasEn })).sort((a, b) => b.n - a.n)
fs.writeFileSync(process.env.OUT || 'en-estatico.json', JSON.stringify(out, null, 1))
console.log('archivos con líneas en español:', rows.length, '| sin ninguna marca de idioma:', rows.filter(r => !r.hasEn).length)
rows.filter(r => !r.hasEn).forEach(r => console.log(String(r.n).padStart(4), r.f))
