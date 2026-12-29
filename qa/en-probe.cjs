// [QA-Claude-3] Sonda: imprime el texto completo de rutas dadas (ROUTES=a,b) para una persona sintética (LANG_UI=en). Uso igual que en-recorrido.cjs.
const L = require('./lib3.cjs'); const { mk, open } = L
;(async () => { await L.DB.connect(); await L.launch(); await L.serve(); const U = await mk('user', 'Ana Test'); console.log('semillas', JSON.stringify(await require('./en-seed.cjs').seedPersona(L.call, U)))
  for (const r of (process.env.ROUTES || '/app/talk').split(',')) { const p = await open(U, { lang: process.env.LANG_UI || 'en', url: r, wait: 2500 }); console.log('\n=== ' + r + ' → ' + new URL(p.url()).pathname); console.log(await p.evaluate(() => document.body.innerText)); await p.c.close() }
  await L.done(); process.exit(0) })()
