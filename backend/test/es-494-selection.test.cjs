// ES-494 · claves de exclusión y selección: lógica pura (la prueba con Postgres y HTTP está en integration/es-494-postgres.cjs).
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseExclude, applyExclusions, buildSelection } = require('../utils/resumeSelection');
const { buildDocument } = require('../utils/resumeDocument');

const F = (id, kind, value) => ({ id, kind, origin: 'resume', status: 'confirmed', value });
const usable = [F(7, 'experience', { role: 'Auxiliar', organization: 'Org', startYear: 2020, endYear: null, isCurrent: true }), F(9, 'achievement', { text: 'Reduje el cierre' }), F(11, 'education', { kind: 'certification', title: 'Curso X', institution: 'Inst', year: 2022 })];
const backing = {
  achievements: [{ evidenceId: 5, version: 1, origin: 'map', title: 'Armé un calendario', lines: ['Nadie olvidaba'] }, { evidenceId: 6, version: 1, origin: 'talk', title: 'Ordené el archivo', lines: [] }],
  achievementsDropped: 2, territoryLabels: { dir: { es: 'Dirección', en: 'Leadership' } },
  skills: [{ skillKey: 'com', labels: { es: 'Comunicación', en: 'Communication' }, evidenceIds: [5, 6], territories: ['dir'], level: 2, backers: [{ evidenceId: 5, version: 1, origin: 'map', title: 'Armé un calendario' }, { evidenceId: 6, version: 1, origin: 'talk', title: 'Ordené el archivo' }] }],
};

test('parseExclude: claves por origen, esquema cerrado, texto con comas solo si se pide, sin recortar en silencio', () => {
  assert.deepEqual([...parseExclude(['f1', 'e22', 'kcom_x', 'f1'])], ['f1', 'e22', 'kcom_x']);
  assert.deepEqual([...parseExclude('f1,e2', { csv: true })], ['f1', 'e2']);
  assert.equal(parseExclude(undefined).size, 0); assert.equal(parseExclude('', { csv: true }).size, 0);
  for (const bad of ['f1', {}, null, 5, ['f0'], ['f01'], ['x1'], ['kÑ'], ['f1', 2], Array.from({ length: 501 }, (_, i) => `f${i + 1}`)]) assert.throws(() => parseExclude(bad), (e) => e.status === 400, JSON.stringify(bad).slice(0, 40));
  for (const bad of ['f1,', ',f1', 'f1,,f2', 'f1;f2', null]) assert.throws(() => parseExclude(bad, { csv: true }), (e) => e.status === 400, String(bad));
});

test('applyExclusions: resta por origen sin tocar la entrada; sin exclusiones devuelve lo mismo', () => {
  const snapshot = JSON.stringify({ usable, backing });
  assert.equal(applyExclusions({ usable, backing }, new Set()).usable, usable);
  const out = applyExclusions({ usable, backing }, new Set(['f9', 'e5', 'kinexistente']));
  assert.deepEqual(out.usable.map((f) => f.id), [7, 11]);
  assert.deepEqual(out.backing.achievements.map((a) => a.evidenceId), [6]);
  assert.deepEqual(out.backing.skills[0].backers.map((b) => b.evidenceId), [6]); // el logro excluido tampoco respalda tarjetas
  assert.deepEqual(out.backing.skills[0].evidenceIds, [6]);
  assert.equal(applyExclusions({ usable, backing }, new Set(['kcom'])).backing.skills.length, 0);
  assert.equal(JSON.stringify({ usable, backing }), snapshot);
});

test('QA2-542-02/04: sin ningún respaldo que quede, la palabra clave se retira (también del perfil y las tarjetas); y repetir claves no cambia nada', () => {
  const out = applyExclusions({ usable, backing }, new Set(['e5', 'e6']));
  assert.deepEqual(out.backing.skills, []);
  const sel = buildSelection({ lang: 'es', usable, backing, exclude: new Set(['e5', 'e6']) }).keywords[0];
  assert.deepEqual([sel.excluded, sel.withoutBacking], [true, true]);
  const half = buildSelection({ lang: 'es', usable, backing, exclude: new Set(['e5']) }).keywords[0];
  assert.deepEqual([half.excluded, half.withoutBacking], [false, false]);
  const doc = buildDocument({ lang: 'es', name: 'Ana', facts: out.usable, backing: out.backing });
  assert.ok(!JSON.stringify(doc).includes('Capacidades con respaldo') && !doc.sections.some((s) => s.key === 'contribution'));
  assert.deepEqual([...parseExclude(['f1', 'f1', 'f1'])], ['f1']);
  assert.equal(parseExclude(Array.from({ length: 600 }, () => 'f1')).size, 1);
  assert.throws(() => parseExclude(Array.from({ length: 501 }, (_, i) => `f${i + 1}`)), (e) => e.status === 400);
});

test('el documento sin lo excluido no contiene su texto ni en el perfil ni en las tarjetas', () => {
  const { usable: u, backing: b } = applyExclusions({ usable, backing }, new Set(['f9', 'e5', 'e6']));
  const doc = JSON.stringify(buildDocument({ lang: 'es', name: 'Ana', facts: u, backing: b }));
  assert.ok(!doc.includes('Reduje el cierre') && !doc.includes('Armé un calendario') && !doc.includes('Ordené el archivo'));
  assert.ok(!doc.includes('Comunicación') && doc.includes('Curso X')); // sin respaldo restante la palabra clave también sale
});

test('buildSelection: todo lo elegible con claves, categoría principal, respaldo y nivel solo informativo; marca lo excluido', () => {
  const s = buildSelection({ lang: 'es', usable, backing, exclude: new Set(['f9', 'e6']) });
  assert.deepEqual(s.facts.map((f) => [f.key, f.section, f.excluded]), [['f7', 'experience', false], ['f9', 'achievement', true], ['f11', 'certification', false]]);
  assert.deepEqual(s.stories.map((x) => [x.key, x.origin, x.excluded]), [['e5', 'map', false], ['e6', 'talk', true]]);
  assert.deepEqual([s.keywords[0].key, s.keywords[0].territory, s.keywords[0].level, s.keywords[0].backerCount, s.keywords[0].excluded], ['kcom', { id: 'dir', label: 'Dirección' }, 2, 2, false]);
  assert.equal(s.storiesOmitted, 2);
  assert.equal(buildSelection({ lang: 'en', usable, backing, exclude: new Set() }).keywords[0].label, 'Communication');
  assert.deepEqual(buildSelection({ lang: 'es', usable, backing: null, exclude: null }).stories, []);
  assert.equal(JSON.stringify(buildDocument({ lang: 'es', name: 'Ana', facts: usable, backing })).includes('"level"'), false); // el nivel no entra en la hoja
});
