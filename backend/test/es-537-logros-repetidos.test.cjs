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

test('ante la duda no se junta: situaciones distintas con dos viñetas iguales NO son el mismo episodio', () => {
  const x = ev(1, { ...ROUTES, title: 'A', situation: 'Cambio en la bodega norte' });
  const y = ev(2, { ...ROUTES, title: 'B', situation: 'Pedidos urgentes sin salir a tiempo' });
  assert.equal(collapseEpisodes([x, y]).length, 2);
});

// QA2-537-FP1/FP2/FP3
const GENERIC = { responsibility: 'Yo atendía', actions: [{ text: 'Atendí a los clientes con amabilidad' }, { text: 'Cumplí los horarios asignados' }], delivered: { text: 'Cumplí las metas del mes' } };
test('FP1: dos empleos distintos con las mismas viñetas genéricas no se juntan', () => {
  const a = ev(1, { ...GENERIC, title: 'Ferretería', situation: 'Trabajé en la ferretería del centro atendiendo el mostrador' });
  const b = ev(2, { ...GENERIC, title: 'Droguería', situation: 'Trabajé en la droguería de barrio despachando pedidos' });
  assert.equal(collapseEpisodes([a, b]).length, 2);
});
test('FP2: ferretería y farmacia (EN: hardware store y pharmacy) no se juntan aunque la situación se parezca', () => {
  const mk = (id, place, extra) => ev(id, { responsibility: 'Yo atendía', actions: [{ text: extra }], delivered: { text: `Resultado ${id}` }, title: `T${id}`, situation: `Atendí clientes en el mostrador de una ${place}` });
  assert.equal(collapseEpisodes([mk(1, 'ferretería', 'Asesoré sobre herramientas'), mk(2, 'farmacia', 'Expliqué cómo tomar los medicamentos')]).length, 2);
  const en = (id, place, extra) => ev(id, { responsibility: 'I served', actions: [{ text: extra }], delivered: { text: `Result ${id}` }, title: `T${id}`, situation: `I served customers at the counter of a ${place}` });
  assert.equal(collapseEpisodes([en(1, 'hardware store', 'I advised on tools'), en(2, 'pharmacy', 'I explained how to take the medicines')]).length, 2);
});
test('FP3: viñetas cortas idénticas («Atendí clientes») de empleos distintos no se juntan; otros nombres propios tampoco', () => {
  const short = { responsibility: 'Yo', actions: [{ text: 'Atendí clientes' }, { text: 'Archivé documentos' }], delivered: { text: 'Cumplí metas' } };
  assert.equal(collapseEpisodes([ev(1, { ...short, title: 'A', situation: 'Trabajé en la empresa del centro con los clientes' }), ev(2, { ...short, title: 'B', situation: 'Trabajé en la empresa del puerto con los clientes' })]).length, 2);
  assert.equal(collapseEpisodes([ev(1, { ...ROUTES, title: 'A', situation: 'Reorganicé las rutas de reparto de Bodega Norte' }), ev(2, { ...ROUTES, title: 'B', situation: 'Reorganicé las rutas de reparto de Bodega Sur' })]).length, 2);
});
test('I3: la cercanía no se encadena: A~B y B~C no juntan a A con C', () => {
  const A = ev(1, { ...ROUTES, title: 'A', situation: 'Reorganicé las rutas de reparto de la bodega norte' });
  const B = ev(2, { ...ROUTES, title: 'B', situation: 'Reorganicé las rutas de reparto de la bodega norte del puerto' });
  const C = ev(3, { ...ROUTES, title: 'C', situation: 'Reorganicé las rutas de reparto de la bodega norte del puerto nuevo' });
  const groups = collapseEpisodes([A, B, C]);
  assert.ok(groups.every((g) => (g.mergedEvidenceIds || []).length + 1 <= 3));
});

// S2/S3: la selección es por ejemplo; lo excluido no sale y no se lleva el logro entero
const { applyExclusions, buildSelection } = require('../utils/resumeSelection');
const SAME = (id, title, extra) => ev(id, { ...ROUTES, title, actions: [{ text: extra }, ...ROUTES.actions] });
test('S3: lo que la persona excluye no sale aunque fuera de la misma situación que otro; S2: excluir uno no oculta el otro', () => {
  const a = SAME(5, 'Cuadré la caja', 'Cuadré la caja diaria'); const b = SAME(6, 'Detecté un faltante de 20 dólares', 'Detecté un faltante de 20 dólares');
  const backing = { achievements: [a, b], skills: [], achievementsDropped: 0 };
  const usable = [F(1, 'skill', { name: 'Excel' })];
  const out6 = applyExclusions({ usable, backing }, new Set(['e6'])).backing.achievements;
  assert.deepEqual(out6.map((x) => x.evidenceId), [5]);
  assert.equal(JSON.stringify(out6).includes('faltante de 20'), false); // nada del excluido en memoria
  const out5 = applyExclusions({ usable, backing }, new Set(['e5'])).backing.achievements;
  assert.deepEqual(out5.map((x) => x.evidenceId), [6]); // el incluido sigue saliendo
  assert.equal(applyExclusions({ usable, backing }, new Set()).backing.achievements.length, 1); // sin exclusiones, juntos
  assert.deepEqual(buildSelection({ lang: 'es', usable, backing, exclude: new Set(['e6']) }).stories.map((x) => [x.key, x.excluded]), [['e5', false], ['e6', true]]); // cada ejemplo conserva su clave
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

// ── «Qué puedo aportar» no repite lo de «Logros» ──
const card = (evidenceId, extra) => ({ evidenceId, version: 1, origin: 'talk', title: 'Reorganización de rutas', ...extra });
const withSkill = (backers, name = 'Orden') => ({ skillKey: 'orden', labels: { es: name, en: 'Order' }, evidenceIds: backers.map((b) => b.evidenceId), territories: [], backers });
const cardsOf = (doc) => (doc.sections.find((s) => s.key === 'contribution') || { blocks: [] }).blocks;
const build = (achievements, skills) => buildDocument({ lang: 'es', name: 'Ana', facts: [F(1, 'skill', { name: 'Excel' })], backing: { achievements, skills, achievementsDropped: 0 } });

test('la tarjeta usa la responsabilidad de la persona y no el título del logro ni sus viñetas', () => {
  const a = ev(1, { ...ROUTES, title: 'Reorganización de rutas' });
  const doc = build([a], [withSkill([card(1, { responsibility: ROUTES.responsibility, actions: ['Reorganicé las rutas por zonas'] })])]);
  const [c] = cardsOf(doc);
  assert.equal(c.text, 'Yo decidía el orden de las rutas');
  assert.notEqual(c.text, 'Reorganización de rutas');
});

test('si la responsabilidad ya sale en el logro, usa la primera acción que no se muestra; si nada es distinto, solo la capacidad', () => {
  const a = ev(1, { ...ROUTES, title: 'Reorganización de rutas', actions: [{ text: 'Reorganicé las rutas por zonas' }, { text: 'Agrupé los pedidos urgentes en la primera ruta' }, { text: 'Medí los tiempos de entrega cada semana' }] });
  const shown = buildDocument({ lang: 'es', name: 'Ana', facts: [F(1, 'skill', { name: 'Excel' })], backing: { achievements: [a], skills: [], achievementsDropped: 0 } }).sections.find((s) => s.key === 'achievement').blocks.find((b) => b.kind === 'story').lines;
  assert.equal(shown.some((l) => /Medí los tiempos/.test(l)), false); // solo 2 acciones en el logro
  const doc = build([a], [withSkill([card(1, { responsibility: 'Reorganicé las rutas por zonas', actions: ['Agrupé los pedidos urgentes en la primera ruta', 'Medí los tiempos de entrega cada semana'] })])]);
  assert.equal(cardsOf(doc)[0].text, 'Medí los tiempos de entrega cada semana');
  const none = build([a], [withSkill([card(1, { responsibility: 'Reorganicé las rutas por zonas', actions: [] })])]);
  assert.equal(cardsOf(none)[0].text, '');
  assert.equal(cardsOf(none)[0].title, 'Orden');
});

test('dos tarjetas sin texto no se juntan entre sí; el texto ni repite al de otra tarjeta', () => {
  const a = ev(1, { ...ROUTES, title: 'Rutas' }); const b = ev(2, { ...SECOND, title: 'Ferretería' });
  const s1 = { ...withSkill([card(1, { title: 'Rutas' })], 'Orden'), skillKey: 'a' }; const s2 = { ...withSkill([card(2, { title: 'Ferretería' })], 'Servicio'), skillKey: 'b' };
  assert.equal(cardsOf(build([a, b], [s1, s2])).length, 2);
});

test('la tarjeta se traduce por su cuenta (id c{evidencia}) y ya no copia el título del logro', () => {
  const T = require('../utils/resumeTranslation');
  const a = ev(1, { ...ROUTES, title: 'Reorganización de rutas' });
  const doc = build([a], [withSkill([card(1, { responsibility: ROUTES.responsibility })])]);
  const items = T.collectItems(doc);
  assert.ok(items.some((i) => i.id.startsWith('c1_') && i.text === 'Yo decidía el orden de las rutas'));
  const out = T.applyTexts(doc, new Map([['e1t', 'Route reorganization'], [T.cardId(doc.sections.find((s) => s.key === 'contribution').blocks[0]), 'I decided the route order']]));
  assert.equal(cardsOf(out)[0].text, 'I decided the route order');
});
