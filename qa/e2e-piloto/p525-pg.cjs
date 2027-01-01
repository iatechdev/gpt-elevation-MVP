// ES-525 (PR 570) QA: casos de borde con servidor REAL + Postgres REAL (IA doblada, 0 IA real). Datos sintéticos. Versión para la cabeza 04488753.
//   QA525_DB=postgres://elevation:<pw>@127.0.0.1:<port>/postgres DATA_RIGHTS_ENABLED=true node --test test/integration/p525-pg.cjs   (copiar a backend/test/integration)
const { test } = require('node:test'); const assert = require('node:assert/strict'); const { startRealApi } = require('../support/realApi.cjs')
const ctx = (extra = {}) => ({ preferredLanguage: 'es', residenceCountry: null, targetMarket: null, timeZone: null, profession: 'Diseñadora', interests: null, availabilityMinutesPerWeek: null, careerGoal: null, careerConstraints: null, sector: null, totalYearsExperience: null, experience: [], education: [], declaredSkills: [], languages: [], ...extra })
const EXP = { role: 'Diseñadora', organization: 'Estudio Norte', startYear: 2020, endYear: null, isCurrent: true }
test('ES-525 QA: borrador, edición, resurrección, concurrencia, contacto, aislamiento, exportación y borrado', { timeout: 600000 }, async (t) => {
  const { http, mkUser, q } = await startRealApi(t, { envVar: 'QA525_DB', prefix: 'qa525' })
  const facts = require('../../utils/resumeFacts'); const ParticipantContext = require('../../ParticipantContext'); const { encriptarV2 } = require('../../utils/crypto'); const { sequelize } = require('../../database')
  const ver = async (w) => { const g = await http(w, 'GET', '/api/user/context'); return g.body?.version ?? g.body?.context?.version ?? 0 }
  const save = async (w, c, a = 'continue', v) => http(w, 'PUT', '/api/user/context', { schemaVersion: 2, expectedVersion: v ?? (await ver(w)), action: a, context: c })
  const step1 = async (w) => (await http(w, 'GET', '/api/user/camino')).body.steps[0]; const list = async (w) => (await http(w, 'GET', '/api/user/resume-facts')).body.facts
  const conf = async (w) => (await list(w)).filter((f) => f.status === 'confirmed' || f.status === 'corrected')
  const seed = (w, c, completed = true) => ParticipantContext.create({ UserId: w.id, version: 1, completedAt: completed ? new Date() : null, content: encriptarV2(JSON.stringify(c)) })
  const release = async (w, v) => { const tx = await sequelize.transaction(); await facts.releaseForResume(w.id, v, tx); await tx.commit() }
  const R = []; const rec = (label, ok, d = '') => { R.push([label, ok]); console.log((ok ? 'OK    ' : 'FALLA ') + label + (d ? '  | ' + String(d).slice(0, 300) : '')) }
  const A = await mkUser('user'); const B = await mkUser('user')
  const sug = (o) => ({ experience: o.experience || [], education: [], declaredSkills: o.skills || [], languages: [] })
  const ghost = { role: 'Gerente', organization: 'Empresa Fantasma', startYear: 2015, endYear: 2017, isCurrent: false }

  // 1. Solo lo guardado explícitamente
  await facts.recordSuggestions(A.id, sug({ experience: [{ role: 'Analista', organization: 'Otra SAS', startYear: 2018, endYear: 2019, isCurrent: false }], skills: [{ name: 'Excel', support: null }] }), 3)
  rec('sugerencias sin confirmar no cuentan (paso 1 en curso)', (await step1(A)).state === 'now')
  let r = await save(A, ctx({ experience: [EXP] }), 'save_draft'); rec('BORRADOR (save_draft) NO confirma nada ni adelanta el paso 1', r.status === 200 && (await conf(A)).length === 0 && (await step1(A)).state === 'now', `${r.status} confirmados=${(await conf(A)).length}`)
  r = await save(A, ctx({ experience: [EXP] }), 'continue'); rec('guardar con «continuar» confirma 1 dato «Lo dijiste tú» y el paso 1 queda listo', r.status === 200 && (await conf(A)).filter((f) => f.origin === 'person').length === 1 && (await step1(A)).state === 'done', r.status)
  rec('las sugerencias de la hoja siguen «suggested»', (await list(A)).filter((f) => f.origin === 'resume').every((f) => f.status === 'suggested'))
  const cuenta = await http(A, 'GET', '/api/user/context'); rec('INFO: forma de GET contexto (para QA) → ' + Object.keys(cuenta.body || {}).join(','), true)

  // 2. Resurrección: la persona QUITÓ una sugerencia de la hoja (que está también en su perfil) y luego borra la hoja / retira el permiso
  const C = await mkUser('user'); await facts.recordSuggestions(C.id, sug({ experience: [ghost] }), 5); await save(C, ctx({ experience: [ghost] }), 'continue')
  let lc = await list(C); const g = lc.find((f) => f.value.organization === 'Empresa Fantasma'); rec('hoja + perfil con el mismo dato: queda UNO (sugerido), no se confirma solo', lc.length === 1 && g.status === 'suggested', JSON.stringify(lc.map((f) => [f.origin, f.status])))
  await http(C, 'PATCH', `/api/user/resume-facts/${g.id}`, { action: 'remove', expectedVersion: g.version }); rec('tras quitarlo, el paso 1 no avanza', (await step1(C)).state === 'now')
  await release(C, 5); const a2 = await step1(C); lc = await list(C)
  rec('TRAS BORRAR LA HOJA no resucita lo que la persona quitó (paso 1 en curso, 0 confirmados)', a2.state === 'now' && (await conf(C)).length === 0, JSON.stringify({ a2, facts: lc.map((f) => [f.origin, f.status, f.value.organization]) }))
  const C2 = await mkUser('user'); await facts.recordSuggestions(C2.id, sug({ experience: [ghost] }), 6); await save(C2, ctx({ experience: [ghost] }), 'continue')
  const g2 = (await list(C2)).find((f) => f.value.organization === 'Empresa Fantasma'); await http(C2, 'PATCH', `/api/user/resume-facts/${g2.id}`, { action: 'remove', expectedVersion: g2.version }); await release(C2, 6)
  await save(C2, ctx({ experience: [ghost], profession: 'Otra' }), 'continue'); rec('GUARDAR el perfil tras borrar la hoja no resucita lo quitado', (await conf(C2)).length === 0, JSON.stringify((await list(C2)).map((f) => [f.origin, f.status])))
  // 2b. Lo quitado en «Lo que entendimos» sobre un dato escrito a mano NO vuelve al guardar de nuevo
  const D0 = await mkUser('user'); await save(D0, ctx({ experience: [EXP] }), 'continue'); const e0 = (await list(D0))[0]; await http(D0, 'PATCH', `/api/user/resume-facts/${e0.id}`, { action: 'remove', expectedVersion: e0.version })
  await save(D0, ctx({ experience: [EXP], profession: 'X' }), 'continue'); rec('dato de mano quitado en «Lo que entendimos» sigue quitado al guardar de nuevo el perfil', (await conf(D0)).length === 0, JSON.stringify((await list(D0)).map((f) => f.status)))
  await http(D0, 'GET', '/api/user/camino'); rec('… y tampoco por consultar el camino', (await conf(D0)).length === 0)

  // 3. Cuenta antigua: recuperación, idempotencia, concurrencia, borrador antiguo no cuenta
  const D = await mkUser('user'); await seed(D, ctx({ experience: [EXP], education: [{ kind: 'education', title: 'Diseño Industrial', institution: null, year: 2016 }], languages: [{ name: 'Español', level: 'nativo' }] }))
  const rs = await Promise.all(Array.from({ length: 12 }, () => http(D, 'GET', '/api/user/camino'))); const fl = await list(D)
  rec('concurrencia: 12 consultas simultáneas → todas 200 y 3 datos exactos', rs.every((x) => x.status === 200) && fl.length === 3, JSON.stringify({ st: [...new Set(rs.map((x) => x.status))], n: fl.length }))
  rec('sin huellas duplicadas en la base', (await q(`SELECT fingerprint FROM "ResumeFacts" WHERE "UserId"=$1 GROUP BY fingerprint HAVING count(*)>1`, [D.id])).length === 0)
  const v1 = JSON.stringify(await list(D)); await http(D, 'GET', '/api/user/camino'); rec('idempotente: otra consulta no cambia nada', JSON.stringify(await list(D)) === v1)
  const Dd = await mkUser('user'); await seed(Dd, ctx({ experience: [EXP] }), false); await http(Dd, 'GET', '/api/user/camino'); rec('cuenta antigua con BORRADOR (sin completar) no se adopta', (await conf(Dd)).length === 0 && (await step1(Dd)).state === 'now')
  const E = await mkUser('user'); const v0 = await ver(E); const puts = await Promise.all(Array.from({ length: 8 }, () => save(E, ctx({ experience: [EXP] }), 'continue', v0))); const gets = await Promise.all(Array.from({ length: 8 }, () => http(E, 'GET', '/api/user/camino')))
  rec('8 guardados + 8 consultas a la vez: sin 5xx y 1 dato', [...puts, ...gets].every((x) => x.status < 500) && (await list(E)).length === 1, JSON.stringify({ puts: puts.map((x) => x.status), n: (await list(E)).length }))

  // 4. Editar / quitar en el perfil se refleja
  const F = await mkUser('user'); await save(F, ctx({ experience: [EXP], languages: [{ name: 'Inglés', level: 'avanzado' }] }), 'continue')
  await save(F, ctx({ experience: [{ ...EXP, organization: 'Estudio Sur' }], languages: [] }), 'continue'); const ff = await list(F); const cf = ff.filter((f) => f.status === 'confirmed')
  rec('editar la organización y quitar el idioma en el perfil: 1 dato confirmado (Estudio Sur); lo viejo queda «quitado»', cf.length === 1 && cf[0].value.organization === 'Estudio Sur', JSON.stringify(ff.map((f) => [f.kind, f.status, f.value.organization || f.value.name])))
  rec('el paso 1 sigue listo tras editar', (await step1(F)).state === 'done')
  await save(F, ctx({ experience: [EXP] }), 'continue'); rec('volver a escribir lo quitado en el perfil lo reactiva (sin duplicar)', (await list(F)).filter((f) => f.value.organization === 'Estudio Norte' && f.status === 'confirmed').length === 1, JSON.stringify((await list(F)).map((f) => [f.status, f.value.organization])))
  // 4b. lo que la persona corrigió en «Lo que entendimos» manda
  const F2 = await mkUser('user'); await save(F2, ctx({ experience: [EXP] }), 'continue'); const fx = (await list(F2))[0]
  const cor = await http(F2, 'PATCH', `/api/user/resume-facts/${fx.id}`, { action: 'correct', expectedVersion: fx.version, value: { ...EXP, organization: 'Corregido SAS' } }); rec('corregir en «Lo que entendimos»: 200', cor.status === 200, cor.status)
  await save(F2, ctx({ experience: [] }), 'continue'); const f2 = await list(F2); rec('quitar del perfil NO borra lo que la persona corrigió después (sigue «Corregido SAS»)', f2.some((f) => f.value.organization === 'Corregido SAS' && f.status !== 'removed'), JSON.stringify(f2.map((f) => [f.status, f.value.organization])))
  // 4c. quitar TODO del perfil → paso 1
  const F3 = await mkUser('user'); await save(F3, ctx({ experience: [EXP] }), 'continue'); await save(F3, ctx({ experience: [] }), 'continue'); rec('quitar todo del perfil: paso 1 vuelve a «en curso» (sin datos fantasma)', (await step1(F3)).state === 'now' && (await conf(F3)).length === 0, JSON.stringify(await step1(F3)))
  await http(F3, 'GET', '/api/user/camino'); rec('… y consultar el camino no los revive', (await conf(F3)).length === 0)

  // 5. Contacto
  const G = await mkUser('user'); await save(G, ctx({ experience: [{ role: 'Escribe a ana@example.test', organization: 'Org', startYear: 2020, endYear: null, isCurrent: true }, { role: 'Llámame', organization: '+57 300 123 4567', startYear: 2020, endYear: null, isCurrent: true }], education: [{ kind: 'education', title: 'ver linkedin.com/in/ana', institution: null, year: null }], declaredSkills: [{ name: 'https://ana.example.test', support: null, resumeVersion: null }] }), 'continue')
  rec('correo, teléfono, URL y red social no se vuelven datos confirmados', (await list(G)).length === 0, JSON.stringify((await list(G)).map((f) => f.value)))

  // 6. Aislamiento
  rec('B no ve nada de A y su paso 1 sigue en curso', (await list(B)).length === 0 && (await step1(B)).state === 'now')
  const cross = await http(B, 'PATCH', `/api/user/resume-facts/${(await list(A))[0].id}`, { action: 'remove', expectedVersion: 1 }); rec('B no puede cambiar un dato de A (ID ajeno)', cross.status === 404 || cross.status === 403, cross.status)
  // 7. Solo profesión
  const H = await mkUser('user'); const rp = await save(H, ctx({ profession: 'Diseñadora', interests: 'Música' }), 'continue'); rec('solo profesión/intereses: guarda 200, 0 datos, paso 1 en curso', rp.status === 200 && (await list(H)).length === 0 && (await step1(H)).state === 'now')
  // 8. Exportación y eliminación
  const exp = await http(A, 'POST', '/api/exports/preview', { type: 'personal', locale: 'es' }); rec('exportación personal incluye el dato escrito a mano (Estudio Norte)', exp.status < 300 && JSON.stringify(exp.body).includes('Estudio Norte'), exp.status)
  const del = await http(A, 'POST', '/api/account/deletion-requests', { confirm: true }); rec('eliminar cuenta: solicitud aceptada (202)', del.status === 202 || del.status === 200, del.status)
  const bad = R.filter(([, ok]) => !ok); console.log(`\nRESUMEN p525: ${R.length - bad.length}/${R.length} OK`); bad.forEach(([l]) => console.log('FALLA:', l))
})
