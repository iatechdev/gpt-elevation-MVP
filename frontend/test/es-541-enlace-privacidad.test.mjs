// ES-541: enlace a los detalles del tratamiento en «Hablar» y «Hoja de vida» (contrato de fuente; diseño en el ticket, comentario 13514).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')

test('el componente enlaza al aviso (pestaña nueva, rel seguro) y a «Tus permisos», con ES y EN', () => {
  const s = read('legal/PrivacyDetailsLink.tsx')
  assert.match(s, /PRIVACY_NOTICE_ROUTE = '\/privacidad'/); assert.match(s, /PERMISSIONS_ROUTE = '\/app\/permisos'/)
  assert.match(s, /target="_blank" rel="noopener noreferrer"/)
  for (const t of ['Aviso de privacidad', 'Tus permisos', 'se abre en una pestaña nueva', 'Privacy notice', 'Your permissions', 'opens in a new tab', 'Quién ve tu información', 'Who sees your information']) assert.ok(s.includes(t), t)
  assert.doesNotMatch(s, /fetch\(|localStorage/) // enlace estático: sin red ni almacenamiento
})
test('está en «Hablar» (al final, siempre visible), arriba en «Mis hojas de vida» y en el selector de hoja', () => {
  const talk = read('camino/talk/TalkPage.tsx'); assert.match(talk, /<p className="cm-risk">\{l\.risk\}<\/p>\s*\n\s*<PrivacyDetailsLink className="cm-why__note" \/>/)
  assert.match(read('context/resume/ResumesPage.tsx'), /lead=\{t\('resume_hist_private'\)\}>\s*\n\s*<PrivacyDetailsLink \/>/); assert.match(read('context/resume/ResumeStarter.tsx'), /<PrivacyDetailsLink className="rs-help" \/>/)
})
