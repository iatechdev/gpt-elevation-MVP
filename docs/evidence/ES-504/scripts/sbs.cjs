// ES-504: lado a lado maqueta (izquierda) · implementación (derecha). La maqueta se abre desde el archivo local exportado por UX.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path')
const MOCK = 'file:///C:/Users/Usuario/AppData/Roaming/Claude/side-session-notes/local_f8f637f2-b99b-4acc-8606-4f9c1e8b25a3/es504/maqueta-es504.html'
const IMPL = process.env.IMPL, OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true })
const MAP = { 'login-vacio': ['in', 0], 'login-error-campo': ['in', 1], 'login-cargando': ['in', 2], 'login-credenciales': ['in', 3], 'login-bloqueo': ['in', 4], 'login-intentos': ['in', 5], 'login-fallo': ['in', 6], 'login-verificando': ['in', 7], 'login-vencida': ['in', 8], 'login-no-verificable': ['in', 9], 'login-pw-visible': ['in', 10],
  'registro-vacio': ['up', 0], 'registro-escribiendo': ['up', 1], 'registro-error-campo': ['up', 2], 'registro-pw-rechazada': ['up', 3], 'registro-cargando': ['up', 4], 'registro-creada': ['up', 5], 'registro-correo-repetido': ['up', 6], 'registro-aviso-cambio': ['up', 7],
  'recuperar-vacio': ['fg', 0], 'recuperar-error': ['fg', 1], 'recuperar-cargando': ['fg', 2], 'recuperar-enviado': ['fg', 3], 'recuperar-intentos': ['fg', 4], 'recuperar-fallo': ['fg', 5],
  'restablecer-vacio': ['rs', 0], 'restablecer-faltan': ['rs', 1], 'restablecer-cargando': ['rs', 2], 'restablecer-listo': ['rs', 3], 'restablecer-invalido': ['rs', 4] }
const list = (process.env.LIST || '').split(',').filter(Boolean) // id_lang-theme_w
;(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1500, height: 1000 } })
  await page.goto(MOCK); await page.waitForTimeout(500)
  const comp = await b.newPage({ viewport: { width: 1000, height: 800 } })
  for (const item of list) {
    const [id, vt, w] = item.split('_'); const [lang, theme] = vt.split('-'); const [tab, v] = MAP[id]
    const set = async s => { await page.click(`[data-set="${s}"]`) }
    await set('lang:' + lang); await set('theme:' + theme); await set('w:' + w); await page.click(`[data-tab="${tab}"]`)
    await page.click(`#p-${tab} .vbar button[data-v="${v}"]`); await page.waitForTimeout(250)
    const el = await page.$(`#p-${tab} .dev`); const m = (await el.screenshot()).toString('base64')
    const f = path.join(IMPL, `${id}_${lang}-${theme}_${w}.png`); if (!fs.existsSync(f)) { console.log('sin impl', f); continue }
    const im = fs.readFileSync(f).toString('base64')
    await comp.setContent(`<body style="margin:0;background:#888;font:600 14px sans-serif"><div style="display:flex;gap:12px;align-items:flex-start;padding:8px"><div><div style="color:#fff;padding:2px 0">Maqueta ES-504 · ${item}</div><img src="data:image/png;base64,${m}" style="display:block;max-width:none"></div><div><div style="color:#fff;padding:2px 0">Implementación</div><img src="data:image/png;base64,${im}" style="display:block;max-width:none"></div></div></body>`)
    await comp.waitForTimeout(150); await comp.screenshot({ path: path.join(OUT, item + '.jpg'), fullPage: true, type: 'jpeg', quality: 78 })
  }
  await b.close(); console.log('ok')
})()
