// [QA-Claude-3] depuración puntual de #589: qué ve la persona cuando «Confirmar» recibe 403/404/409/500
const L = require('./lib3.cjs'); const { mk, open, sleep } = L
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const dir = (title, id) => ({ id, title, why: 'Contaste que armabas los turnos del equipo.', quotes: [{ quote: 'Armé el cuadro de turnos' }], skills: [{ skillKey: 'organizacion', label: { es: 'Organización', en: 'Organization' } }] })
;(async () => {
  await L.DB.connect(); await L.launch(); const srv = await L.serve(); const U = await mk('user', 'P-539e')
  for (const status of [403, 404, 409, 500]) {
    const p = await open(U, { lang: 'es', url: '/app/skill-map/direccion', wait: 0, routes: async pg => {
      await pg.route('**/api/skill-map/directions', r => r.request().method() === 'GET' ? json(r, { consent: true, answers: 5, minAnswers: 3, capacities: 2, decided: true, state: 'for_review', version: 1, locale: 'es', generatedAt: '2026-12-27T10:00:00Z', directions: [dir('Coordinación de turnos de un equipo', 'd-aaaaaaaaaaaa'), dir('Orden y archivo de información', 'd-bbbbbbbbbbbb')], chosenId: 'd-aaaaaaaaaaaa', chosen: { id: 'd-aaaaaaaaaaaa', title: 'x' } }) : json(r, {}, 500))
      await pg.route('**/api/skill-map/directions/choice', r => json(r, { code: status === 403 ? 'source_consent_required' : status === 409 ? 'direction_not_chosen' : 'sim' }, status)) } })
    await p.waitForSelector('article'); await p.getByRole('button', { name: 'Confirmar esta dirección' }).click(); await sleep(1000)
    const t = await p.evaluate(() => document.body.innerText); const i = t.indexOf('Mi camino'); console.log(`=== ${status} ===\n` + t.slice(i, i + 700).replace(/\n+/g, ' | ')); await p.c.close() }
  srv.close(); await L.done(); process.exit(0)
})().catch(e => { console.error('FALLO', e); process.exit(1) })
