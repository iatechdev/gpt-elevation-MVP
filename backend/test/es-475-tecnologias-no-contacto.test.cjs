// ES-475: nombres de tecnologías con forma de dominio no son datos de contacto. Se prueban los dos lados: lo que debe pasar y lo que se debe seguir descartando.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeResumeText, containsContact } = require('../utils/resumeSanitizer');

const base = (line) => `Desarrolladora de software con seis años de experiencia en equipos de producto.\n${line}\nParticipé en revisiones de código y documentación.`;

// Los cinco casos del hallazgo H5 (QA, PR 517).
const FINDING = ['ASP.NET', 'ASP.NET Core', 'Socket.io', 'Spring.io', 'Bun.sh'];

for (const tech of FINDING) {
  test(`pasa: ${tech}`, () => {
    assert.equal(containsContact(tech), false);
    for (const line of [`Herramientas: ${tech}, PostgreSQL y Docker.`, `Built internal services with ${tech}.`, `Stack (${tech}); pruebas automatizadas.`]) {
      assert.equal(containsContact(line), false, line);
      assert.ok(sanitizeResumeText(base(line)).text.includes(line), line);
    }
  });
}

test('pasa sin distinguir mayúsculas', () => {
  for (const tech of ['asp.net', 'SOCKET.IO', 'spring.IO', 'bun.sh']) assert.equal(containsContact(tech), false, tech);
});

const DOMAINS = [
  // otros .io, .sh y .net que no están en la lista
  'anagomez.io', 'mi-portafolio.sh', 'carlosruiz.net', 'janedoe.io', 'john-smith.net', 'deploy.sh',
  // parecidos a los nombres permitidos
  'aspx.net', 'my-asp.net', 'sockets.io', 'socket.net', 'spring.sh', 'bun.io',
  // los mismos nombres con subdominio, ruta, consulta o ancla
  'ana.asp.net', 'ana.socket.io', 'perfil.spring.io', 'ana.bun.sh', 'asp.net/ana', 'socket.io/u/ana', 'spring.io/', 'bun.sh?u=ana', 'bun.sh#ana',
  // otros TLD
  'linkedin.com/in/ana-gomez', 'ana-gomez.dev', 'anagomez.com.co',
];
for (const domain of DOMAINS) {
  test(`se descarta el dominio: ${domain}`, () => {
    assert.equal(containsContact(domain), true);
    const { text } = sanitizeResumeText(base(`Mi trabajo está en ${domain} desde hace años.`));
    assert.ok(!text.includes(domain), text);
    assert.equal(containsContact(text), false);
  });
}

const URLS = ['https://socket.io', 'http://bun.sh/ana', 'https://asp.net', 'www.spring.io', 'https://ejemplo.net/cv'];
for (const url of URLS) {
  test(`se descarta la URL: ${url}`, () => {
    assert.equal(containsContact(url), true);
    assert.ok(!sanitizeResumeText(base(`Ver ${url} para más detalle.`)).text.includes(url));
  });
}

const EMAILS = ['ana@asp.net', 'ana.gomez@socket.io', 'jane@spring.io', 'john@bun.sh', 'ana @ bun.sh', 'ana (at) socket (dot) io', 'ana arroba spring punto io', 'ana@ejemplo.com'];
for (const email of EMAILS) {
  test(`se descarta el correo: ${email}`, () => {
    assert.equal(containsContact(email), true);
    assert.ok(!sanitizeResumeText(base(`Escríbeme a ${email}`)).text.includes(email));
  });
}

const PHONES = ['+57 300 123 4567', '(601) 555-0123', '+1 415-555-0199', '3001234567'];
for (const phone of PHONES) {
  test(`se descarta el teléfono junto a una tecnología: ${phone}`, () => {
    assert.equal(containsContact(`Socket.io ${phone}`), true);
    const { text } = sanitizeResumeText(base(`Socket.io y Bun.sh, llamar al ${phone}`));
    assert.ok(!text.includes(phone), text);
    assert.ok(text.includes('Socket.io y Bun.sh'));
  });
}

test('en la misma línea se conserva la tecnología y se quita el dominio personal', () => {
  const { text } = sanitizeResumeText(base('ASP.NET Core, Socket.io, anagomez.io, Bun.sh'));
  for (const tech of ['ASP.NET Core', 'Socket.io', 'Bun.sh']) assert.ok(text.includes(tech), tech);
  assert.ok(!text.includes('anagomez.io'));
});

test('una línea con etiqueta de contacto se sigue quitando entera', () => {
  const { text } = sanitizeResumeText(base('Website: socket.io'));
  assert.ok(!text.includes('socket.io') && !text.includes('Website'));
});
