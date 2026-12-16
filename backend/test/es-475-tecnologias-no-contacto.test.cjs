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
    // En una línea de la que se quitó algo no se devuelven los nombres (queda como antes de ES-475); en las demás, sí.
    const { text } = sanitizeResumeText(base(`Spring.io, llamar al ${phone}\nSocket.io y Bun.sh`));
    assert.ok(!text.includes(phone), text);
    assert.ok(!text.includes('Spring.io'));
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

// H1 de QA (PR 518): datos personales que solo se quitan porque el token con forma de dominio desaparece antes de que corran las demás reglas.
const QA_H1 = [
  ['teléfono partido', '300 12 Socket.io 34 56', ['300 12', '34 56']],
  ['código postal', 'C.P. Bun.sh 110111', ['110111']],
  ['cédula con etiqueta', 'C.C. ASP.NET ASP.NET Socket.io 123456', ['123456']],
  ['dirección', 'Calle ASP.NET Spring.io Spring.io ASP.NET Bun.sh # 45', ['Calle', '# 45']],
  ['edad ES', 'Edad 34 Spring.io, Socket.io, ASP.NET, Bun.sh', ['Edad', '34']],
  ['edad ES corta', 'Edad 34, Socket.io, Spring.io', ['Edad', '34']],
  ['edad EN', 'Age 34 - ASP.NET, Bun.sh, Bun.sh, Socket.io', ['Age', '34']],
  ['edad y estado civil', '34 años de edad, casada. Stack: Bun.sh, Socket.io, Spring.io', ['34 años', 'casada']],
  ['estado civil e hijos', 'Casada, 2 hijos · Spring.io, Spring.io, Spring.io, Socket.io', ['Casada', 'hijos']],
  ['estado civil con stack', 'Casada, 2 hijos. Stack: ASP.NET, Socket.io, Spring.io, Bun.sh', ['Casada', 'hijos']],
  ['pasaporte', 'Pasaporte Spring.io Socket.io PE123456', ['PE123456']],
  ['lugar y fecha de nacimiento', 'Nacido en Cali el 3 de mayo - Spring.io, Socket.io, ASP.NET, Spring.io', ['Nacido', 'Cali']],
  ['fecha de nacimiento EN', 'Date of birth March 12 1990. Stack: Socket.io, Spring.io, Spring.io, Spring.io', ['Date of birth', '1990']],
];
for (const [label, line, secrets] of QA_H1) {
  test(`QA H1 · no llega al modelo: ${label}`, () => {
    const { text } = sanitizeResumeText(base(line));
    for (const secret of secrets) assert.ok(!text.includes(secret), `«${secret}» sigue en: ${text}`);
  });
  test(`QA H1 · se rechaza en la salida del modelo: ${label}`, () => assert.equal(containsContact(line), true));
}

// Diferencial contra el comportamiento de main. Para main, cada nombre de la lista era un dominio cualquiera; aquí se cambia por un dominio de la MISMA
// longitud que no está en la lista (ese texto recorre exactamente el camino de main) y se compara: quitando los nombres, la salida tiene que ser idéntica.
const TWIN = { 'ASP.NET': 'QZX.NET', 'Socket.io': 'Qzxqzx.io', 'Spring.io': 'Qzxqzw.io', 'Bun.sh': 'Qzx.sh' };
const TECH_RE = /ASP\.NET|Socket\.io|Spring\.io|Bun\.sh/g;
const PIECES = [
  ...Object.keys(TWIN), ...Object.keys(TWIN), ...Object.keys(TWIN), 'ASP.NET,', '(Socket.io)', 'Spring.io;', 'Bun.sh.',
  '\n', '\n', '\n', ',', '·', '-', 'y', 'con', 'PostgreSQL', 'Docker', 'Stack:', 'experiencia', 'equipos de producto',
  'Edad', '34', 'Age', '34 años', 'de edad', 'casada', 'Casada, 2 hijos', 'Single', 'Nacido en', 'Cali', 'el 3 de mayo', 'Date of birth', 'March 12 1990', 'Fecha de nacimiento',
  'C.C.', '123456', 'Pasaporte', 'PE123456', 'DNI', '12345678Z', 'C.P.', '110111', 'zip', 'Calle', 'Carrera', '# 45', '12-34', '123 Main', 'Street',
  '300 12', '34 56', '+57', '300 123 4567', '555-0123', '2018', '2021', 'ana@ejemplo.com', 'ana @', 'arroba', 'punto', '@anagomez', 'https://ejemplo.net/cv', 'anagomez.io', 'Tel:', 'Web:', 'Nacionalidad', 'colombiana', 'Tengo',
];
function mulberry32(seed) {
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const run = (text) => { try { return { text: sanitizeResumeText(text).text }; } catch (error) { return { code: error.code }; } };
const words = (text) => text.replace(TECH_RE, ' ').replace(/[(),;.·-]/g, ' ').split(/\s+/).filter(Boolean).join(' ');
test('diferencial contra main: quitando los nombres de la lista, el depurador entrega exactamente lo mismo (6000 textos)', () => {
  const random = mulberry32(475);
  let kept = 0;
  for (let n = 0; n < 6000; n++) {
    const parts = Array.from({ length: 2 + Math.floor(random() * 14) }, () => PIECES[Math.floor(random() * PIECES.length)]);
    const input = `Perfil profesional con experiencia en desarrollo y operación de software.\n${parts.join(' ')}\nParticipé en revisiones de código y documentación.`;
    const asMain = input.replace(TECH_RE, (name) => TWIN[name]);
    const got = run(input); const want = run(asMain);
    assert.equal(got.code, want.code, input);
    if (want.code) continue;
    assert.equal(words(got.text), words(want.text), input);
    if (got.text.match(TECH_RE)) kept += 1;
  }
  assert.ok(kept > 300, `la prueba debe ejercitar textos en los que los nombres sobreviven (${kept})`);
});
