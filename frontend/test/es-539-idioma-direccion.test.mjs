// ES-539: el idioma no cambia solo al actualizar la hoja de una cuenta en curso, y la dirección elegida se marca «por revisar» cuando cambian las respuestas o el mapa.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const starter = read('../src/context/resume/ResumeStarter.tsx'); const update = read('../src/context/resume/ResumeUpdatePage.tsx'); const form = read('../src/context/ParticipantContextForm.tsx')

test('idioma: el cambio automático es opt-in y solo el primer arranque (cuenta sin idioma guardado) lo pide', () => {
  assert.match(starter, /allowAutoLanguage = false/, 'por defecto NO cambia el idioma')
  assert.match(starter, /allowAutoLanguage && !languageChosen\(\)/, 'y solo sin elección previa')
  assert.match(form, /allowAutoLanguage=\{!snapshot\?\.context\?\.preferredLanguage\}/, 'solo si la cuenta no tiene idioma guardado')
  assert.doesNotMatch(update, /allowAutoLanguage/, '«Actualizar mi hoja» nunca lo activa')
  assert.match(starter, /kept: true/, 'sin cambio automático: aviso con botón explícito')
})

test('idioma: textos nuevos ES y EN completos y distintos; el botón cuenta como elección', async () => {
  const { resumeEs, resumeEn } = await import('../src/context/resume/resumeCopy.ts')
  for (const key of ['resume_lang_kept_en', 'resume_lang_kept_es', 'resume_lang_switch_en', 'resume_lang_switch_es', 'resume_lang_detected_es', 'resume_lang_detected_en']) {
    assert.ok(resumeEs[key] && resumeEn[key] && resumeEs[key] !== resumeEn[key], key)
  }
  assert.match(resumeEs.resume_lang_detected_en, /no se traducen/); assert.match(resumeEn.resume_lang_detected_es, /not translated/)
  assert.match(resumeEs.resume_lang_kept_en, /siguen en español/); assert.match(resumeEn.resume_lang_kept_es, /stay in English/)
  assert.match(read('../src/context/resume/LanguageChoice.tsx'), /resume_lang_switch_/)
  assert.match(starter, /chooseLang[^\n]*markLanguageChosen\(\)/) // el selector y el botón pasan por chooseLang
  assert.match(update, /resume_lang_detected_\$\{detectedLang\}/, 'la vista previa dice en qué idioma está la hoja')
})

test('dirección: «Confirmar» manda reconfirm con el id elegido y exige que el servidor devuelva ese mismo id', async () => {
  const { confirmDireccion, DireccionError } = await import('../src/skill-map/direccion/direccionApi.ts')
  const seen = []
  const fetcher = (body, status = 200) => async (url, init) => { seen.push({ url, init }); return new Response(JSON.stringify(body), { status }) }
  await confirmDireccion({ baseUrl: 'http://x', token: 't', fetcher: fetcher({ chosenId: 'd-1', decided: true }) }, 'd-1')
  assert.equal(seen[0].url, 'http://x/api/skill-map/directions/choice'); assert.equal(seen[0].init.method, 'PUT')
  assert.deepEqual(JSON.parse(seen[0].init.body), { directionId: 'd-1', reconfirm: true })
  await assert.rejects(() => confirmDireccion({ baseUrl: '', token: 't', fetcher: fetcher({ chosenId: 'otra', decided: true }) }, 'd-1'), DireccionError)
  await assert.rejects(() => confirmDireccion({ baseUrl: '', token: 't', fetcher: fetcher({ code: 'direction_not_chosen' }, 409) }, 'd-1'), (e) => e.kind === 'busy')
})

test('dirección: los textos nuevos existen en ES y EN', async () => {
  const { direccionCopy } = await import('../src/skill-map/direccion/direccionCopy.ts')
  for (const key of ['staleT', 'staleB', 'confirm', 'confirmedT', 'delStaleT', 'delStaleB', 'delReview']) assert.ok(direccionCopy.es[key] && direccionCopy.en[key] && direccionCopy.es[key] !== direccionCopy.en[key], key)
})

test('dirección: por revisar, «Dirección» no dice «elegida» en verde y Entrega no ofrece la frase base', () => {
  const page = read('../src/skill-map/direccion/DireccionPage.tsx'); const del = read('../src/camino/delivery/direction.tsx')
  assert.match(page, /const stale = chosen !== null && data\.state === 'for_review' && data\.consent/)
  assert.match(page, /\{stale\s*\n?\s*\? <>?\s*\n?\s*<StateMessage kind="info" title=\{c\.staleT\}/, 'el aviso de revisión va en lugar del mensaje verde') // ES-559: con el detalle de lo que cambió debajo
  assert.match(page, /confirmDireccion\(opts\(\), data\.chosenId\)/); assert.match(page, /review[^\n]*state = 'ready'/) // elegir otra estando por revisar también confirma
  assert.match(del, /stale: Boolean\(chosen\) && state\.state === 'for_review' && state\.consent/)
  assert.match(del, /info\.chosen && info\.stale\) \{/); assert.match(del, /info\.chosen \|\| info\.stale\) return null/)
  assert.match(del, /DirectionGate/); assert.match(del, /c\.blockT/, 'ES-552: por revisar SÍ bloquea Entrega (ver es-552-direccion-revisar.test.mjs)')
})

test('O589-1: tras «Actualizar» el aviso con botón se ve en la pantalla de cambios y nunca cambia solo', () => {
  const u = update
  assert.match(u, /detectedLang !== \(lang === 'en' \? 'en' : 'es'\)[\s\S]*rs-lang-notice[\s\S]*markLanguageChosen\(\); setLang\(detectedLang\)/)
  assert.doesNotMatch(u, /allowAutoLanguage/)
})

test('O589-2: los fallos al confirmar tienen texto propio y «Reintentar» confirma, no pide IA', () => {
  const page = read('../src/skill-map/direccion/DireccionPage.tsx'), copy = read('../src/skill-map/direccion/direccionCopy.ts')
  assert.match(page, /confirmFail && <StateMessage[\s\S]*onClick=\{\(\) => void confirmChosen\(\)\}[\s\S]*c\.retry/)
  assert.doesNotMatch(page.slice(page.indexOf('confirmFail && <StateMessage'), page.indexOf('{stale', page.indexOf('confirmFail && <StateMessage'))), /ask\(|askButton/)
  assert.match(page, /const confirmFailed = [\s\S]*kind === 'consent'[\s\S]*'busy' \|\| kind === 'not_found' \? 'changed' : 'retry'/)
  for (const key of ['cfErrT', 'cfErrB', 'cfChgT', 'cfChgB', 'cfReload']) assert.equal(copy.split(`${key}:`).length, 4, key) // tipo + ES + EN
  assert.match(copy, /No pudimos confirmar tu dirección/); assert.match(copy, /We couldn’t confirm your direction/)
})
