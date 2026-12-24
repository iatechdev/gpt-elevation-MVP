// ES-528 · HU-04: una sola fuente del contacto del piloto (legal/contact.ts). El valor visible no cambia mientras no se confirme el oficial.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_CONTACT_EMAIL, legalContactEmail, configuredContact } from '../src/legal/contact.ts'

test('sin configuración: legal usa el correo vigente y la landing no muestra contacto (igual que antes)', () => {
  assert.equal(DEFAULT_CONTACT_EMAIL, 'mauricio.roldan@iatech.com.co'); assert.equal(legalContactEmail(undefined), DEFAULT_CONTACT_EMAIL); assert.equal(configuredContact(undefined), null)
})
test('con VITE_PILOT_CONTACT: todos coinciden; una dirección https no entra en los textos legales', () => {
  assert.equal(legalContactEmail('oficial@ejemplo.org'), 'oficial@ejemplo.org'); assert.equal(configuredContact('oficial@ejemplo.org').label, 'oficial@ejemplo.org')
  assert.equal(legalContactEmail('https://ejemplo.org/ayuda'), DEFAULT_CONTACT_EMAIL)
})
test('ningún otro archivo de src escribe un correo a mano', () => {
  const found = []
  const walk = dir => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else if (/\.(ts|tsx)$/.test(name) && !/(contact\.ts|es\.ts|en\.ts)$/.test(name)) { const hit = readFileSync(path, 'utf8').match(/['"`][a-z0-9._-]+@[a-z0-9-]+\.[a-z.]{2,}['"`]/gi); if (hit) found.push(path + ' ' + hit) } } }
  walk(new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
  assert.deepEqual(found, [])
})
