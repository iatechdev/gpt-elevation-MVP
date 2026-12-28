// ES-537 · Una misma situación sale como UN solo logro (sin IA, sin base de datos): lectura pura sobre evidencias ya confirmadas.
const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { buildDocument } = require('../utils/resumeDocument');
const { storyOf, collapseEpisodes } = require('../utils/resumeBacking');

const ev = (evidenceId, payload) => ({ evidenceId, version: 1, origin: 'talk', situation: payload.situation, ...storyOf(payload) });
const F = (id, kind, value) => ({ id, kind, origin: 'resume', status: 'confirmed', value });
const ROUTES = { situation: 'Reorganicé las rutas de reparto de la bodega norte', responsibility: 'Yo decidía el orden de las rutas', actions: [{ text: 'Reorganicé las rutas por zonas' }, { text: 'Agrupé los pedidos urgentes en la primera ruta' }], delivered: { text: 'Todos los pedidos urgentes salieron ese mismo día' } };
const SECOND = { situation: 'En mi segundo empleo atendía el mostrador de una ferretería', responsibility: 'Yo atendía a los clientes', actions: [{ text: 'Asesoré a los clientes sobre herramientas' }], delivered: { text: 'Los clientes volvían por mis recomendaciones' } };

test('tres evidencias de la misma situación (una por capacidad) salen como un solo logro, sin viñetas repetidas', () => {
  const a = ev(1, { ...ROUTES, title: 'Reorganización de rutas' });
  const b = ev(2, { ...ROUTES, title: 'Rutas de reparto reorganizadas', situation: 'Reorganicé las rutas de reparto de la bodega norte este año', actions: [{ text: 'Reorganicé las rutas por zonas' }] });
  const c = ev(3, { ...ROUTES, title: 'Entregas urgentes el mismo día', situation: 'Las rutas de reparto de la bodega norte estaban desordenadas' });
  const out = collapseEpisodes([a, b, c]);
  assert.equal(out.length, 1);
  assert.equal(out[0].evidenceId, 1); // se queda la de menor id: su clave e1 no cambia
  assert.deepEqual(out[0].mergedEvidenceIds, [2, 3]);
  const doc = buildDocument({ lang: 'es', name: 'Ana', facts: [F(1, 'skill', { name: 'Orden' })], backing: { achievements: out, skills: [] } });
  const stories = doc.sections.find((s) => s.key === 'achievement').blocks.filter((b) => b.kind === 'story');
  assert.equal(stories.length, 1);
  const lines = stories[0].lines;
  assert.equal(new Set(lines.map((l) => l.toLowerCase())).size, lines.length);
  assert.equal(lines.filter((l) => /pedidos urgentes salieron/i.test(l)).length, 1);
});

test('situaciones distintas (otro empleo) siguen siendo logros separados', () => {
  const out = collapseEpisodes([ev(1, { ...ROUTES, title: 'Rutas' }), ev(2, { ...SECOND, title: 'Atención en ferretería' })]);
  assert.deepEqual(out.map((o) => o.evidenceId), [1, 2]);
  assert.equal(out[0].mergedEvidenceIds, undefined);
});

test('dos evidencias con situaciones distintas pero dos viñetas casi iguales cuentan como el mismo episodio', () => {
  const x = ev(1, { ...ROUTES, title: 'A', situation: 'Cambio en la bodega norte' });
  const y = ev(2, { ...ROUTES, title: 'B', situation: 'Pedidos urgentes sin salir a tiempo' });
  assert.equal(collapseEpisodes([x, y]).length, 1);
});

test('no cambia nada guardado: las entradas no se modifican y sin evidencias el resultado es vacío', () => {
  const a = ev(1, { ...ROUTES, title: 'R' }); const b = ev(2, { ...ROUTES, title: 'R2' });
  const before = JSON.stringify([a, b]);
  collapseEpisodes([a, b]);
  assert.equal(JSON.stringify([a, b]), before);
  assert.deepEqual(collapseEpisodes([]), []);
});

test('EN: la misma situación en inglés también sale una sola vez', () => {
  const en = { situation: 'I reorganized the delivery routes of the north warehouse', responsibility: 'I decided the route order', actions: [{ text: 'I reorganized the routes by zone' }], delivered: { text: 'All urgent orders left the same day' } };
  assert.equal(collapseEpisodes([ev(1, { ...en, title: 'Routes' }), ev(2, { ...en, title: 'Urgent orders', situation: 'I reorganized the delivery routes of the north warehouse last year' })]).length, 1);
});
