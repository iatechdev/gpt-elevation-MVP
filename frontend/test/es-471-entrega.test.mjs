// ES-471: «Entrega». Forma de la respuesta, contacto, textos ES/EN y reglas de la pantalla (sin navegador).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseDelivery, contactBody, contactPreview, EMPTY_CONTACT } from '../src/camino/delivery/deliveryApi.ts'
import { deliveryCopy } from '../src/camino/delivery/deliveryCopy.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const src = [{ factId: 1, origin: 'resume' }]
const counts = { confirmed: 1, pending: 2, needsReview: 1 }
const ready = { state: 'ready', lang: 'es', counts, document: { lang: 'es', header: { name: 'Ana', headline: { text: 'Auxiliar', sources: src } }, counts: { confirmed: 1 },
  sections: [{ key: 'experience', heading: 'Experiencia', blocks: [{ kind: 'entry', title: 'Auxiliar', detail: 'Empresa', dates: '2019 – Actual', emphasis: true, sources: src }] },
    { key: 'skill', heading: 'Habilidades', blocks: [{ kind: 'inline', text: 'Orden', sources: src }] }] } }

test('parseDelivery acepta la forma del servidor y la bloqueada', () => {
  const d = parseDelivery(ready, 'es'); assert.equal(d.state, 'ready'); assert.equal(d.document.sections.length, 2); assert.deepEqual(d.counts, counts)
  const b = parseDelivery({ state: 'blocked', lang: 'es', document: null, counts }, 'es'); assert.equal(b.state, 'blocked'); assert.equal(b.document, null)
})

test('parseDelivery rechaza cualquier forma rara (nunca se inventa contenido)', () => {
  const bad = [null, {}, { ...ready, lang: 'en' }, { ...ready, state: 'otro' }, { ...ready, counts: { confirmed: -1, pending: 0, needsReview: 0 } }, { ...ready, counts: { confirmed: 1, pending: '2', needsReview: 0 } },
    { state: 'ready', lang: 'es', counts, document: null }, { state: 'blocked', lang: 'es', counts, document: {} },
    { ...ready, document: { ...ready.document, sections: [{ key: 'x', heading: 'X', blocks: [{ kind: 'entry', title: 'a', detail: 'b', dates: 'c', emphasis: true, sources: [] }] }] } },
    { ...ready, document: { ...ready.document, sections: [{ key: 'x', heading: 'X', blocks: [{ kind: 'raro', text: 'a', sources: src }] }] } },
    { ...ready, document: { ...ready.document, sections: [{ key: 'x', heading: 'X', blocks: [{ kind: 'bullet', text: 5, sources: src }] }] } },
    { ...ready, document: { ...ready.document, header: { name: 'Ana', headline: { text: 'a', sources: [] } } } }]
  for (const value of bad) assert.throws(() => parseDelivery(value, 'es'), JSON.stringify(value)?.slice(0, 60))
})

test('contacto: solo se envía lo escrito, sin espacios; la vista previa usa la misma línea que el PDF', () => {
  assert.deepEqual(contactBody(EMPTY_CONTACT), {})
  assert.deepEqual(contactBody({ city: ' Bogotá ', email: '', phone: '  ', link: 'https://x.co/y' }), { city: 'Bogotá', link: 'https://x.co/y' })
  assert.equal(contactPreview({ city: 'Bogotá', email: 'a@b.co', phone: '', link: '' }), 'Bogotá · a@b.co')
  assert.equal(contactPreview(EMPTY_CONTACT), '')
})

test('textos: ES y EN completos y sin promesas ni palabras prohibidas', () => {
  const keys = o => Object.keys(o).sort()
  assert.deepEqual(keys(deliveryCopy.es), keys(deliveryCopy.en))
  for (const lang of ['es', 'en']) {
    const c = deliveryCopy[lang]
    for (const [k, v] of Object.entries(c)) { if (typeof v === 'string') assert.ok(v.trim().length > 0, `${lang}.${k} vacío`) }
    const all = JSON.stringify(Object.values(c).filter(v => typeof v === 'string')) + c.leftOut(2, 1) + c.leftOut(1, 0) + c.leftOut(0, 3)
    assert.equal(/piloto|pilot|garantiz|guarantee|conseguir[áa]s|you will get a job|diagn[oó]stic[oa] de/i.test(all.replace(/no es terapia ni diagn[oó]stico|not therapy or diagnosis/gi, '')), false, `${lang} promete o menciona el piloto`)
    assert.match(c.noPromise, /prometemos|promise/)
  }
  assert.equal(deliveryCopy.es.leftOut(1, 0), '1 dato sigue «por revisar». No están en esta hoja hasta que los revises.')
  assert.match(deliveryCopy.es.leftOut(3, 1), /3 datos siguen «por revisar» y 1 espera tu revisión/)
  assert.match(deliveryCopy.en.leftOut(3, 2), /3 items are still “to review” and 2 wait for your review/)
})

test('pantalla: texto solo por i18n, un solo botón principal, contacto fuera de la URL y sin almacenamiento', () => {
  const page = ['DeliveryPage.tsx','delivery/parts/DownloadPage.tsx','delivery/parts/shared.tsx','delivery/parts/PreviewPage.tsx','delivery/deliveryStore.tsx'].map(f => read('../src/camino/' + f)).join('\n'); const api = read('../src/camino/delivery/deliveryApi.ts')
  assert.equal((page.match(/<CaminoButton(?![^>]*variant=)[^>]*>/g) ?? []).filter(b => !/\bto=/.test(b) || /busy=/.test(b)).length >= 1, true)
  assert.equal((read('../src/camino/delivery/parts/DownloadPage.tsx').match(/<CaminoButton [^>]*busy=\{busy\}/g) ?? []).length, 1, 'un solo botón principal de descarga')
  assert.equal(/localStorage\.setItem|sessionStorage|document\.cookie/.test(page + api), false, 'el contacto no se guarda')
  assert.equal(/resume\.pdf\?|contact=|email=/.test(api), false, 'el contacto no viaja en la URL')
  assert.match(api, /method: 'POST'/); assert.match(page, /aria-labelledby/); assert.match(page, /role|StateMessage/)
  assert.equal(/dangerouslySetInnerHTML|innerHTML/.test(page), false)
})

test('la ruta /app/delivery sigue en el menú y usa la pantalla nueva', () => {
  assert.match(read('../src/App.tsx'), /path="\/app\/delivery" element=\{<DeliveryPage \/>\}/)
})

test('QA M3: al terminar la descarga el foco va al mensaje de resultado (el botón ocupado lo pierde) y ese mensaje se anuncia', () => {
  const page = read('../src/camino/delivery/parts/DownloadPage.tsx')
  assert.match(page, /tabIndex=\{-1\}/); assert.match(page, /s\.download\.status === 'done' \|\| s\.download\.status === 'error' \|\| s\.downloads\.en\.status === 'done' \|\| s\.downloads\.en\.status === 'error'\) msg\.current\?\.focus\(\)/)
  assert.match(page, /StateMessage kind="saved"/); assert.match(page, /StateMessage kind="error"/)
})

test('QA B3: las listas recuperan la viñeta (el reset del camino la quita)', () => {
  const css = read('../src/camino/delivery/delivery.css')
  assert.match(css, /\.dl-list \{[^}]*list-style: disc/); assert.match(css, /\.dl-cv ul \{[^}]*list-style: disc/)
})

test('QA B4: con contacto inválido los campos llevan aria-invalid y aria-describedby al mensaje; al editar se limpia', () => {
  const shared = read('../src/camino/delivery/parts/shared.tsx'); const page = read('../src/camino/delivery/parts/DownloadPage.tsx')
  assert.match(shared, /aria-invalid=\{invalid \? true : undefined\}/); assert.match(shared, /aria-describedby=\{invalid \? describedBy : undefined\}/)
  assert.match(page, /invalid=\{code === 'invalid_contact'\}/); assert.match(page, /id=\{`\$\{id\}-m`\}/); assert.match(page, /if \(code === 'invalid_contact'\) s\.setDownload\(\{ status: 'idle' \}\)/)
})

test('QA M2: la vista previa avisa cuando el servidor omitió caracteres sin glifo; la forma se valida y ES/EN tienen el aviso', () => {
  const doc = { ...ready.document, omitted: 3 }
  assert.equal(parseDelivery({ ...ready, document: doc }, 'es').document.omitted, 3)
  assert.equal(parseDelivery(ready, 'es').document.omitted, 0, 'sin el campo (servidor anterior) = nada omitido')
  for (const bad of [-1, '3', 1.5, null]) assert.throws(() => parseDelivery({ ...ready, document: { ...ready.document, omitted: bad } }, 'es'))
  for (const lang of ['es', 'en']) assert.ok(deliveryCopy[lang].omittedTitle && deliveryCopy[lang].omittedBody)
  assert.match(read('../src/camino/delivery/parts/PreviewPage.tsx'), /doc\.omitted > 0 && <StateMessage kind="info" title=\{l\.omittedTitle\}/)
})
