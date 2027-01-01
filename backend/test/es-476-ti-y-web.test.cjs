// ES-476: se recuperan unas pocas formas cerradas con «TI» (tecnologías de la información) y «Web developer». Todo lo demás queda como en main.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeResumeText, containsContact } = require('../utils/resumeSanitizer');

const HEAD = 'Perfil profesional con experiencia en desarrollo y operación de software.';
const TAIL = 'Participé en revisiones de código y documentación.';
const doc = (line) => `${HEAD}\n${line}\n${TAIL}`;
const run = (text) => { try { return { text: sanitizeResumeText(text).text }; } catch (error) { return { code: error.code }; } };

// «CC» es otra etiqueta de documento y «Tel» otra etiqueta de contacto, de la misma longitud que «TI» y «Web» y sin ninguna excepción:
// cambiando una por otra, el texto recorre exactamente el camino de main. `canon` iguala también un trozo de etiqueta a medio cortar.
const asMain = (text) => text.replace(/\bTI\b/g, 'CC').replace(/\bWeb\b/g, 'Tel');
const canon = (text) => asMain(text).replace(/[TCIWebl]/g, '_');

const KEPT = [
  // TI, ES
  'Líder de TI con ASP.NET Core y Azure', 'Líder de TI con Socket.io y Bun.sh', 'Gerente de TI en banca', 'Gerente de TI en banca y seguros',
  'Directora de TI en salud con Azure, AWS y Docker', 'Coordinador de TI con Scrum.', '- Analista de TI con Python', 'DIRECTOR DE TI CON SCRUM',
  // TI, EN
  'Head of TI with Azure', 'Manager of TI in healthcare', 'Manager of TI in banking with SAP',
  // Web
  'Web developer with ASP.NET and Spring.io', 'Web development using React and PostgreSQL', 'Web designer with WordPress',
  'Web developer con Python', 'Web development with Django, PostgreSQL and Docker',
];
for (const line of KEPT) {
  test(`se conserva: ${line}`, () => assert.equal(run(doc(line)).text, doc(line)));
}

// Todo lo que no es una forma cerrada sale exactamente como en main, lleve o no algo que alguna regla reconozca.
const AS_MAIN = [
  // QA PR 521, H1: direcciones con número
  'Web developer at 2010 Oak Way', 'TI in 2015 Maple Place', 'Web developer in 2001 Park Plaza', 'TI in 1999 Elm Court', 'TI en 2010 Oak Way', 'TI with 2015 Maple Place',
  'Líder de TI en 2010 Oak Way', 'Web developer with React in 2001 Park Plaza',
  // QA PR 521, H2: webs, redes, correo escrito, teléfono en palabras
  'Web developer at marcadorweb.blog', 'Web developer at anagomez.website', 'Web developer at anagomez.gg/cv', 'Web developer at anagomez . dev', 'Web developer at anagomez[.]dev', 'TI en anagomez.blog',
  'Web developer and tiktok marcadortiktok', 'TI con in/marcadorperfil', 'Web developer and discord anagomez', 'Web developer and youtube anagomez', 'Web developer and X anagomez',
  'Web developer and IG anagomez', 'Web developer and insta anagomez', 'Web developer at in/anagomezdev', 'Líder de TI con tiktok anagomez', 'Líder de TI con anagomez',
  'Web developer and ana.gomez at gmail . com', 'TI con ana.gomez at gmail . com', 'Web developer and call me at three zero zero one two three four',
  // QA PR 521, H3: categorías sensibles
  'Web developer with depression', 'TI con depresión', 'Web developer with epilepsy', 'Web developer with bipolar disorder', 'Web developer with autism', 'TI y afrodescendiente',
  'Web developer and Muslim', 'Web developer and Jewish', 'Web developer and bisexual', 'TI con antecedentes penales', 'Líder de TI con depresión', 'Gerente de TI en banca con autismo',
  // QA PR 521, H4: nombres, municipios, familiares, empleadores
  'TI con Ana María Restrepo', 'TI en Soacha', 'Web developer and daughter of Pedro Gómez', 'TI en Bancolombia actualmente', 'Líder de TI en Soacha', 'Líder de TI con Ana María Restrepo',
  'Web developer with React and Ana', 'Gerente de TI en banca, Soacha',
  // documentos, contacto y datos personales
  'TI 1023456789', 'TI No. 99112233445', 'T.I. 1.023.456.789', 'TI: 991234', 'TI con 991234', 'TI en tramite 991234', 'Tarjeta de identidad 991234', 'TI AB12345',
  'TI en Cali expedida', 'TI y casada con hijos', 'TI y colombiana', 'TI y nacida en Cali', 'TI y treinta años', 'TI y vivo en Suba', 'TI y github anagomez', 'TI con 300 12 34 56',
  'TI en C.P. 110111', 'TI en Calle 45 # 12-34', 'TI Ana Restrepo', 'Web: anagomez.dev', 'Web anagomez', 'Web developer at anagomez.io', 'Web developer at https://ejemplo.net/ana',
  'Web developer with ana@ejemplo.com', 'Web developer anagomez', 'Web design: anagomez', 'Web developer and 300 123 4567', 'Web developer and 34 years old', 'Web developer and married',
  'Web developer with DNI 12345678Z', 'Página web developer con nombre', 'Website developer',
  // formas que no se cubren
  'Gerente de ti con SAP', 'Jefe de TI con 8 años de experiencia', 'Web developer in fintech since 2019', 'TI y telecomunicaciones', 'Director de TI y transformación digital',
  // cruces entre líneas
  '300 12\nWeb developer with React\n34 56', 'C.C.\nWeb developer with React\n123456',
];
for (const line of AS_MAIN) {
  test(`igual que en main: ${line.replace(/\n/g, ' ⏎ ')}`, () => {
    const got = run(doc(line)); const main = run(asMain(doc(line)));
    assert.equal(got.code, main.code);
    if (!main.code) assert.equal(canon(got.text), canon(main.text));
  });
}

test('lo que se comprueba en la salida del modelo no cambia', () => {
  assert.equal(containsContact('Líder de TI con Python'), false);
  assert.equal(containsContact('Web developer'), false);
  assert.equal(containsContact('Líder de TI con anagomez.io'), true);
  assert.equal(containsContact('Web developer +57 300 123 4567'), true);
});

// Diferencial: documentos al azar que mezclan formas cerradas con datos personales, en la misma línea y en líneas vecinas.
const FORMS = KEPT.filter((line) => !/DIRECTOR/.test(line));
const PIECES = [
  'TI', 'TI con', 'TI en', 'Líder de', 'Web developer', 'Web developer with', 'Web', ',', 'y', 'con', 'and', 'Python', 'Azure', 'banca', 'Socket.io', 'ASP.NET', '2019',
  'Edad', '34', 'treinta años', 'casada', 'married', 'born in', '12/03/1990', 'colombiana', 'vivo en', 'C.C.', '123456', '991234', 'No.', 'Pasaporte', 'PE123456', 'DNI', '12345678Z', 'C.P.', '110111',
  'Calle', '# 45', '12-34', '2010 Oak Way', 'Elm Court', '123 Main', 'Street', '300 12', '34 56', '+57', '300 123 4567',
  'ana@ejemplo.com', 'ana @', 'arroba', '@anagomez', 'https://ejemplo.net/cv', 'anagomez.io', 'anagomez.blog', 'tiktok anagomez', 'github', 'Tel:', 'Soacha', 'depresión', 'Ana María Restrepo',
];
const PERSONAL = ['Edad', '34', 'treinta', 'casada', 'married', 'born', '12/03', '1990', 'colombiana', 'vivo en', 'C.C.', '123456', '991234', 'Pasaporte', 'PE123456', 'DNI', '12345678Z', 'C.P.', '110111',
  'Calle', '# 45', '12-34', 'Oak', 'Elm', '123 Main', '300', '34 56', '+57', '4567', 'ejemplo', 'ana', 'arroba', 'gomez', 'tiktok', 'github', 'Tel:', 'Soacha', 'depresión', 'Restrepo'];
function mulberry32(seed) {
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const times = (text, piece) => text.split(piece).length - 1;
function isSubsequence(small, big) {
  let i = 0;
  for (const word of big) if (i < small.length && word.endsWith(small[i])) i += 1; // main puede dejar el final de una palabra cortada («les» de «regionales»)
  return i === small.length;
}
const words = (text) => text.split(/\s+/).filter(Boolean);
test('diferencial contra main: ningún dato personal de más y nada de lo que main conserva se pierde (8000 textos)', () => {
  const random = mulberry32(476);
  const pick = (list) => list[Math.floor(random() * list.length)];
  let changed = 0;
  for (let n = 0; n < 8000; n++) {
    const lines = Array.from({ length: 1 + Math.floor(random() * 4) }, () => {
      const kind = random();
      if (kind < 0.35) return pick(FORMS);
      if (kind < 0.5) return random() < 0.5 ? `${pick(FORMS)} ${pick(PIECES)}` : `${pick(PIECES)} ${pick(FORMS)}`;
      return Array.from({ length: 1 + Math.floor(random() * 7) }, () => pick(PIECES)).join(' ');
    });
    const input = doc(lines.join('\n'));
    const got = run(input); const main = run(asMain(input));
    assert.equal(got.code, main.code, input);
    if (main.code) continue;
    for (const piece of PERSONAL) assert.ok(times(got.text, piece) <= times(main.text, piece), `«${piece}» de más\n${input}\n→ ${got.text}\nmain → ${main.text}`);
    assert.ok(isSubsequence(words(canon(main.text)), words(canon(got.text))), `se perdió algo\n${input}\n→ ${got.text}\nmain → ${main.text}`);
    if (canon(got.text) !== canon(main.text)) changed += 1;
  }
  assert.ok(changed > 500, `la prueba debe ejercitar textos en los que se devuelve algo (${changed})`);
});
