// ES-301 (frontend): casilla del registro + páginas /privacidad y /terminos. Contratos del código; el comportamiento (axe claro/oscuro, teclado, errores por campo) lo mide scripts/es301-check.cjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { TERMS_VERSION } from '../src/legal/version.ts'
import { LEGAL } from '../src/legal/legalCopy.ts'
import { accessEs, accessEn } from '../src/access/accessCopy.ts'

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
const flat = (content) => [content.title, content.draft, content.updated ?? '', ...content.sections.flatMap((s) => [s.heading ?? '', ...(s.paragraphs ?? []), ...(s.bullets ?? []), ...(s.numbered ?? [])])].join('\n')

test('ES-301: la versión del cliente es la misma que fija el servidor (y el servidor exige la aceptación)', () => {
  const server = read('../../backend/utils/terms.js')
  assert.match(server, new RegExp(`const TERMS = Object\\.freeze\\(\\{ version: '${TERMS_VERSION}', required: true \\}\\)`))
  assert.equal(TERMS_VERSION, 'piloto-0.1')
})

test('ES-301/ES-452: los dos documentos existen en ES y EN, dicen su versión de piloto y «sin revisión legal», sin huecos ni marcas internas', () => {
  for (const lang of ['es', 'en']) for (const doc of ['privacy', 'terms']) {
    const content = LEGAL[lang][doc]
    assert.match(content.draft, lang === 'es' ? /^Versión piloto 0\.1 · sin revisión legal$/ : /^Pilot version 0\.1 · not legally reviewed$/, `${lang}/${doc}`)
    assert.doesNotMatch(flat(content), /\[\[|\]\]|⟦|⟧|\{[CF]:?|COMPLETAR|VERIFICAR|VERIFY|TO BE COMPLETED/, `${lang}/${doc} sin marcas`)
  }
  const all = ['es', 'en'].flatMap((lang) => ['privacy', 'terms'].map((doc) => flat(LEGAL[lang][doc]))).join('\n')
  // el único correo es el contacto autorizado; sin razón social, NIT ni números de empresa inventados
  assert.deepEqual([...new Set(all.match(/[a-z0-9._-]+@[a-z0-9-]+(?:\.[a-z]{2,})+/gi))], ['mauricio.roldan@iatech.com.co'])
  assert.doesNotMatch(all, /https?:\/\/|\bNIT\s*\d|\b\d{3}\.\d{3}|S\.A\.S|\bLLC\b|\bInc\./)
})

test('ES-301: producto no clínico y sin promesas en los textos (diagnóstico, empleo, privacidad del diario y de la crisis)', () => {
  assert.match(flat(LEGAL.es.privacy), /No es terapia, no hace diagnósticos, no receta nada y no promete resultados ni empleo/)
  assert.match(flat(LEGAL.es.privacy), /Lo que podría indicar una crisis no pasa al motor profesional/)
  assert.match(flat(LEGAL.en.privacy), /It is not therapy, it does not diagnose, it prescribes nothing, and it does not promise results or a job/)
  assert.match(flat(LEGAL.en.privacy), /Anything that could point to a crisis does not reach the professional engine/)
  assert.match(flat(LEGAL.es.terms), /No garantizamos resultados, entrevistas, ofertas ni empleo/)
  assert.equal(LEGAL.es.terms.sections[0].numbered.length, 14); assert.equal(LEGAL.en.terms.sections[0].numbered.length, 14)
  assert.equal(LEGAL.es.privacy.sections.length, LEGAL.en.privacy.sections.length)
})

test('ES-301: las rutas /privacidad y /terminos existen, con noindex mientras haya marcadores', () => {
  const app = read('../src/App.tsx'), page = read('../src/legal/LegalPage.tsx')
  assert.match(app, /path="\/privacidad" element=\{<PrivacyPage \/>\}/); assert.match(app, /path="\/terminos" element=\{<TermsPage \/>\}/)
  assert.match(page, /meta\.name = 'robots'; meta\.content = 'noindex'/); assert.match(page, /if \(!markers\) return/)
  assert.doesNotMatch(page, /dangerouslySetInnerHTML|innerHTML/)
  assert.doesNotMatch(read('../src/legal/legal-v7.css').replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b|rgb\(/)
})

test('ES-301: la casilla va en el registro con sus dos enlaces en pestaña nueva, error por campo y envío de acceptedTerms + termsVersion; sin «consentimiento»', () => {
  const card = read('../src/access/AccessCard.tsx'), page = read('../src/pages/LoginPage.tsx')
  assert.match(card, /type="checkbox"/); assert.match(card, /htmlFor="access-terms"/); assert.match(card, /aria-describedby=\{error \? 'access-terms-error' : undefined\}/)
  assert.equal((card.match(/target="_blank" rel="noopener noreferrer"/g) ?? []).length, 2); assert.match(card, /to="\/privacidad"/); assert.match(card, /to="\/terminos"/)
  assert.match(page, /acceptedTerms: true, termsVersion: TERMS_VERSION/)
  assert.match(page, /terms_required' \|\| data\.code === 'terms_not_accepted'/); assert.match(page, /terms_version_mismatch/)
  assert.match(page, /<Link to="\/privacidad">/)
  for (const key of ['access.terms_a', 'access.terms_privacy', 'access.terms_and', 'access.terms_terms', 'access.terms_end', 'access.terms_new_tab', 'access.err_terms', 'access.terms_changed']) { assert.ok(key in accessEs && key in accessEn, key) }
  assert.equal(accessEs['access.err_terms'], 'Para crear tu cuenta necesitas aceptar el aviso de privacidad y los términos.')
  assert.equal(accessEn['access.err_terms'], 'To create your account you need to accept the privacy notice and the terms.')
  assert.equal(accessEs['access.terms_a'] + accessEs['access.terms_privacy'] + accessEs['access.terms_and'] + accessEs['access.terms_terms'] + accessEs['access.terms_end'], 'He leído y acepto el aviso de privacidad y los términos de uso.')
  assert.equal(accessEn['access.terms_a'] + accessEn['access.terms_privacy'] + accessEn['access.terms_and'] + accessEn['access.terms_terms'] + accessEn['access.terms_end'], 'I have read and accept the privacy notice and the terms of use.')
  assert.ok(![...Object.values(accessEs), ...Object.values(accessEn)].some((text) => /consentimiento|consent\b/i.test(text)))
})
