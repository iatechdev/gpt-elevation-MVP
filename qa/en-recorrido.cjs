// [QA-Claude-3] Recorrido en INGLÉS de todas las rutas del piloto contra build local + backend local (Postgres desechable, IA simulada, datos sintéticos).
// Por ruta y por estado (normal / cargando / error de red / error 500) guarda el texto visible y los atributos (placeholder, aria-label, title, alt) y marca las líneas que parecen español.
// Uso: API=http://localhost:8190 bash qa/run.sh en-recorrido.cjs en594 qa3_en BACKEND=C:/Users/Usuario/tools/qa3/wten/backend OUT=C:/Users/Usuario/tools/qa3/en-recorrido.json [ONLY=/app/talk,...]
const L = require('./lib3.cjs'); const { info, mk, call, open, sleep } = L; const fs = require('fs')
const OUT = process.env.OUT || 'en-recorrido.json'; const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null; const LANG = process.env.LANG_UI || 'en'

// ---- detector de español (se corre en Node sobre cada línea) ----
const ES_ACC = /[áéíóúñ¿¡ÁÉÍÓÚÑ]/
const ES_WORDS = new Set('para con tus tu una uno unos unas que los las del más ya aún aun sin cuando como porque pero muy hoja hojas vida mapa ruta rutas cuenta datos guardar guardado cancelar continuar volver elige elegir revisa revisar nueva nuevo nuevas nuevos vacío vacía todavía aquí ahora siguiente anterior cargando error mensaje escribe escribir enviar cerrar abrir ver ayuda inicio salir entrar ingresar correo contraseña nombre apellido fecha hoy ayer mañana semana mes año días día hora horas minutos opciones permisos privacidad términos aviso entrega entregar camino paso pasos hablar habilidades habilidad capacidad capacidades confirmar corregir editar borrar eliminar descargar subir archivo documento resumen resúmenes sesión tema idioma inglés español claro oscuro buscar filtrar todos todas algunos ninguno ninguna sí también solo sólo tienes tengo puedes puedo quieres quiero hacer haz hecho está están estás eres soy somos desde hasta entre sobre según donde dónde quién qué cuál cuándo cómo cuánto'.split(' '))
const EN_WORDS = new Set('the and your you with for this that will can are have from is to of in on at or not no yes it be as by an we our my me us if so but all any new add edit save back next cancel close open view see more less about help home log out sign up create account password email name date today yesterday week month year days day hour hours minutes step steps skills skill map path route resume document file download upload delete remove confirm review talk send message'.split(' '))
const NAMES_OK = /^(elevation|español|english|skill map|cv|pdf|ia|ai)$/i
function suspect(line) { const s = line.trim(); if (s.length < 3) return null; if (ES_ACC.test(s) && !/\b(résumé|resume|café|naïve|fiancé|cliché)\b/i.test(s) || ES_ACC.test(s.replace(/[éÉ]/g, ''))) { if (!/^(español|inglés)$/i.test(s)) return 'acento' }
  const w = s.toLowerCase().split(/[^a-záéíóúñü]+/).filter(Boolean); const es = w.filter(x => ES_WORDS.has(x)).length, en = w.filter(x => EN_WORDS.has(x)).length
  if (es >= 1 && es >= en && w.length >= 2) return 'palabras'; if (w.length === 1 && ES_WORDS.has(w[0]) && !EN_WORDS.has(w[0]) && !NAMES_OK.test(w[0]) && !['error', 'menu', 'tema', 'plan', 'solo'].includes(w[0])) return 'palabra'; return null }

const grab = async p => p.evaluate(() => { const out = { title: document.title, lang: document.documentElement.lang, text: document.body.innerText.split('\n').map(x => x.trim()).filter(Boolean), attrs: [] }
  document.querySelectorAll('[placeholder],[aria-label],[title],[alt],[aria-description],[data-tip],[data-label]').forEach(e => { for (const a of ['placeholder', 'aria-label', 'title', 'alt', 'aria-description', 'data-tip', 'data-label']) { const v = e.getAttribute(a); if (v && v.trim()) out.attrs.push({ a, v: v.trim(), tag: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') }) } })
  document.querySelectorAll('input[type=submit],input[type=button]').forEach(e => out.attrs.push({ a: 'value', v: e.value, tag: 'input' })); return out })
const analyze = g => { const hits = []; const seen = new Set(); for (const t of g.text) { const k = suspect(t); if (k && !seen.has(t)) { seen.add(t); hits.push({ kind: 'texto', why: k, v: t.slice(0, 200) }) } } for (const a of g.attrs) { const k = suspect(a.v); if (k && !seen.has(a.v)) { seen.add(a.v); hits.push({ kind: 'attr:' + a.a, why: k, v: a.v.slice(0, 200), tag: a.tag }) } } return hits }

const PUBLIC = ['/', '/login', '/forgot-password', '/reset-password?token=x', '/accept-invitation?token=x', '/profesionales', '/manifiesto', '/privacidad', '/terminos', '/design-system', '/design-system/camino', '/no-existe']
const PERSON = ['/app/dashboard', '/app/camino', '/app/onboarding', '/app/context/resumes', '/app/context/resumes/review', '/app/context/resumes/update', '/app/talk', '/app/chat', '/app/checkin', '/app/skill-map', '/app/skill-map/avanzado', '/app/skill-map/armar', '/app/skill-map/confirmar', '/app/skill-map/respaldos/organizacion', '/app/skill-map/direccion', '/app/delivery', '/app/delivery/entra', '/app/delivery/competencias', '/app/delivery/vista-previa', '/app/delivery/descargar', '/app/delivery/traduccion', '/app/permisos', '/app/data', '/app/plan', '/app/diary', '/app/diary/new', '/app/space/tools', '/app/exercises', '/app/bridge', '/app/evidence', '/app/evidence/new', '/app/evidence/resume-skills', '/app/progress', '/app/feedback', '/app/professional-reviews', '/app/route-catalog', '/app/compass', '/app/next-step', '/app/next-step/experiments', '/app/next-step/plan', '/app/my-therapist', '/facilitation']
const ADMIN = ['/admin/dashboard', '/admin/prompts', '/admin/content', '/admin/users', '/admin/metrics', '/admin/manifest', '/admin/route-catalog', '/admin/skill-catalog', '/admin/pilot-metrics']
const PRO = ['/therapist/dashboard']

;(async () => {
  await L.DB.connect(); await L.launch(); await L.serve()
  const res = []; const idsFor = {}
  const U = await mk('user', 'Ana Test'), A = await mk('admin', 'Admin Test'), T = await mk('therapist', 'Pro Test')
  // ---- datos sintéticos (API real; la IA es el proveedor simulado) ----
  const seed = await require('./en-seed.cjs').seedPersona(call, U); idsFor.diary = (Array.isArray(seed.diaryId) ? seed.diaryId[0]?.id : (seed.diaryId?.entries || [])[0]?.id) || 1; idsFor.ev = seed.firstEv || 1; info('semillas', JSON.stringify(seed))
  const lang = LANG
  const run = async (who, route, state) => {
    if (ONLY && !ONLY.includes(route.split('?')[0])) return
    let url = route.replace(':diary', idsFor.diary || '1').replace(':ev', idsFor.ev || '1'); const o = { lang, wait: 0, url }
    const delayed = state === 'cargando', net = state === 'red', e500 = state === '500'
    o.routes = async p => { if (delayed) await p.route('**/api/**', async r => { await sleep(4500); r.continue().catch(() => {}) }); if (net) await p.route(/\/api\/(?!session|login|register|health)/, r => r.abort('failed')); if (e500) await p.route(/\/api\/(?!session|login|register|health)/, r => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal' }) })) }
    let p; try { p = await open(who, o) } catch (e) { res.push({ route, state, err: String(e.message).slice(0, 120) }); return }
    try { await sleep(delayed ? 900 : 2300); const g = await grab(p); const finalUrl = new URL(p.url()).pathname; res.push({ route, state, finalUrl, lang: g.lang, title: g.title, n: g.text.length, hits: analyze(g), sample: g.text.slice(0, 6) }) } catch (e) { res.push({ route, state, err: String(e.message).slice(0, 120) }) }
    await p.c.close() }
  const states = ['normal', 'cargando', 'red', '500']
  for (const r of PUBLIC) for (const s of (r === '/' || r === '/login' ? states : ['normal'])) await run(null, r, s)
  for (const r of [...PERSON, '/app/diary/:diary', '/app/evidence/:ev', '/app/evidence/:ev/edit']) for (const s of states) await run(U, r, s)
  for (const r of ADMIN) for (const s of ['normal', '500']) await run(A, r, s)
  for (const r of PRO) for (const s of ['normal', '500']) await run(T, r, s)
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1))
  const withHits = res.filter(x => x.hits?.length); console.log('vistas', res.length, 'con sospechas', withHits.length, 'errores', res.filter(x => x.err).length)
  withHits.forEach(x => console.log(`\n## ${x.route} [${x.state}] → ${x.finalUrl} (html lang=${x.lang})\n` + x.hits.map(h => `  - ${h.kind} (${h.why}): ${h.v}`).join('\n')))
  await L.done(); process.exit(0) })().catch(e => { console.error(e); process.exit(1) })
