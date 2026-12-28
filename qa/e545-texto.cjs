// [QA-Claude-3] PR #595 (ES-545): el aviso piloto-0.3 contiene EXACTAMENTE el texto aprobado (qa/e545-aprobado.json) y NADA más cambió respecto a main. Lee el JSON de la semilla del PR (lo que se publica) y el empaquetado (legalCopy.ts).
// Uso: node qa/e545-texto.cjs <ruta_semilla_PR.json> <ruta_semilla_main.json> <ruta_legalCopy_PR.ts>
const fs = require('fs'); const [SEED_PR, SEED_MAIN, COPY_PR] = process.argv.slice(2); let fails = 0
const ck = (n, ok, d = '') => { if (!ok) fails++; console.log((ok ? 'OK    ' : 'FALLA ') + n + (ok || !d ? '' : '  → ' + String(d).slice(0, 500))) }
const OK = JSON.parse(fs.readFileSync(__dirname + '/e545-aprobado.json', 'utf8')); const pr = JSON.parse(fs.readFileSync(SEED_PR, 'utf8')); const mn = JSON.parse(fs.readFileSync(SEED_MAIN, 'utf8')); const copy = fs.readFileSync(COPY_PR, 'utf8')
const doc = (seed, key, lang) => seed.documents.find(d => d.docKey === key && d.lang === lang)
// todos los textos de un documento, en orden, como lista plana (párrafos y viñetas)
const flat = (d) => { const out = []; const walk = (o) => { if (typeof o === 'string') out.push(o); else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') Object.values(o).forEach(walk) }; walk(d.content.sections); return out }
for (const lang of ['es', 'en']) { const P = flat(doc(pr, 'privacy', lang)), M = flat(doc(mn, 'privacy', lang)); const A = OK[lang]
  for (const k of ['A1', 'A2', 'A3', 'B']) ck(`T-${lang}-${k} el texto aprobado aparece LITERAL (1 vez) en el aviso que se publica (semilla del PR)`, P.filter(x => x === A[k]).length === 1, JSON.stringify(P.filter(x => x.includes(A[k].slice(0, 30)))))
  const cBullet = P.find(x => x.includes(A.C)); ck(`T-${lang}-C la parte C aprobada aparece LITERAL dentro de la viñeta de Anthropic (que empieza igual que antes)`, !!cBullet && cBullet.startsWith(lang === 'es' ? '**Anthropic,** para generar las respuestas. ' : '**Anthropic,** to generate the replies. '), cBullet)
  ck(`T-${lang}-C2 desapareció la frase vieja «no te podemos confirmar en qué región» SOLO de Anthropic (Google la conserva, como dice el PR)`, !P.some(x => x.startsWith('**Anthropic,**') && /podemos confirmar|cannot yet confirm/.test(x)) && P.filter(x => /podemos confirmar|cannot yet confirm/.test(x)).length === 1, JSON.stringify(P.filter(x => /podemos confirmar|cannot yet confirm/.test(x)).map(x => x.slice(0, 40))))
  // diferencia exacta con main: SOLO lo aprobado (A1-A3, B, C) y la fecha/versión
  const added = P.filter(x => !M.includes(x)), removed = M.filter(x => !P.includes(x))
  const expectedAdded = [A.A1, A.A2, A.A3, A.B].concat(P.filter(x => x.includes(A.C))); const strayAdded = added.filter(x => !expectedAdded.includes(x) && !/Última actualización|Last updated|Versión piloto|Pilot version/.test(x))
  ck(`T-${lang}-D lo ÚNICO que se agrega al aviso respecto a main es lo aprobado (A1, A2, A3, B, viñeta de Anthropic con C) y la fecha/versión`, strayAdded.length === 0, JSON.stringify(strayAdded))
  const strayRemoved = removed.filter(x => !(x.startsWith('**Anthropic,**') || /Última actualización|Last updated|Versión piloto|Pilot version/.test(x))); ck(`T-${lang}-E lo ÚNICO que se quita es la viñeta vieja de Anthropic (y la fecha/versión)`, strayRemoved.length === 0, JSON.stringify(strayRemoved))
  ck(`T-${lang}-F el título, la fecha y la etiqueta de versión cambian a 28 de diciembre de 2026 / piloto 0.3`, JSON.stringify(doc(pr, 'privacy', lang).content).includes(lang === 'es' ? 'Última actualización: 28 de diciembre de 2026' : 'Last updated: December 28, 2026') && JSON.stringify(doc(pr, 'privacy', lang).content).includes(lang === 'es' ? 'Versión piloto 0.3' : 'Pilot version 0.3')) }
// Términos: mismo texto que main salvo la etiqueta de versión
for (const lang of ['es', 'en']) { const a = flat(doc(pr, 'terms', lang)), b = flat(doc(mn, 'terms', lang)); const diff = a.filter((x, i) => x !== b[i]); ck(`T-${lang}-G Términos (${lang}): el texto NO cambia salvo la etiqueta de versión (${diff.length} línea/s distinta/s)`, a.length === b.length && diff.every(x => /0\.3/.test(x)), JSON.stringify(diff)) }
// la semilla y lo empaquetado dicen lo mismo (el PR cita que lo comprueba es-336)
for (const lang of ['es', 'en']) for (const k of ['A1', 'A2', 'A3', 'B', 'C']) ck(`T-${lang}-${k}-bundle el mismo texto aprobado está en legalCopy.ts (lo empaquetado, respaldo si la API falla)`, copy.includes(OK[lang][k].replace(/\\/g, '\\\\').replace(/'/g, "\\'")) || copy.includes(OK[lang][k]), '')
console.log(`\n${fails} fallo(s)`); process.exit(fails ? 1 : 0)
