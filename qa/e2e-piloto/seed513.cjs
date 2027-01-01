// Siembra LOCAL con los módulos del propio backend (sin IA): catálogo publicado sintético y un dato confirmado de la hoja. Uso: node seed513.cjs catalog | fact <userId> | (env: DB)
const fs = require('fs'); const D = 'C:/Users/Usuario/tools/qa513'
Object.assign(process.env, JSON.parse(fs.readFileSync(D + '/secrets.json')), { DATABASE_URL: `postgres://elevation:localpw513@127.0.0.1:54513/${process.env.DB || 'e513'}`, DB_SSL: 'false' })
const root = process.env.BACKEND || D + '/head/backend'; process.chdir(root); const [cmd, arg] = process.argv.slice(2)
;(async () => { const { sequelize } = require(root + '/database')
  if (cmd === 'catalog') { const catalog = require(root + '/utils/skillCatalog'); const levels = Object.fromEntries([1, 2, 3, 4].map((k) => [k, { es: `nivel ${k}`, en: `level ${k}` }]))
    const def = (es, en) => ({ type: 'transversal', labels: { es, en }, rubric: { levels, source: 'Fuente sintetica', verifiedBy: 'Revisor sintetico', verifiedAt: '2026-10-01' } })
    const d = await catalog.createDraft(); for (const [k, es, en] of [['comunicacion', 'Comunicación', 'Communication'], ['organizacion', 'Organización', 'Organization'], ['analisis', 'Análisis', 'Analysis'], ['equipo', 'Trabajo en equipo', 'Teamwork']]) await catalog.upsertSkill(d.id, k, def(es, en))
    await catalog.publish(d.id, 1); console.log('catálogo publicado') }
  if (cmd === 'fact') { const facts = require(root + '/utils/resumeFacts'); await facts.addFact(+arg, { requestId: 'qa-fact-' + arg, kind: 'achievement', value: { text: 'Ordené el archivo del área ' + arg } }); await facts.addFact(+arg, { requestId: 'qa-exp-' + arg, kind: 'experience', value: { role: 'Coordinadora de bodega', organization: 'Empresa Ficticia', startYear: 2018, endYear: 2022 } }); console.log('dato confirmado sembrado', arg) }
  await sequelize.close() })().catch((e) => { console.log('ERR', e.message); process.exit(1) })
