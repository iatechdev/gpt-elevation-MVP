// [QA-Claude-3] PR #601 (ES-549): PDF real de la hoja de vida con los nombres de territorio que salen de shared/skill-territories.json (territoryLabels() real). Datos sintéticos, sin DB ni IA.
// Uso: BACKEND=<dir>/backend node qa/pdf-territorio.cjs  (cwd = backend del checkout a probar)
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64)
const B = process.env.BACKEND; const fs = require('fs'); const path = require('path')
const { buildDocument } = require(B + '/utils/resumeDocument'); const { renderResumePdf } = require(B + '/utils/resumeDeliveryPdf'); const { extractResumeText } = require(B + '/utils/resumePdf'); const { territoryLabels } = require(B + '/utils/skillTerritories')
const F = (id, kind, value) => ({ id, kind, origin: 'resume', status: 'confirmed', value })
const exp = F(1, 'experience', { role: 'Project assistant', organization: 'Example Co', startYear: 2021, endYear: null, isCurrent: true })
const bk = (id, t) => ({ evidenceId: id, version: 1, origin: 'talk', title: t, responsibility: 'Responsabilidad propia ' + id })
const key = (k, es, en, ids, terr) => ({ skillKey: k, labels: { es, en }, evidenceIds: ids.map(i => i), territories: terr, backers: ids.map(i => bk(i, 'Logro ' + i)) })
const names = Object.fromEntries(territoryLabels())
;(async () => { const out = {}; for (const lang of ['es', 'en']) {
  const backing = { achievements: [], achievementsDropped: 0, territoryLabels: names, skills: [key('a', 'Análisis de datos', 'Data analysis', [1], ['con']), key('b', 'Planeación', 'Planning', [2], ['con', 'dir']), key('c', 'Redacción', 'Writing', [3], ['com'])] }
  const doc = buildDocument({ lang, name: 'Ana Test', facts: [exp], backing }); const pdf = await renderResumePdf(doc, lang); const f = path.join(process.env.PDFDIR || '.', 'territorio-' + lang + '.pdf'); fs.writeFileSync(f, pdf)
  const text = await extractResumeText(pdf); out[lang] = { names: Object.fromEntries(Object.entries(names).filter(([k]) => k === 'con' || k === 'dir')), headings: (doc.sections.flatMap(s => s.blocks).map(b => b.heading || b.title).filter(Boolean)), pdfHasNew: /An[aá]lisis y Estrategia|Analysis & Strategy/.test(JSON.stringify(text)), pdfHasOld: /Consultor[ií]a Estrat|Strategy Consulting/.test(JSON.stringify(text)), pdf: f, excerpt: String(typeof text === 'string' ? text : (text.text || JSON.stringify(text))).slice(0, 700) } }
  console.log(JSON.stringify(out, null, 1)) })().catch(e => { console.error(e); process.exit(1) })
