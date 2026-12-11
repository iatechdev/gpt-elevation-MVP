// ES-337: el aviso de privacidad publicado describe con exactitud lo que se envía al modelo (texto aprobado por el tech lead suplente; sigue «borrador sin revisión legal»).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LEGAL } from '../src/legal/legalCopy.ts'
import { TERMS_VERSION } from '../src/legal/version.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const flat = doc => doc.sections.map(section => [section.heading, ...(section.bullets ?? []), ...(section.paragraphs ?? [])].join('\n')).join('\n')

test('ES-337/ES-452: la versión es la del piloto en cliente y servidor', () => {
  assert.equal(TERMS_VERSION, 'piloto-0.2'); assert.match(read('../../backend/utils/terms.js'), /version: 'piloto-0\.2', required: true/)
})

test('ES-337: el aviso ES/EN enumera cada flujo que envía datos al modelo, con sus límites', () => {
  const es = flat(LEGAL.es.privacy), en = flat(LEGAL.en.privacy)
  for (const pattern of [/últimos 20 mensajes/, /entradas de diario que tú elijas[^.]*\(hasta 3\)/, /indicio grave de crisis[\s\S]*no se envía al modelo/, /últimos 7 registros de ánimo/, /Análisis de habilidades/, /hasta 10 entradas de tu diario/, /intentamos quitar los datos de contacto, pero no garantizamos/, /Emparejamiento/, /etiqueta de tu ánimo/, /cifras agregadas/, /Anthropic \(api\.anthropic\.com\)/]) assert.match(es, pattern, String(pattern))
  for (const pattern of [/last 20 messages/, /journal entries you choose[^.]*\(up to 3\)/, /serious sign of crisis[\s\S]*not sent to the model/, /last 7 mood entries/, /Skills analysis/, /up to 10 entries from your journal/, /try to remove contact details, but we do not guarantee/, /Matching/, /label of your mood/, /aggregate figures/, /Anthropic \(api\.anthropic\.com\)/]) assert.match(en, pattern, String(pattern))
})

test('ES-454: el aviso nombra a Google como proveedor de correo y lo que recibe, solo para los dos correos que el código envía; ya no dice que no hay correo', () => {
  const es = flat(LEGAL.es.privacy), en = flat(LEGAL.en.privacy)
  assert.match(es, /\*\*Google\*\* \(correo\)[^\n]*contraseña nueva y el de invitación\. Recibe la dirección de correo y el contenido del mensaje/)
  assert.match(en, /\*\*Google\*\* \(email\)[^\n]*new password and the invitation\. It receives the email address and the content of the message/)
  assert.doesNotMatch(es, /no tiene un servicio de correo/); assert.doesNotMatch(en, /no email service/)
  // si el servidor gana un tercer tipo de correo, hay que añadirlo al aviso
  assert.deepEqual([...read('../../backend/utils/mailer.js').matchAll(/^async function (send\w+)/gm)].map(m => m[1]), ['sendPasswordReset', 'sendInvitation'])
})

test('ES-337: la contraseña se describe como resumen irreversible (hash), no «cifrada»', () => {
  assert.match(flat(LEGAL.es.privacy), /resumen irreversible/); assert.doesNotMatch(flat(LEGAL.es.privacy), /se guarda cifrada/)
  assert.match(flat(LEGAL.en.privacy), /irreversible digest/); assert.doesNotMatch(flat(LEGAL.en.privacy), /stored encrypted/)
})

test('ES-452: no promete lo que el producto no hace (ES-451) ni afirma lo que no está verificado del proveedor', () => {
  const es = flat(LEGAL.es.privacy), en = flat(LEGAL.en.privacy)
  assert.match(es, /Todavía no te podemos confirmar en qué región procesa esos datos ni cuánto tiempo los conserva/); assert.match(en, /We cannot yet confirm in which region it processes this data or how long it keeps it/)
  assert.doesNotMatch(es, /entrena|\b30 días|\b90 días/); assert.doesNotMatch(en, /\btrain|\b30 days|\b90 days/)
  assert.match(es, /el análisis de tus evidencias no tienen un permiso de IA aparte/); assert.match(en, /the analysis of your evidence have no separate AI permission/)
  // QA-507-01: POST /api/skill-map/proposals no comprueba ningún consentimiento; el aviso no puede decir «solo con tu permiso»
  assert.match(es, /Análisis de habilidades a partir de tus evidencias:\*\* solo cuando tú lo pides/); assert.match(en, /Skills analysis from your evidence:\*\* only when you ask for it/)
  assert.match(es, /no prometemos un plazo/); assert.match(en, /we do not promise a deadline/)
  assert.match(es, /Las notas y la agenda que un profesional escribió sobre ti se conservan/); assert.match(en, /Notes and schedules a professional wrote about you are kept/)
})

test('ES-337/ES-452: «Cambios» dice que se guarda la versión aceptada y que hoy no hay reaceptación', () => {
  const es = flat(LEGAL.es.privacy), en = flat(LEGAL.en.privacy)
  assert.match(es, /tiene una versión y una fecha[\s\S]*por ahora no te pediremos aceptarla de nuevo/); assert.match(en, /has a version and a date[\s\S]*for now we will not ask you to accept it again/)
})
