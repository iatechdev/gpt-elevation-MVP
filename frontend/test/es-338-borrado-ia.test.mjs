// ES-338: el texto de consecuencias de eliminar la cuenta no afirma que se borre lo que ya recibió el proveedor de IA (plazos del proveedor no verificados; la purga es manual).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dataCopy } from '../src/space/dataCopy.ts'
import { LEGAL } from '../src/legal/legalCopy.ts'

const source = readFileSync(new URL('../src/space/dataCopy.ts', import.meta.url), 'utf8')

test('ES-338: consecuencias de eliminar la cuenta (ES/EN) sin la afirmación inexacta sobre la IA y con la salvedad del proveedor', () => {
  assert.ok(!source.includes('incluidos los que usa la IA'), 'ES: frase retirada'); assert.ok(!source.includes('including what the AI uses'), 'EN: frase retirada')
  assert.ok(source.includes('Borramos de forma manual tus datos en Elevation, incluidos los que se usan para generar respuestas con IA. Las notas y la agenda que un profesional escribió sobre ti se conservan. Las copias de respaldo se eliminan según los ciclos del proveedor y no podemos asegurar cuándo. Lo que ya se envió al proveedor de IA se rige por los plazos de ese proveedor, que aún no podemos confirmar.'))
  assert.ok(source.includes('We delete your data in Elevation manually, including what is used to generate AI replies. Notes and schedules a professional wrote about you are kept. Backups are removed on the provider’s own cycles, and we cannot say when. What was already sent to the AI provider follows that provider’s own timelines, which we cannot confirm yet.'))
})

test('ES-453: los textos de borrado dicen que es manual y que las notas y la agenda de un profesional se conservan; ninguno promete borrarlo todo', () => {
  for (const [lang, kept, manual] of [['es', /Las notas y la agenda que un profesional escribió sobre ti se conservan/, /de forma manual/], ['en', /Notes and schedules a professional wrote about you are kept/, /manually/]]) {
    for (const text of [dataCopy[lang].deleteBody, dataCopy[lang].consequences.join(' ')]) { assert.match(text, kept, lang); assert.match(text, manual, lang) }
  }
  assert.doesNotMatch(source, /se borran tus datos|your data is deleted|Your data in Elevation is deleted/i)
  // lo mismo que dice el aviso publicado
  assert.match(JSON.stringify(LEGAL.es.privacy), /Las notas y la agenda que un profesional escribió sobre ti se conservan/); assert.match(JSON.stringify(LEGAL.en.privacy), /Notes and schedules a professional wrote about you are kept/)
})

test('ES-338: se conservan las demás consecuencias (sesión, no se puede deshacer, sin fecha de borrado)', () => {
  for (const text of ['Cerramos tu sesión y tu cuenta queda en proceso de eliminación.', 'No se puede deshacer. Si quieres conservar algo, descárgalo antes.', 'Todavía no podemos indicarte una fecha para completar el borrado.',
    'We sign you out and your account is being deleted.', 'This cannot be undone. If you want to keep something, download it first.', 'We cannot give you a date for completing the deletion yet.']) assert.ok(source.includes(text), text)
})
