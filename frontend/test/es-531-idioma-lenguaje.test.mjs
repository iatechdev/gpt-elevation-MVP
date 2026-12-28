// ES-531 (HU-05 + HU-06): idioma de la hoja detectado y lenguaje cercano. Diseño aprobado en el comentario 13454 con las condiciones del 13455.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { contextEs, contextEn } from '../src/context/contextCopy.ts'
import { resumeEs, resumeEn } from '../src/context/resume/resumeCopy.ts'
import { caminoCopy } from '../src/camino/copy.ts'
import { backingsCopy } from '../src/skill-map/backings/backingsCopy.ts'
import { mapCopy } from '../src/skill-map/screen/mapCopy.ts'
import { armarCopy } from '../src/skill-map/armar/armarCopy.ts'
import { talkCopy } from '../src/camino/talk/talkCopy.ts'
import { v2Copy } from '../src/camino/delivery/deliveryV2Copy.ts'
import { evidenceEs, evidenceEn } from '../src/evidence/copy.ts'
import { skillMapEs, skillMapEn } from '../src/skill-map/copy.ts'
import { direccionCopy } from '../src/skill-map/direccion/direccionCopy.ts'

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8')
const leaves = value => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(leaves) : []
const ES = [contextEs, resumeEs, caminoCopy.es, backingsCopy.es, mapCopy.es, armarCopy.es, talkCopy.es, v2Copy.es, evidenceEs, skillMapEs, direccionCopy.es].flatMap(leaves)
const EN = [contextEn, resumeEn, caminoCopy.en, backingsCopy.en, mapCopy.en, armarCopy.en, talkCopy.en, v2Copy.en, evidenceEn, skillMapEn, direccionCopy.en].flatMap(leaves)

test('ES-531 HU-05: sin términos sueltos del otro idioma en las pantallas de la persona', () => {
  const inEnglish = /\b(career goal|career interests|career constraints|backings?|confirmed evidence|evidence confirmed)\b/i
  const inSpanish = /respaldo|evidencia confirmada|\b(tu|tus|los|las|una|unos)\s+(hoja|mapa|evidencia)/i
  assert.deepEqual(ES.filter(text => inEnglish.test(text)), [])
  assert.deepEqual(EN.filter(text => inSpanish.test(text)), [])
})

test('ES-531 HU-06: «respaldos» pasa a «ejemplos de tu trabajo» y «evidencia confirmada» a «logro confirmado» (no «verificado»), ES y EN', () => {
  assert.deepEqual(ES.filter(text => /respaldos?\b/i.test(text) && !/respaldar|copias? de respaldo/i.test(text)), [])
  assert.deepEqual(ES.filter(text => /evidencias? confirmadas?/i.test(text)), [])
  assert.deepEqual(EN.filter(text => /\bbackings?\b/i.test(text)), [])
  assert.deepEqual(EN.filter(text => /confirmed evidence/i.test(text)), [])
  assert.equal(caminoCopy.es.confirmBackings, 'Confirmar ejemplos de tu trabajo')
  assert.equal(caminoCopy.en.confirmBackings, 'Confirm examples of your work')
  assert.equal(caminoCopy.es.pendingBackingsN.replace('{n}', '3'), 'Tienes 3 ejemplos de tu trabajo por confirmar')
  assert.equal(evidenceEs['evidence.confirmed_saved'], 'Logro confirmado'); assert.equal(evidenceEn['evidence.confirmed_saved'], 'Achievement confirmed')
  assert.ok(!ES.some(text => /logros? verificados?/i.test(text)) && !EN.some(text => /verified achievement/i.test(text)), '«verificado» daría a entender que alguien lo comprobó')
})

test('ES-531 HU-06: subtítulo en las tres opciones de inicio, honesto con lo que la opción hace, y ejemplos en meta, intereses y restricciones', () => {
  for (const [dict, lang] of [[contextEs, 'es'], [contextEn, 'en']]) {
    for (const key of ['context_personal_help', 'context_professional_help', 'context_soon_help']) assert.ok(dict[key].length > 20 && dict[key].length < 120, `${lang} ${key}`)
    for (const key of ['context_ph_interests', 'context_ph_careerGoal', 'context_ph_careerConstraints']) assert.ok(dict[key].length > 10, `${lang} ${key}`)
    assert.doesNotMatch(Object.values(dict).filter((_, i) => i >= 0).join(' '), /empleo garantizado|guaranteed job/i)
  }
  assert.match(contextEs.context_ph_careerGoal, /^Ej\.:/); assert.match(contextEn.context_ph_careerGoal, /^E\.g\.,/)
  const form = read('../src/context/ParticipantContextForm.tsx')
  assert.match(form, /t\(`context_\$\{value\}_help`\)/); assert.match(form, /aria-describedby=\{`entry-\$\{value\}-help`\}/)
  assert.match(form, /placeholder=\{key === 'profession' \? undefined : t\(`context_ph_\$\{key\}`\)\}/)
})

test('ES-531 HU-06: el paso 1 dice cuál es el entregable (hoja de vida «actualizada», no «mejorada») y que su calidad depende del detalle', () => {
  assert.match(resumeEs.resume_deliverable, /hoja de vida actualizada/); assert.match(resumeEs.resume_deliverable, /detalle de las historias/)
  assert.match(resumeEn.resume_deliverable, /updated résumé/); assert.match(resumeEn.resume_deliverable, /detail of the stories/)
  assert.doesNotMatch(resumeEs.resume_deliverable + resumeEn.resume_deliverable, /mejorada|improved|garantiz|guarantee/i)
  assert.match(read('../src/context/resume/ResumeStarter.tsx'), /resume_deliverable/)
})

test('ES-531 HU-05: selector ES|EN siempre visible, aviso al detectar otro idioma, y la persona manda sobre la detección', () => {
  const starter = read('../src/context/resume/ResumeStarter.tsx'); const choice = read('../src/context/resume/LanguageChoice.tsx')
  assert.match(starter, /<LanguageChoice[^>]*disabled=\{stage === 'analyzing'\}/)
  assert.match(starter, /detected && detected !== current/); assert.match(starter, /allowAutoLanguage && !languageChosen\(\)/) // ES-539: además, solo en el primer arranque
  assert.match(starter, /function chooseLang\(next: 'es' \| 'en'\) \{ markLanguageChosen\(\)/)
  assert.match(choice, /aria-pressed=\{lang === 'es'\}/); assert.match(choice, /aria-pressed=\{lang === 'en'\}/); assert.match(choice, /role="status"/)
  assert.match(choice, /onClick=\{\(\) => onChoose\(notice\.from\)\}/)
  for (const [dict, lang] of [[resumeEs, 'es'], [resumeEn, 'en']]) for (const key of ['resume_lang_title', 'resume_lang_hint', 'resume_lang_notice_en', 'resume_lang_notice_es', 'resume_lang_back_en', 'resume_lang_back_es']) assert.ok(dict[key], `${lang} ${key}`)
  assert.match(read('../src/context/resume/resumeApi.ts'), /detectedLanguage: body\.detectedLanguage === 'es' \|\| body\.detectedLanguage === 'en'/)
})

test('ES-531 (QA H1/B1/condición 2): el selector del encabezado cuenta como elección; la detección y el idioma guardado no; el aviso fija su color', () => {
  const provider = fs.readFileSync(new URL('../src/i18n/LanguageProvider.tsx', import.meta.url), 'utf8')
  assert.match(provider, /if \(source !== 'auto'\) markLanguageChosen\(\)/)
  assert.match(fs.readFileSync(new URL('../src/context/resume/ResumeStarter.tsx', import.meta.url), 'utf8'), /setLang\(detected, 'auto'\)/)
  assert.match(fs.readFileSync(new URL('../src/pages/LoginPage.tsx', import.meta.url), 'utf8'), /setLang\(preferredLanguage, 'auto'\)/)
  const css = fs.readFileSync(new URL('../src/context/resume/resume.css', import.meta.url), 'utf8')
  assert.match(css, /\.rs-lang-notice \{[^}]*color: #1f2a24/)
  assert.match(contextEs.context_personal_help, /con tus datos listos/); assert.match(contextEn.context_personal_help, /once your details are ready/)
})
