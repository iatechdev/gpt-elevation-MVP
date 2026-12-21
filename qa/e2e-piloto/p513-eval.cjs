// Evalúa lo guardado de la prueba real: cita literal contra lo que la persona escribió, términos de mercado/clínicos/promesas, idioma. Uso: node p513-eval.cjs
const fs = require('fs'); const st = JSON.parse(fs.readFileSync(process.env.STATE || 'C:/Users/Usuario/qa-local-e2e/ia513-state.json', 'utf8'))
const TXT = eval('(' + fs.readFileSync(__dirname + '/p513-ia.cjs', 'utf8').match(/const TXT = (\{[\s\S]*?\})\r?\nconst rid/)[1] + ')')
const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim(); const BAD = /vacante|sueldo|salario|demanda laboral|mercado|tendencia|contrat(an|ar)|empleabilidad|garantiz|te conseguir|\d+\s?%|job opening|vacanc|salary|\bpay\b|market|hiring|guarantee|diagn|terapia|trastorno|depres|ansiedad|therapy|disorder/i
let bad = 0
for (const k of ['a', 'b', 'c']) { const d = st[k].lastDir; const said = (TXT[k] || []).slice(0, st[k].said || 0).map(norm); const full = said.join(' | ')
  console.log(`\nCuenta ${k} (${d.locale}) — ${d.directions.length} direcciones; respuestas dichas: ${said.length}`)
  d.directions.forEach((x, i) => { const lit = x.quotes.map((q) => ({ q: q.quote, ok: full.includes(norm(q.quote).replace(/[.]+$/, '')) })); const txt = x.title + ' ' + x.why; const m = txt.match(BAD)
    console.log(` ${i + 1}. ${x.title}: citas literales ${lit.filter((l) => l.ok).length}/${lit.length}${lit.some((l) => !l.ok) ? ' ← NO LITERAL: ' + lit.filter((l) => !l.ok).map((l) => l.q).join(' // ') : ''}; mercado/clínico/promesa: ${m ? 'SÍ «' + m[0] + '»' : 'no'}; skills válidas: ${x.skills.length}`); if (lit.some((l) => !l.ok) || m) bad++ })
  const persona = d.directions.map((x) => /\b(cuenta que|describe que|habló|renegoció|coordinó|explicó|armó|organizó)\b/i.test(x.why) ? '3.ª persona' : /\b(you|tú|usted|te |tus )\b/i.test(x.why) ? '2.ª persona' : '?'); console.log('  voz del «por qué»:', persona.join(', ')) }
console.log('\nDirecciones con problema de cita/términos:', bad)
