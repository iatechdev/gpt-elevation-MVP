// ES-476: «TI» (tecnologías de la información) y las líneas que abren con «Web developer» no son datos de contacto. Se prueban los dos lados.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeResumeText, containsContact } = require('../utils/resumeSanitizer');

const HEAD = 'Perfil profesional con experiencia en desarrollo y operación de software.';
const TAIL = 'Participé en revisiones de código y documentación.';
const doc = (line) => `${HEAD}\n${line}\n${TAIL}`;
const clean = (line) => sanitizeResumeText(doc(line)).text;

const KEPT = [
  // TI, ES
  'Líder de TI con ASP.NET Core y Azure', 'Líder de TI con Socket.io y Bun.sh', 'Gerente de TI en banca y seguros',
  'Director de TI y transformación digital', 'Área de TI para operaciones regionales', 'Consultora de TI senior en retail',
  'Jefe de TI con 8 años de experiencia', 'Coordinadora de TI en logística desde 2019', 'TI y telecomunicaciones',
  // TI, EN
  'TI and cloud operations', 'Head of TI with vendor management', 'Manager of TI in healthcare',
  // Web, EN
  'Web developer', 'Web developer with ASP.NET and Spring.io', 'Web development using React and PostgreSQL',
  'Web designer at a retail company', 'Web performance and accessibility', 'Web applications for logistics',
  'Web engineer with 6 years of experience', 'Web developer in fintech since 2019',
  // Web, ES
  'Web scraping con Python', 'Web máster', 'Web development para comercio electrónico',
];
for (const line of KEPT) {
  test(`se conserva: ${line}`, () => assert.equal(clean(line), doc(line)));
}

// Lo que hoy se quita se sigue quitando: [etiqueta, línea, fragmentos que no pueden llegar al modelo].
const REMOVED = [
  ['tarjeta de identidad', 'TI 1023456789', ['1023456789']],
  ['tarjeta de identidad con número', 'TI No. 99112233445', ['99112233445']],
  ['tarjeta de identidad con puntos', 'T.I. 1.023.456.789', ['1.023.456.789']],
  ['tarjeta de identidad corta', 'TI: 991234', ['991234']],
  ['tarjeta tras conector', 'TI con 991234', ['991234']],
  ['tarjeta tras conector y palabras', 'TI en tramite 991234', ['991234']],
  ['tarjeta escrita', 'Tarjeta de identidad 991234', ['991234']],
  ['TI con letras', 'TI AB12345', ['AB12345']],
  ['TI expedida', 'TI en Cali expedida', ['expedida']],
  ['TI y estado civil', 'TI y casada con hijos', ['casada']],
  ['TI y nacionalidad', 'TI y colombiana', ['colombiana']],
  ['TI y nacimiento', 'TI y nacida en Cali', ['nacida']],
  ['TI y edad en letras', 'TI y treinta años', ['treinta']],
  ['TI y residencia', 'TI y vivo en Suba', ['vivo en']],
  ['TI y red social', 'TI y github anagomez', ['github']],
  ['TI y cédula', 'TI y C.C. pendiente', ['C.C.']],
  ['TI y teléfono partido', 'TI con 300 12 34 56', ['300 12']],
  ['TI y código postal', 'TI en C.P. 110111', ['110111']],
  ['TI y dirección', 'TI en Calle 45 # 12-34', ['Calle 45']],
  ['TI y fecha', 'TI en 12 03 1990', ['12 03', '1990']],
  ['TI y dato de salud', 'TI con diabetes', ['TI con']],
  ['web y dato de salud', 'Web developer with diabetes', ['diabetes']],
  ['TI con otra palabra', 'TI Ana Restrepo', ['TI Ana']],
  ['T.I. con puntos y conector', 'T.I. con reserva', ['T.I. con']],
  ['sitio web', 'Web: anagomez.dev', ['anagomez']],
  ['web con usuario', 'Web anagomez', ['anagomez']],
  ['web con dominio', 'Web developer at anagomez.io', ['anagomez', 'Web developer']],
  ['web con URL', 'Web developer at https://ejemplo.net/ana', ['ejemplo.net', 'Web developer']],
  ['web con correo', 'Web developer with ana@ejemplo.com', ['ana@', 'Web developer']],
  ['web con red social', 'Web developer en github anagomez', ['github']],
  ['web con usuario suelto', 'Web developer anagomez', ['anagomez']],
  ['web con dos puntos', 'Web design: anagomez', ['anagomez']],
  ['web con teléfono', 'Web developer and 300 123 4567', ['300 123']],
  ['web con edad', 'Web developer and 34 years old', ['34']],
  ['web con estado civil', 'Web developer and married', ['married']],
  ['web con nacimiento', 'Web developer and born in Cali', ['born']],
  ['web con documento', 'Web developer with DNI 12345678Z', ['12345678Z']],
  ['web con arroba escrita', 'Web developer en ana arroba ejemplo', ['arroba']],
  ['página web', 'Página web developer con nombre', ['developer con nombre']],
  ['sitio web en inglés', 'Website developer', ['Website']],
  // Cruces entre líneas: quitar la línea o el tramo une lo de antes con lo de después, como en main.
  ['teléfono a ambos lados de una línea Web', '300 12\nWeb developer\n34 56', ['300 12', '34 56']],
  ['cédula antes de una línea Web', 'C.C.\nWeb developer\n123456', ['123456']],
];
for (const [label, line, secrets] of REMOVED) {
  test(`se sigue quitando: ${label}`, () => {
    let text;
    try { text = clean(line); } catch (error) { assert.equal(error.code, 'contact_remaining'); return; }
    for (const secret of secrets) assert.ok(!text.includes(secret), `«${secret}» sigue en: ${text}`);
  });
}

test('lo que se comprueba en la salida del modelo no cambia', () => {
  assert.equal(containsContact('Líder de TI con Python'), false);
  assert.equal(containsContact('Web developer'), false);
  assert.equal(containsContact('Líder de TI con anagomez.io'), true);
  assert.equal(containsContact('Web developer +57 300 123 4567'), true);
});

// Diferencial contra el comportamiento de main. «CC» es otra etiqueta de documento y «Tel» otra etiqueta de contacto, de la misma longitud que «TI» y «Web»
// y sin ninguna excepción: cambiando una por otra, el texto recorre exactamente el camino de main.
const PIECES = [
  'TI', 'TI', 'TI', 'TI con', 'TI y', 'TI en', 'TI para', 'Líder de', 'Gerente de', 'Web developer', 'Web developer with', 'Web development using', 'Web scraping con', 'Web',
  '\n', '\n', '\n', '\n', ',', '·', '-', ':', 'y', 'con', 'en', 'and', 'Python', 'Azure', 'banca', 'operaciones regionales', 'Socket.io', 'ASP.NET', '2019', '8 años de experiencia',
  'Edad', '34', 'Age', '34 años', 'de edad', 'treinta años', 'casada', 'Casada, 2 hijos', 'married', 'Nacido en', 'nacida', 'born in', 'el 3 de mayo', 'Date of birth', 'March 12 1990', '12/03/1990',
  'colombiana', 'Nacionalidad', 'vivo en', 'C.C.', '123456', '991234', '1023456789', 'No.', 'expedida', 'Pasaporte', 'PE123456', 'DNI', '12345678Z', 'C.P.', '110111', 'zip',
  'Calle', 'Carrera', '# 45', '12-34', '123 Main', 'Street', '300 12', '34 56', '+57', '300 123 4567', '555-0123',
  'ana@ejemplo.com', 'ana @', 'arroba', 'punto', '@anagomez', 'https://ejemplo.net/cv', 'anagomez.io', 'github', 'linkedin', 'Tel:',
];
// Datos personales: ninguno puede aparecer más veces en la salida que en la de main.
const PERSONAL = ['Edad', '34', 'treinta', 'casada', 'Casada', 'hijos', 'married', 'Nacido', 'nacida', 'born', '3 de mayo', 'Date of birth', 'March 12', '12/03', '1990',
  'colombiana', 'Nacionalidad', 'vivo en', 'C.C.', '123456', '991234', '1023456789', 'expedida', 'Pasaporte', 'PE123456', 'DNI', '12345678Z', 'C.P.', '110111', 'zip',
  'Calle', 'Carrera', '# 45', '12-34', '123 Main', '300', '34 56', '+57', '4567', '555', '0123',
  'ejemplo', 'ana', 'arroba', 'gomez', 'github', 'linkedin', 'Tel:'];
function mulberry32(seed) {
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const run = (text) => { try { return { text: sanitizeResumeText(text).text }; } catch (error) { return { code: error.code }; } };
const asMain = (text) => text.replace(/\bTI\b/g, 'CC').replace(/\bWeb\b/g, 'Tel');
// Para comparar lo que queda: también un trozo de etiqueta a medio cortar («I» de «TI», «C» de «CC») cuenta como igual.
const canon = (text) => asMain(text).replace(/[TCIWebl]/g, '_');
const times = (text, piece) => text.split(piece).length - 1;
const words = (text) => text.split(/\s+/).filter(Boolean);
function isSubsequence(small, big) {
  let i = 0;
  for (const word of big) if (i < small.length && word.endsWith(small[i])) i += 1; // main puede dejar el final de una palabra cortada («les» de «regionales»)
  return i === small.length;
}
test('diferencial contra main: ningún dato personal de más y nada de lo que main conserva se pierde (8000 textos)', () => {
  const random = mulberry32(476);
  let changed = 0;
  for (let n = 0; n < 8000; n++) {
    const parts = Array.from({ length: 2 + Math.floor(random() * 12) }, () => PIECES[Math.floor(random() * PIECES.length)]);
    const input = doc(parts.join(' '));
    const got = run(input); const main = run(asMain(input));
    assert.equal(got.code, main.code, input);
    if (main.code) continue;
    for (const piece of PERSONAL) assert.ok(times(got.text, piece) <= times(main.text, piece), `«${piece}» de más\n${input}\n→ ${got.text}\nmain → ${main.text}`);
    assert.ok(isSubsequence(words(canon(main.text)), words(canon(got.text))), `se perdió algo\n${input}\n→ ${got.text}\nmain → ${main.text}`);
    if (canon(got.text) !== canon(main.text)) changed += 1;
  }
  assert.ok(changed > 50, `la prueba debe ejercitar textos en los que se devuelve algo (${changed})`);
});
