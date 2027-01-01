// ¿Hay en el recorrido alguna recomendación de hacia dónde apuntar la hoja de vida? Solo lectura de pantallas (sin IA).
const L = require('./lib.cjs'); const { sleep } = L
const RE = /recomend|apunt|rol objetivo|puesto|oferta|vacante|ruta|target role|job posting|aim|tailor|enfocar|dirigir/gi
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b, { w: 1440, h: 1000 }); await L.uiLogin(p, L.creds().a)
  await p.getByRole('button', { name: /Menú de usuario/ }).click(); await sleep(400); console.log('MENÚ:', (await p.$$eval('[role=menu] a, [role=menu] button, nav a', (e) => e.map((x) => x.innerText.trim() + '→' + (x.getAttribute('href') || '')))).join(' | '))
  for (const r of ['/app/camino', '/app/skill-map', '/app/delivery/entra', '/app/delivery/competencias', '/app/delivery/vista-previa', '/app/delivery/descargar']) { await p.goto(L.BASE + r, { waitUntil: 'networkidle' }); await sleep(700); const t = (await L.view(p, 5000)).replace(/\n/g, ' ')
    console.log(`\n== ${r} -> ${new URL(p.url()).pathname}\n${t.slice(0, 1500)}\n   COINCIDENCIAS: ${[...new Set(t.match(RE) || [])].join(', ') || '(ninguna)'}`) }
  await b.close() })()
