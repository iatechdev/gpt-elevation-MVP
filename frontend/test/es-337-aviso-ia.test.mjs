// ES-337: el aviso de privacidad publicado describe con exactitud lo que se envía al modelo (texto aprobado por el tech lead suplente; sigue «borrador sin revisión legal»).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LEGAL } from '../src/legal/legalCopy.ts'
import { TERMS_VERSION } from '../src/legal/version.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const flat = doc => doc.sections.map(section => [section.heading, ...(section.bullets ?? []), ...(section.paragraphs ?? [])].join('\n')).join('\n')

test('ES-337/ES-452: la versión es la del piloto en cliente y servidor', () => {
  assert.equal(TERMS_VERSION, 'piloto-0.4'); assert.match(read('../../backend/utils/terms.js'), /version: 'piloto-0\.4', required: true/)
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
  assert.match(flat(LEGAL.en.privacy), /irreversible digest/); assert.doesNotMatch(flat(LEGAL.en.privacy), /password[^.]*stored encrypted/)
})

test('ES-452: no promete lo que el producto no hace (ES-451) ni afirma lo que no está verificado del proveedor', () => {
  const es = flat(LEGAL.es.privacy), en = flat(LEGAL.en.privacy)
  // ES-545 (28-dic): Mauricio confirmó que la cuenta es la normal de API; el aviso cita lo que publica Anthropic, con fecha, y ya no dice que no se puede confirmar.
  assert.doesNotMatch(es, /Anthropic,\*\* para generar las respuestas\. Todavía no te podemos confirmar/); assert.doesNotMatch(en, /Anthropic,\*\* to generate the replies\. We cannot yet confirm/)
  assert.match(es, /Google\*\* \(correo\)[^\n]*Todavía no te podemos confirmar en qué región procesa esos datos ni cuánto tiempo los conserva/); assert.match(en, /Google\*\* \(email\)[^\n]*We cannot yet confirm in which region it processes this data or how long it keeps it/) // Google sigue por confirmar
  assert.match(es, /Según lo que publica Anthropic para su servicio comercial \(consultado en diciembre de 2026\)[^]*por defecto no usa estos textos para entrenar sus modelos[^]*en un plazo de 30 días[^]*hasta 2 años[^]*los almacena en Estados Unidos/)
  assert.match(en, /According to what Anthropic publishes for its commercial service \(checked December 2026\)[^]*by default it does not use these texts to train its models[^]*within 30 days[^]*up to 2 years[^]*stores them in the United States/)
  assert.match(es, /Hoy \*\*el chat, las recomendaciones de bienestar y el emparejamiento no tienen un permiso de IA aparte\*\*: se activan al usarlos\. El análisis de tus evidencias sí requiere que autorices antes el puente profesional y, según la fuente, un permiso de lectura\. La IA puede equivocarse/); assert.match(en, /Today \*\*chat, wellbeing recommendations and matching have no separate AI permission\*\*: they start when you use them\. The analysis of your evidence does require you to authorize the professional bridge first and, depending on the source, a reading permission\. AI can be wrong/) // ES-545 (comentario 13542): el análisis de evidencias SÍ exige permisos (skillAnalysis.js, evidenceProposal.js)
  // QA-507-01: POST /api/skill-map/proposals no comprueba ningún consentimiento; el aviso no puede decir «solo con tu permiso»
  assert.match(es, /Análisis de habilidades a partir de tus evidencias:\*\* solo cuando tú lo pides/); assert.match(en, /Skills analysis from your evidence:\*\* only when you ask for it/)
  assert.match(es, /no prometemos un plazo/); assert.match(en, /we do not promise a deadline/)
  assert.match(es, /Las notas y la agenda que un profesional escribió sobre ti se conservan/); assert.match(en, /Notes and schedules a professional wrote about you are kept/)
})

test('ES-337/ES-452: «Cambios» dice que se guarda la versión aceptada y que hoy no hay reaceptación', () => {
  const es = flat(LEGAL.es.privacy), en = flat(LEGAL.en.privacy)
  assert.match(es, /tiene una versión y una fecha[\s\S]*por ahora no te pediremos aceptarla de nuevo/); assert.match(en, /has a version and a date[\s\S]*for now we will not ask you to accept it again/)
})

test('ES-545: el aviso describe Hablar, respaldos del mapa, dirección y el efecto de retirar permisos (texto aprobado en los comentarios 13526 y 13528)', () => {
  const es = flat(LEGAL.es.privacy), en = flat(LEGAL.en.privacy)
  for (const t of ['**Hablar:** hasta tus últimos 20 mensajes de esa conversación, el objetivo que elegiste o escribiste, lo que confirmaste de tu hoja de vida (si eliges una experiencia, solo esa; si eliges no usar tu historial, nada de él) y tus correcciones a los resúmenes, para proponerte la siguiente pregunta. No tiene un permiso de IA aparte: se activa al usarlo. Si tu objetivo o una corrección muestran un indicio de crisis, no los guardamos ni los enviamos.',
    '**Ejemplos de tu mapa (solo con tu permiso de IA sobre «Hablar»):** tus últimas 20 respuestas, con las correcciones que hayas hecho a sus resúmenes, sin los mensajes de crisis, las preguntas saltadas ni las pausas, y lo que confirmaste de tu hoja de vida.',
    '**Sugerencias de dirección (mismo permiso):** tus últimas 20 respuestas, con las mismas correcciones y exclusiones, y los nombres de tus capacidades confirmadas. El resultado se guarda cifrado, con citas textuales tuyas.',
    'Si retiras el permiso de IA sobre «Hablar», borramos las sugerencias de dirección y lo que salió de él queda marcado para revisión; no se generan propuestas nuevas hasta que lo autorices otra vez. Si retiras el permiso de lectura de la hoja de vida, borramos todas tus hojas de vida y lo que dependía de ellas queda para revisión.']) assert.ok(es.includes(t), t.slice(0, 40))
  for (const t of ['**Talk:** up to your last 20 messages in that conversation, the goal you chose or wrote, what you confirmed from your résumé (if you choose one experience, only that one; if you choose not to use your history, none of it) and your corrections to the summaries, to suggest the next question. It has no separate AI permission: it starts when you use it. If your goal or a correction shows a sign of crisis, we do not save or send it.',
    '**Examples for your map (only with your AI permission for Talk):** your last 20 answers, with the corrections you made to their summaries, without crisis messages, skipped questions or pauses, and what you confirmed from your résumé.',
    '**Direction suggestions (same permission):** your last 20 answers, with the same corrections and exclusions, and the names of your confirmed capabilities. The result is stored encrypted, with literal quotes from you.',
    'If you withdraw the AI permission for Talk, we delete the direction suggestions and what came from it is marked for review; no new proposals are generated until you allow it again. If you withdraw the résumé reading permission, we delete all your résumés and whatever depended on them is marked for review.']) assert.ok(en.includes(t), t.slice(0, 40))
  assert.match(LEGAL.es.privacy.updated, /30 de diciembre de 2026/); assert.match(LEGAL.en.privacy.updated, /December 30, 2026/)
})
