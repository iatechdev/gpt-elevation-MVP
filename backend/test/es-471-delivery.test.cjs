// ES-471 · modelo del documento y contacto: funciones puras (sin base de datos ni PDF). La prueba con PDF real y PostgreSQL es integration/es-471-postgres.cjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildDocument, normalizeContact, contactLine, isLang, yearsLabel, DeliveryError } = require('../utils/resumeDocument');

const F = (id, kind, value, extra = {}) => ({ id, kind, origin: 'resume', status: 'confirmed', value, ...extra });
const exp = (id, role, org, s, e, cur = false) => F(id, 'experience', { role, organization: org, startYear: s, endYear: e, isCurrent: cur });

test('idiomas válidos: solo es y en', () => { assert.equal(isLang('es'), true); assert.equal(isLang('en'), true); for (const x of ['fr', 'ES', '', null, undefined, ['es'], {}]) assert.equal(isLang(x), false); });

test('años: rango, actual, un solo año y «hasta»; sin inventar lo que falta', () => {
  assert.equal(yearsLabel('es', { startYear: 2019, endYear: 2022 }), '2019 – 2022');
  assert.equal(yearsLabel('es', { startYear: 2019, isCurrent: true }), '2019 – Actual');
  assert.equal(yearsLabel('en', { startYear: 2019, isCurrent: true }), '2019 – Present');
  assert.equal(yearsLabel('es', { startYear: 2019 }), '2019');
  assert.equal(yearsLabel('es', { endYear: 2020 }), 'hasta 2020');
  assert.equal(yearsLabel('en', { endYear: 2020 }), 'until 2020');
  assert.equal(yearsLabel('es', {}), '');
});

test('experiencia: lo actual primero, luego por año de fin y de inicio; el cargo más reciente es el titular', () => {
  const m = buildDocument({ lang: 'es', name: 'Ana', facts: [exp(1, 'Vieja', 'A', 2010, 2012), exp(2, 'Actual', 'B', 2020, null, true), exp(3, 'Media', 'C', 2013, 2018)] });
  const titles = m.sections.find((s) => s.key === 'experience').blocks.map((b) => b.title);
  assert.deepEqual(titles, ['Actual', 'Media', 'Vieja']);
  assert.equal(m.header.headline.text, 'Actual');
});

test('cada línea trae su origen confirmado y el resumen cuenta solo lo confirmado; sin datos no hay secciones vacías', () => {
  const m = buildDocument({ lang: 'en', name: 'Ana', facts: [F(7, 'skill', { name: 'Excel' }), F(8, 'skill', { name: 'Word' }, { origin: 'person' })] });
  assert.equal(m.counts.confirmed, 2); assert.deepEqual(m.sections.map((s) => s.key), ['skill']); assert.equal(m.sections[0].heading, 'Key skills');
  for (const s of m.sections) for (const b of s.blocks) assert.ok(b.sources.length > 0 && b.sources.every((x) => [7, 8].includes(x.factId)));
  assert.equal(m.header.headline, null, 'sin experiencia no se inventa un titular');
});

test('no introduce texto que no venga de un dato: un «CANARIO» solo aparece si estaba en los datos', () => {
  const m = buildDocument({ lang: 'es', name: 'Ana', facts: [F(1, 'achievement', { text: 'Logro uno' })] });
  assert.equal(JSON.stringify(m).includes('CANARIO'), false);
});

test('contacto: válido se normaliza; vacío o ausente es opcional; lo demás es 422 con código', () => {
  assert.equal(normalizeContact(undefined), null); assert.equal(normalizeContact({}), null); assert.equal(contactLine(null), '');
  assert.equal(contactLine(normalizeContact({ city: 'Bogotá', email: 'a@b.co', phone: '+57 300 000 0000', link: 'https://linkedin.com/in/ana' })), 'Bogotá · a@b.co · +57 300 000 0000 · linkedin.com/in/ana');
  const bad = [{ email: 'no-es-correo' }, { email: 'a@b.co\nBcc: x' }, { phone: '12' }, { phone: 'abc' }, { link: 'javascript:alert(1)' }, { link: 'http://x.example' }, { link: 'https://u:p@x.example' },
    { city: '=cmd|calc' }, { city: 'x'.repeat(200) }, { admin: 1 }, 'texto', [], 5];
  for (const c of bad) assert.throws(() => normalizeContact(c), (e) => e instanceof DeliveryError && e.status === 422 && e.code === 'invalid_contact', JSON.stringify(c));
});

test('caracteres sin glifo (emoji, CJK, árabe): se quitan del texto, se cuentan y un bloque que queda vacío se descarta; cirílico, acentos y ñ se conservan', () => {
  const m = buildDocument({ lang: 'es', name: 'Ana 😀', facts: [
    F(1, 'achievement', { text: 'Logro 😀 日本語 مرحبا Привет ñ Ł' }), F(2, 'achievement', { text: '😀😀' }), F(3, 'language', { name: '日本語', level: 'B1' }), F(4, 'skill', { name: 'Excel 😀' }),
  ] });
  assert.equal(m.header.name, 'Ana');
  assert.deepEqual(m.sections.map((s) => s.key), ['skill', 'achievement'], 'el idioma y el logro que quedaron vacíos no dejan secciones ni bloques');
  assert.equal(m.sections.find((s) => s.key === 'achievement').blocks.length, 1);
  assert.equal(m.sections.find((s) => s.key === 'achievement').blocks[0].text, 'Logro Привет ñ Ł');
  assert.equal(m.sections.find((s) => s.key === 'skill').blocks[0].text, 'Excel');
  assert.ok(m.omitted > 0);
  assert.equal(buildDocument({ lang: 'es', name: 'Ana', facts: [F(1, 'skill', { name: 'Ñandú' })] }).omitted, 0, 'sin nada que quitar, no se avisa');
});

test('contacto con caracteres que la fuente no dibuja → 422 (no se calla ni se dibuja un recuadro)', () => {
  for (const c of [{ city: '東京' }, { city: 'Bogotá 😀' }, { email: 'a@b.co😀' }]) assert.throws(() => normalizeContact(c), (e) => e instanceof DeliveryError && e.code === 'invalid_contact', JSON.stringify(c));
});
