// ES-489 · Entrega v2 (servidor, sin IA): logros confirmados y palabras clave en el modelo del documento y en el PDF. Funciones puras + escritor real de PDF
// (el texto se vuelve a leer con pdfjs). La prueba con PostgreSQL y HTTP reales es integration/es-489-postgres.cjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64); // storyOf vive en un módulo que carga modelos
const { buildDocument } = require('../utils/resumeDocument');
const { storyOf } = require('../utils/resumeBacking');
const { renderResumePdf } = require('../utils/resumeDeliveryPdf');
const { extractResumeText } = require('../utils/resumePdf');

const F = (id, kind, value) => ({ id, kind, origin: 'resume', status: 'confirmed', value });
const story = (evidenceId, title, lines, origin = 'map') => ({ evidenceId, version: 1, origin, title, lines });
const key = (skillKey, es, en) => ({ skillKey, labels: { es, en }, evidenceIds: [1] });

test('sin `backing` el documento es el de ES-471: sin secciones nuevas y con los mismos conteos', () => {
  const m = buildDocument({ lang: 'es', name: 'Ana', facts: [F(1, 'skill', { name: 'Organización' })] });
  assert.deepEqual(m.counts, { confirmed: 1 });
  assert.deepEqual(m.sections.map((s) => s.key), ['skill']);
});

test('logros: cada uno lleva su origen (Hablar o Mapa), sin cita; el título y las líneas son lo que dijo la persona', () => {
  const m = buildDocument({ lang: 'es', name: 'Ana', facts: [], backing: { achievements: [story(7, 'Ordené el archivo', ['Los papeles estaban sueltos', 'Los clasifiqué por proveedor'], 'talk'), story(9, 'Coordiné un pedido', ['Llamé a tres proveedores'])], skills: [] } });
  const section = m.sections.find((s) => s.key === 'achievement');
  assert.equal(section.heading, 'Logros');
  assert.deepEqual(section.blocks.map((b) => [b.kind, b.title, b.sources[0].origin, b.sources[0].evidenceId]), [['story', 'Ordené el archivo', 'talk', 7], ['story', 'Coordiné un pedido', 'map', 9]]);
  assert.deepEqual(section.blocks[0].lines, ['Los papeles estaban sueltos', 'Los clasifiqué por proveedor']);
  assert.deepEqual(m.counts, { confirmed: 0, achievements: 2, achievementsOmitted: 0, skills: 0, contributions: 0 });
  for (const b of section.blocks) assert.deepEqual(Object.keys(b.sources[0]).sort(), ['evidenceId', 'origin', 'version']); // ni turno ni cita
});

test('los logros nuevos van después de los de la hoja de vida, en la misma sección', () => {
  const m = buildDocument({ lang: 'en', name: 'Ana', facts: [F(1, 'achievement', { text: 'Cut search time' })], backing: { achievements: [story(7, 'Sorted the archive', ['Sorted by vendor'])], skills: [] } });
  const section = m.sections.find((s) => s.key === 'achievement');
  assert.equal(section.heading, 'Key achievements');
  assert.deepEqual(section.blocks.map((b) => b.kind), ['bullet', 'story']);
});

test('palabras clave: la etiqueta sale en el idioma pedido, sin nivel, dentro de «Competencias clave», sin repetir las de la hoja de vida', () => {
  const backing = { achievements: [], skills: [key('comunicacion', 'Comunicación', 'Communication'), key('organizacion', 'Organización', 'Organization')] };
  const es = buildDocument({ lang: 'es', name: 'Ana', facts: [F(1, 'skill', { name: 'organización' })], backing });
  const block = es.sections.find((s) => s.key === 'skill').blocks;
  assert.deepEqual(block.map((b) => b.text), ['organización', 'Comunicación']);
  assert.deepEqual(block[1].sources, [{ skillKey: 'comunicacion', origin: 'map' }]);
  assert.equal(JSON.stringify(es).includes('level'), false);
  const en = buildDocument({ lang: 'en', name: 'Ana', facts: [], backing });
  assert.deepEqual(en.sections.find((s) => s.key === 'skill').blocks.map((b) => b.text), ['Communication · Organization']);
  assert.equal(en.sections.find((s) => s.key === 'skill').heading, 'Key skills');
});

test('lo que la fuente no dibuja se quita y se cuenta; un logro sin título no entra', () => {
  const m = buildDocument({ lang: 'es', name: 'Ana', facts: [], backing: { achievements: [story(1, 'Logro 😀 con emoji', ['línea 😀']), story(2, '😀', ['solo emoji'])], skills: [] } });
  const blocks = m.sections.find((s) => s.key === 'achievement').blocks;
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].title, 'Logro con emoji');
  assert.ok(m.omitted >= 3);
});

test('storyOf: lee situación, responsabilidad, acciones, meta, entrega y efecto SOLO si se declaró; nada más', () => {
  const s = storyOf({ title: ' T ', situation: 'S', responsibility: { text: 'R', source: 'self_report' }, actions: [{ text: 'A1' }, { text: 'A2' }], goal: 'G', delivered: { text: 'D' }, observedEffect: { known: false, claim: { text: 'NO' } }, learning: 'APRENDIZAJE', alternatives: 'ALT' });
  assert.deepEqual(s, { title: 'T', lines: ['S', 'R', 'A1', 'A2', 'G', 'D'], parts: { actions: ['A1', 'A2'], responsibility: 'R', results: ['D'] } }); // ES-530: partes para las viñetas (sin meta)
  assert.deepEqual(storyOf({ title: 'T', observedEffect: { known: true, claim: { text: 'E' } } }).lines, ['E']);
  assert.deepEqual(storyOf(null), { title: '', lines: [], parts: { actions: [], responsibility: '', results: [] } });
});

test('PDF real: logros y palabras clave salen como texto; el orden es el del documento y no hay símbolos sueltos', async () => {
  const m = buildDocument({ lang: 'es', name: 'Ana', facts: [F(1, 'achievement', { text: 'Redujo las búsquedas' })], backing: { achievements: [story(7, 'Ordené el archivo', ['Los papeles estaban sueltos', 'Los clasifiqué por proveedor'], 'talk')], skills: [key('comunicacion', 'Comunicación', 'Communication')] } });
  const text = (await extractResumeText(await renderResumePdf(m, ''))).text;
  const at = (needle) => { const i = text.indexOf(needle); assert.ok(i >= 0, needle); return i; };
  assert.ok(at('Competencias clave') < at('Comunicación') && at('Logros') < at('Redujo las búsquedas'));
  assert.ok(at('Redujo las búsquedas') < at('Ordené el archivo') && at('Ordené el archivo') < at('Los papeles estaban sueltos') && at('Los papeles estaban sueltos') < at('Los clasifiqué por proveedor'));
  assert.equal(/[\u0000□�]/.test(text), false);
});
