// ES-525 (PR 570) QA: casos de borde con servidor REAL + Postgres REAL (IA doblada, 0 IA real). Datos sintéticos.
//   QA525_DB=postgres://elevation:<pw>@127.0.0.1:<port>/postgres node --test test/integration/p525-pg.cjs   (copiar a backend/test/integration)
const { test } = require('node:test'); const assert = require('node:assert/strict'); const { startRealApi } = require('../support/realApi.cjs')
const ctx = (extra = {}) => ({ preferredLanguage: 'es', residenceCountry: null, targetMarket: null, timeZone: null, profession: 'Diseñadora', interests: null, availabilityMinutesPerWeek: null, careerGoal: null, careerConstraints: null, sector: null, totalYearsExperience: null, experience: [], education: [], declaredSkills: [], languages: [], ...extra })
const EXP = { role: 'Diseñadora', organization: 'Estudio Norte', startYear: 2020, endYear: null, isCurrent: true }
test('ES-525 QA: recuperación, resurrección, concurrencia, contacto, aislamiento, exportación y borrado', { timeout: 600000 }, async (t) => {
  process.env.QA525_DB ??= ''; const { http, mkUser, q } = await startRealApi(t, { envVar: 'QA525_DB', prefix: 'qa525' })
  const facts = require('../../utils/resumeFacts'); const ParticipantContext = require('../../ParticipantContext'); const { encriptarV2 } = require('../../utils/crypto')
  const save = (w, c, v, a = 'continue') => http(w, 'PUT', '/api/user/context', { schemaVersion: 2, expectedVersion: v, action: a, context: c })
  const step1 = async (w) => (await http(w, 'GET', '/api/user/camino')).body.steps[0]; const list = async (w) => (await http(w, 'GET', '/api/user/resume-facts')).body.facts
  const seed = (w, c) => ParticipantContext.create({ UserId: w.id, version: 1, completedAt: new Date(), content: encriptarV2(JSON.stringify(c)) })
  const R = []; const rec = (label, ok, d = '') => { R.push([label, ok]); console.log((ok ? 'OK    ' : 'FALLA ') + label + (d ? '  | ' + String(d).slice(0, 300) : '')) }
  const A = await mkUser('user'); const B = await mkUser('user')

  // 1. Solo lo guardado: un borrador (save_draft) también cuenta (decisión del PR); sugerencias sin confirmar NO.
  await facts.recordSuggestions(A.id, { experience: [{ role: 'Analista', organization: 'Otra SAS', startYear: 2018, endYear: 2019, isCurrent: false }], education: [], declaredSkills: [{ name: 'Excel', support: null }], languages: [] }, 3)
  assert.equal((await step1(A)).state, 'now'); rec('sugerencias sin confirmar no cuentan (paso 1 sigue en curso)', (await step1(A)).state === 'now')
  let r = await save(A, ctx({ experience: [EXP] }), 0, 'save_draft'); rec('guardar BORRADOR a mano confirma (decisión del PR)', r.status === 200 && (await list(A)).filter((f) => f.origin === 'person' && f.status === 'confirmed').length === 1, r.status)
  rec('las sugerencias de la hoja siguen «suggested» (no se confirmaron solas)', (await list(A)).filter((f) => f.origin === 'resume').every((f) => f.status === 'suggested'))

  // 2. Resurrección tras borrar la hoja: la persona QUITA una sugerencia que venía en su perfil prellenado y borra la hoja.
  const C = await mkUser('user')
  const ghost = { role: 'Gerente', organization: 'Empresa Fantasma', startYear: 2015, endYear: 2017, isCurrent: false }
  await facts.recordSuggestions(C.id, { experience: [ghost], education: [], declaredSkills: [], languages: [] }, 5)
  await save(C, ctx({ experience: [ghost] }), 0, 'save_draft') // perfil prellenado con lo leído de la hoja; ya existe como sugerido → no se duplica
  let lc = await list(C); const g = lc.find((f) => f.value.organization === 'Empresa Fantasma'); rec('dato leído de la hoja y prellenado: queda UNO (sugerido), no se confirma solo', lc.length === 1 && g.status === 'suggested', JSON.stringify(lc.map((f) => [f.origin, f.status])))
  await http(C, 'PATCH', `/api/user/resume-facts/${g.id}`, { action: 'remove', expectedVersion: g.version })
  rec('quitado: step 1 no avanza', (await step1(C)).state === 'now', JSON.stringify(await step1(C)))
  const tx = await (require('../../database').sequelize).transaction(); await facts.releaseForResume(C.id, 5, tx); await tx.commit() // borrar la hoja (o retirar el permiso de lectura con IA)
  const after = await step1(C); lc = await list(C)
  rec('TRAS BORRAR LA HOJA no resucita lo que la persona quitó (paso 1 sigue en curso y 0 datos confirmados)', after.state === 'now' && lc.filter((f) => f.status === 'confirmed').length === 0, JSON.stringify({ after, facts: lc.map((f) => [f.origin, f.status, f.value.organization]) }))

  // 3. Idem pero por GUARDAR otra vez el perfil después de borrar la hoja
  const C2 = await mkUser('user'); await facts.recordSuggestions(C2.id, { experience: [ghost], education: [], declaredSkills: [], languages: [] }, 6); await save(C2, ctx({ experience: [ghost] }), 0, 'save_draft')
  const g2 = (await list(C2)).find((f) => f.value.organization === 'Empresa Fantasma'); await http(C2, 'PATCH', `/api/user/resume-facts/${g2.id}`, { action: 'remove', expectedVersion: g2.version })
  const tx2 = await (require('../../database').sequelize).transaction(); await facts.releaseForResume(C2.id, 6, tx2); await tx2.commit()
  await save(C2, ctx({ experience: [ghost], profession: 'Otra' }), 1, 'save_draft')
  rec('GUARDAR el perfil tras borrar la hoja no resucita lo quitado', (await list(C2)).filter((f) => f.status === 'confirmed').length === 0, JSON.stringify((await list(C2)).map((f) => [f.origin, f.status])))

  // 4. Cuenta antigua: recuperación idempotente y en concurrencia
  const D = await mkUser('user'); await seed(D, ctx({ experience: [EXP], education: [{ kind: 'education', title: 'Diseño Industrial', institution: null, year: 2016 }], languages: [{ name: 'Español', level: 'nativo' }] }))
  const rs = await Promise.all(Array.from({ length: 12 }, () => http(D, 'GET', '/api/user/camino'))); const fl = await list(D)
  rec('concurrencia: 12 consultas simultáneas del camino → todas 200 y 3 datos exactos (sin duplicados)', rs.every((x) => x.status === 200) && fl.length === 3, JSON.stringify({ st: rs.map((x) => x.status), n: fl.length }))
  const dup = await q(`SELECT fingerprint, count(*) FROM "ResumeFacts" WHERE "UserId"=$1 GROUP BY fingerprint HAVING count(*)>1`, [D.id]); rec('sin huellas duplicadas en la base', dup.length === 0)
  const E = await mkUser('user'); const puts = await Promise.all(Array.from({ length: 8 }, () => save(E, ctx({ experience: [EXP] }), 0, 'save_draft'))); const gets = await Promise.all(Array.from({ length: 8 }, () => http(E, 'GET', '/api/user/camino')))
  rec('8 guardados + 8 consultas a la vez: sin 5xx, 1 dato', [...puts, ...gets].every((x) => x.status < 500) && (await list(E)).length === 1, JSON.stringify({ puts: puts.map((x) => x.status), gets: gets.map((x) => x.status), n: (await list(E)).length }))
  // idempotencia: segunda consulta no cambia nada
  const v1 = JSON.stringify(await list(D)); await http(D, 'GET', '/api/user/camino'); rec('idempotente: otra consulta no cambia nada', JSON.stringify(await list(D)) === v1)

  // 5. Editar/borrar en el perfil se refleja (sin huérfanos)
  const F = await mkUser('user'); await save(F, ctx({ experience: [EXP], languages: [{ name: 'Inglés', level: 'avanzado' }] }), 0, 'save_draft')
  await save(F, ctx({ experience: [{ ...EXP, organization: 'Estudio Sur' }], languages: [] }), 1, 'save_draft'); const ff = await list(F)
  rec('INFO: editar o quitar en el perfil NO actualiza/borra los datos ya confirmados (quedan los viejos y se suma el nuevo)', true, JSON.stringify(ff.map((f) => [f.kind, f.status, f.value.organization || f.value.name])))
  rec('cuántos datos confirmados tras editar (esperado 1 si se reflejara; huérfanos si >1)', ff.filter((f) => f.status === 'confirmed').length === 1, `n=${ff.filter((f) => f.status === 'confirmed').length}`)

  // 6. Contacto rechazado
  const G = await mkUser('user'); await save(G, ctx({ experience: [{ role: 'Escribe a ana@example.test', organization: 'Org', startYear: 2020, endYear: null, isCurrent: true }, { role: 'Llámame', organization: '+57 300 123 4567', startYear: 2020, endYear: null, isCurrent: true }], education: [{ kind: 'education', title: 'ver linkedin.com/in/ana', institution: null, year: null }], declaredSkills: [{ name: 'https://ana.example.test', support: null, resumeVersion: null }], languages: [] }), 0)
  rec('correo, teléfono, URL y red social no se vuelven datos confirmados', (await list(G)).length === 0, JSON.stringify((await list(G)).map((f) => f.value)))

  // 7. Aislamiento A/B
  rec('B no ve nada de A', (await list(B)).length === 0 && (await step1(B)).state === 'now'); const bs = await http(B, 'GET', `/api/user/resume-facts`); rec('B: lista vacía', bs.body.facts.length === 0)

  // 8. Solo profesión/intereses: no genera datos; el camino dice qué falta
  const H = await mkUser('user'); const rp = await save(H, ctx({ profession: 'Diseñadora', interests: 'Música' }), 0); const c = (await http(H, 'GET', '/api/user/camino')).body
  rec('INFO: solo profesión/intereses → paso 1 sigue en curso (' + JSON.stringify(c.steps[0]) + ')', rp.status === 200 && c.steps[0].state === 'now')

  // 9. Exportación y eliminación cubren los datos confirmados a mano
  const exp = await http(A, 'POST', '/api/exports/preview', { type: 'personal', locale: 'es' }); const txt = JSON.stringify(exp.body)
  rec('exportación personal incluye el dato escrito a mano (Estudio Norte)', exp.status < 300 && txt.includes('Estudio Norte'), exp.status)
  const del = await http(A, 'POST', '/api/account/deletion-requests', { confirm: true }); rec('eliminar cuenta: solicitud aceptada', del.status === 202 || del.status === 200, del.status)
  const left = await q(`SELECT count(*)::int n FROM "ResumeFacts" WHERE "UserId"=$1`, [A.id]); const leftCtx = await q(`SELECT count(*)::int n FROM "ParticipantContexts" WHERE "UserId"=$1`, [A.id]).catch(() => [{ n: 'n/a' }])
  console.log('tras solicitar borrado: ResumeFacts de A =', left[0].n, ' contextos =', leftCtx[0].n)
  const bad = R.filter(([, ok]) => !ok); console.log(`\nRESUMEN p525: ${R.length - bad.length}/${R.length} OK`); bad.forEach(([l]) => console.log('FALLA:', l))
})
