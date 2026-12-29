// [QA-Claude-3] Revisión de pares es/en en los módulos de textos: importa cada módulo .ts del frontend, recorre sus exportaciones y compara es vs en (claves que faltan, textos iguales, español dentro del inglés, español en funciones al llamarlas con datos de muestra).
// Uso (Node 22, desde frontend/): node qa/en-pares.cjs <frontend/src> > salida
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url'); const root = path.resolve(process.argv[2])
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])
const ES_MARK = /[áéíóúñ¿¡ÁÉÍÓÚÑ]|\b(el|la|los|las|del|para|con|por|tu|tus|una|que|no|se|más|ya|aún|aquí|hoja|mapa|ruta|cuenta|datos|sesión|guardar|cancelar|continuar|volver|elige|elegir|revisa|todavía|nuevo|nueva|vacío|vacía|error al|cargando|ayuda|siguiente|anterior)\b/i
const EN_MARK = /\b(the|and|your|you|with|for|this|that|will|can|are|have|from|is|to|of)\b/i
const rows = []; const add = (kind, mod, p, es, en) => rows.push({ kind, mod, path: p, es: typeof es === 'string' ? es.slice(0, 160) : es, en: typeof en === 'string' ? en.slice(0, 160) : en })
const SKIP_SAME = /^(\W|\d|[A-Z]{1,5}|[A-Za-z]{1,3})$/
function cmp(mod, p, es, en) {
  if (typeof es === 'string' || typeof en === 'string') {
    if (typeof es !== typeof en) return add('tipo-distinto', mod, p, es, en)
    if (es === en && !SKIP_SAME.test(es.trim()) && /[A-Za-zÁ-ú]{4,}/.test(es)) add('igual-es-en', mod, p, es, en)
    if (!es && en) add('es-vacio', mod, p, es, en); if (es && !en) add('en-vacio', mod, p, es, en)
    if (typeof en === 'string' && /[áéíóúñ¿¡ÁÉÍÓÚÑ]/.test(en)) add('español-en-EN', mod, p, es, en)
    else if (typeof en === 'string' && en.length > 25 && ES_MARK.test(en) && !EN_MARK.test(en)) add('posible-español-en-EN', mod, p, es, en)
    if (typeof es === 'string' && es.length > 25 && EN_MARK.test(es) && !ES_MARK.test(es) && !/[áéíóúñ]/.test(es)) add('posible-inglés-en-ES', mod, p, es, en)
    return }
  if (Array.isArray(es) || Array.isArray(en)) { if (!Array.isArray(es) || !Array.isArray(en)) return add('tipo-distinto', mod, p, '[arr?]', '[arr?]'); if (es.length !== en.length) add('largo-distinto', mod, p, es.length, en.length); for (let i = 0; i < Math.min(es.length, en.length); i++) cmp(mod, p + '[' + i + ']', es[i], en[i]); return }
  if (es && en && typeof es === 'object' && typeof en === 'object') { for (const k of new Set([...Object.keys(es), ...Object.keys(en)])) { if (!(k in en)) add('falta-en-EN', mod, p + '.' + k, JSON.stringify(es[k]).slice(0, 100), undefined); else if (!(k in es)) add('falta-en-ES', mod, p + '.' + k, undefined, JSON.stringify(en[k]).slice(0, 100)); else cmp(mod, p + '.' + k, es[k], en[k]) } return }
  if (typeof es === 'function' && typeof en === 'function') {
    const samples = [[], [1], [2, 'x'], ['Ejemplo', 3], [{ name: 'Ana', title: 'T', n: 2, count: 2, days: 3, date: '2026-12-28' }]]
    for (const a of samples) { let e1, e2; try { e1 = es(...a); e2 = en(...a) } catch { continue } if (typeof e1 === 'string' && typeof e2 === 'string') { cmp(mod, p + '(' + JSON.stringify(a).slice(0, 40) + ')', e1, e2); break } }
  } }
;(async () => {
  const files = walk(root).filter(f => /\.ts$/.test(f) && !/\.d\.ts$/.test(f) && !/\.test\./.test(f)); let mods = 0, fail = []
  for (const f of files) { const mod = path.relative(root, f).replace(/\\/g, '/'); let m; try { m = await import(pathToFileURL(f).href) } catch (e) { fail.push([mod, String(e.message).slice(0, 80)]); continue }
    let used = false; for (const [name, v] of Object.entries(m)) { if (!v || typeof v !== 'object') continue
      if ('es' in v && 'en' in v) { used = true; cmp(mod, name, v.es, v.en) }
      else { // objeto con claves cuyo valor tiene {es,en} (p. ej. COPY.titulo = {es,en}) o mapas de ids
        for (const [k, w] of Object.entries(v)) if (w && typeof w === 'object' && 'es' in w && 'en' in w) { used = true; cmp(mod, name + '.' + k, w.es, w.en) } } }
    if (used) mods++ }
  const cnt = {}; rows.forEach(r => { cnt[r.kind] = (cnt[r.kind] || 0) + 1 }); console.log(JSON.stringify({ modulosConPares: mods, noImportables: fail.length, hallazgos: rows.length, porTipo: cnt }))
  fs.writeFileSync(process.env.OUT || 'en-pares.json', JSON.stringify({ fail, rows }, null, 1)) })()
