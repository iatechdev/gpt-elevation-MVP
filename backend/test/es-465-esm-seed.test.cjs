// ES-465 · Seeds del catálogo esm_*: sin datos personales, sin salario ni empleador, conteos y estado «borrador». Sin base de datos ni red.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { TABLES, createSql, indexSql } = require('../seeds/esm/schema.cjs');
const { parseCopy, convert } = require('../scripts/esmBuildSeed.cjs');

const SEED_FILE = path.join(__dirname, '..', 'migrations', 'data', 'es465-esm-catalog.json');
const text = fs.readFileSync(SEED_FILE, 'utf8');
const seed = JSON.parse(text);
const col = (table, name) => seed.columns[table].indexOf(name);

test('conteos del respaldo en las 15 tablas esm_*', () => {
  const expected = {
    esm_occupations: 6, esm_occupation_i18n: 12, esm_competencies: 52, esm_competency_i18n: 104, esm_proficiency_scales: 1, esm_proficiency_levels: 4,
    esm_competency_level_descriptors: 416, esm_sources: 5, esm_occupation_tasks: 15, esm_task_competency_mappings: 59, esm_occupation_requirements: 22,
    esm_job_postings: 12, esm_job_posting_competencies: 34, esm_job_posting_observations: 12, esm_occupation_task_evidence: 41,
  };
  assert.deepEqual(Object.fromEntries(Object.entries(seed.tables).map(([k, v]) => [k, v.length])), expected);
  assert.equal(TABLES.length, 15);
});

test('sin datos personales: ni correos, ni tablas o columnas de otro producto', () => {
  assert.ok(!/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/.test(text), 'hay un correo electrónico');
  for (const forbidden of ['users', 'messages', 'sessions', 'reflections', 'reminders', 'consent_log', 'crisis_flags', 'user_profiles', 'password', 'rolpassword']) {
    assert.ok(!Object.keys(seed.tables).includes(forbidden), forbidden);
  }
  assert.ok(Object.keys(seed.tables).every((t) => t.startsWith('esm_')));
  assert.ok(!/(user_id|userId|email|phone|telefono|password)/i.test(JSON.stringify(seed.columns)), 'columna de persona');
});

test('sin salario ni empleador: ninguna columna y ningún monto en el contenido', () => {
  const allColumns = Object.values(seed.columns).flat();
  assert.ok(!allColumns.some((c) => /salary|employer/i.test(c)), allColumns.filter((c) => /salary|employer/i.test(c)).join());
  assert.ok(!TABLES.some((t) => /salary|employer/i.test(createSql(t))));
  // Ningún monto en pesos: «$ 1.200.000», «$2.200.000», «COP 1.500.000».
  assert.ok(!/(\$\s?\d[\d.,]{3,}|COP\s?\d)/.test(text), 'hay un monto en pesos');
  // Los nombres de los empleadores del respaldo no están en ningún valor.
  const names = ['Américas BPS', 'Human Servicess', 'IMPULSO TEMPORAL', 'Compensar', 'Job&Talent', 'FLIT SAS', 'Comfama'];
  for (const n of names) assert.ok(!text.includes(n), `aparece el empleador ${n}`);
});

test('borrador editorial: estados, ES y EN presentes, anuncios como muestra', () => {
  assert.equal(seed.status, 'borrador editorial');
  assert.ok(seed.tables.esm_occupations.every((r) => r[col('esm_occupations', 'occupation_status')] === 'draft'));
  const langs = seed.tables.esm_competency_level_descriptors.map((r) => r[col('esm_competency_level_descriptors', 'language_code')]);
  assert.equal(langs.filter((l) => l === 'es').length, 208);
  assert.equal(langs.filter((l) => l === 'en').length, 208);
  assert.ok(seed.tables.esm_competency_level_descriptors.every((r) => r[col('esm_competency_level_descriptors', 'descriptor_status')] === 'editorial_draft'));
  assert.ok(seed.tables.esm_occupation_requirements.every((r) => r[col('esm_occupation_requirements', 'metadata')].not_market_prevalence === true));
  assert.equal(new Set(seed.tables.esm_competency_level_descriptors.map((r) => r[0])).size, 52);
});

test('el DDL: 15 tablas con clave primaria, índices idempotentes, solo lectura de salario/empleador', () => {
  for (const t of TABLES) {
    assert.match(createSql(t), /^CREATE TABLE IF NOT EXISTS "esm_\w+"/);
    assert.match(createSql(t), /PRIMARY KEY/);
    for (const sql of indexSql(t)) assert.match(sql, /^CREATE INDEX IF NOT EXISTS/);
    assert.equal(seed.columns[t.name].length, t.columns.length);
  }
});

test('el lector del respaldo: formato COPY, \\N, escapes, arreglos y json; rechaza cabeceras ajenas', () => {
  const copy = 'COPY public.esm_sources (source_id, title, url) FROM stdin;\nS1\tCon\\ttab y\\nlinea\t\\N\n\\.\n';
  assert.deepEqual(parseCopy(copy, 'esm_sources'), [{ source_id: 'S1', title: 'Con\ttab y\nlinea', url: null }]);
  assert.throws(() => parseCopy('COPY public.users (id) FROM stdin;\n1\n\\.\n', 'esm_sources'), /Cabecera inesperada/);
  assert.throws(() => parseCopy('COPY public.esm_sources (a, b) FROM stdin;\n1\n\\.\n', 'esm_sources'), /columnas/);
  assert.deepEqual(convert('a', '{A1,A3,A4}'), ['A1', 'A3', 'A4']);
  assert.deepEqual(convert('a', '{}'), []);
  assert.deepEqual(convert('j', '{"a": 1}'), { a: 1 });
  assert.equal(convert('t', null), null);
  assert.equal(convert('i', '3'), 3);
});

test('la migración sigue el contrato: up idempotente y down guardado', () => {
  const migration = require('../migrations/20261215010000-es465-esm-catalog.cjs');
  assert.equal(typeof migration.up, 'function');
  assert.equal(typeof migration.down, 'function');
  const source = fs.readFileSync(path.join(__dirname, '..', 'migrations', '20261215010000-es465-esm-catalog.cjs'), 'utf8');
  assert.match(source, /ON CONFLICT DO NOTHING/);
  assert.match(source, /guard-down/);
  assert.ok(!/sync\(\s*\{\s*alter/.test(source));
});
