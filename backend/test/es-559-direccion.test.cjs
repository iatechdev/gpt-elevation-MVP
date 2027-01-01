// ES-559 · «Dirección»: qué cambió entre lo que se leyó y lo de hoy (función pura, sin base ni IA) y la forma de la migración.
const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { diffSources } = require('../utils/directions');

const catalog = { skills: new Map([['organizacion', { labels: { es: 'Organización', en: 'Organization' } }], ['comunicacion', { labels: { es: 'Comunicación', en: 'Communication' } }]]) };
const snap = (a, s) => ({ a, s });

test('sin foto anterior (filas de antes de ES-559) no se inventa un detalle', () => {
  assert.equal(diffSources(null, snap([], []), catalog), null);
  assert.equal(diffSources(snap([], []), null, catalog), null);
});

test('respuestas: nueva, cambiada y fuera de las últimas 20 se cuentan por separado; solo conteos', () => {
  const before = snap([[1, 'h1'], [2, 'h2'], [3, 'h3']], ['organizacion']);
  const now = snap([[2, 'h2'], [3, 'CAMBIADA'], [4, 'h4'], [5, 'h5']], ['organizacion']);
  const d = diffSources(before, now, catalog);
  assert.deepEqual(d.answers, { added: 2, edited: 1, removed: 1 });
  assert.deepEqual(d.links, { talk: true, map: false });
  assert.deepEqual(Object.keys(d).sort(), ['answers', 'capacities', 'links']);
});

test('capacidades: agregadas y quitadas salen con la etiqueta del catálogo (ES y EN) y enlazan al Mapa; una clave fuera del catálogo no se nombra', () => {
  const d = diffSources(snap([[1, 'h']], ['organizacion', 'vieja']), snap([[1, 'h']], ['comunicacion', 'otra']), catalog);
  assert.deepEqual(d.capacities.added, [{ skillKey: 'comunicacion', label: { es: 'Comunicación', en: 'Communication' } }]);
  assert.deepEqual(d.capacities.removed, [{ skillKey: 'organizacion', label: { es: 'Organización', en: 'Organization' } }]);
  assert.deepEqual(d.links, { talk: false, map: true });
});

test('sin cambios reales no hay aviso en ninguna etapa', () => {
  const same = snap([[1, 'h1']], ['organizacion']);
  const d = diffSources(same, structuredClone(same), catalog);
  assert.deepEqual(d.answers, { added: 0, edited: 0, removed: 0 }); assert.deepEqual(d.links, { talk: false, map: false });
});

test('migración: cinco columnas ADITIVAS e idempotentes, con down protegido por la guarda común', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../migrations/20270101000000-es559-direccion-cambios.cjs'), 'utf8');
  for (const col of ['sourceSnapshot', 'confirmedId', 'confirmedAt', 'confirmedHash', 'discarded']) assert.match(src, new RegExp(`ADD COLUMN IF NOT EXISTS "${col}"`));
  assert.ok(!/DROP|DELETE|TRUNCATE|NOT NULL/.test(src.split('async function down')[0]), 'el up no borra ni exige nada');
  assert.match(src, /guard-down\.cjs/);
});
