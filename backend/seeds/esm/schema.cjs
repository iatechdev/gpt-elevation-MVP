// ES-465 · Esquema CONGELADO de las tablas esm_* (catálogo de cargos y competencias de Colombia, borrador editorial; origen: respaldo de Alejo del 23-nov-2026).
// Lo usan: la migración (crea y carga), el generador de seeds (qué columnas se leen del respaldo) y las pruebas. NO se edita después de publicada la migración.
// Decisiones de Mauricio/Infra (ES-465): solo estas 15 tablas; fuera salary_* y el nombre del empleador (employer_name, employer_confidential); sin las tablas de marco ESCO/O*NET
// (por eso esm_sources.version_id queda como texto SIN clave foránea). Las tablas son de SOLO LECTURA para la aplicación.
// kind: t=text, d=date, ts=timestamptz, n=numeric(4,3), i=integer, b=boolean, j=jsonb, a=text[].
const IN = (col, values) => `CHECK (${col} IN (${values.map((v) => `'${v}'`).join(', ')}))`;
const LANG = (col = 'language_code') => IN(col, ['en', 'es']);
const CONF = 'CHECK (confidence >= 0 AND confidence <= 1)';

const TABLES = [
  { name: 'esm_occupations', pk: ['occupation_id'], columns: [['occupation_id', 't', true], ['geography_code', 't', true, "'UNSPECIFIED'"], ['occupation_status', 't', true, "'draft'"], ['created_at', 'ts', true, 'now()']],
    checks: [IN('occupation_status', ['draft', 'active', 'deprecated'])] },
  { name: 'esm_occupation_i18n', pk: ['occupation_id', 'language_code', 'locale'], columns: [['occupation_id', 't', true], ['language_code', 't', true], ['locale', 't', true, "'und'"], ['title', 't', true], ['description', 't', false]],
    checks: [LANG()], fks: [['occupation_id', 'esm_occupations', 'occupation_id', true]] },
  { name: 'esm_competencies', pk: ['competency_id'], unique: [['competency_code']], columns: [['competency_id', 't', true], ['competency_code', 't', true], ['domain', 't', true], ['record_status', 't', true, "'proposed_v1'"], ['created_at', 'ts', true, 'now()']],
    checks: [IN('record_status', ['proposed_v1', 'reviewed', 'active', 'deprecated'])], indexes: [['domain']] },
  { name: 'esm_competency_i18n', pk: ['competency_id', 'language_code', 'locale'], columns: [['competency_id', 't', true], ['language_code', 't', true], ['locale', 't', true, "'und'"], ['label', 't', true], ['definition', 't', true], ['behavioral_indicators', 't', true],
    ['translation_status', 't', true, "'editorial_draft'"], ['translation_source', 't', true, "'Elevation-SkillMap editorial adaptation; human review required'"]],
    checks: [LANG()], fks: [['competency_id', 'esm_competencies', 'competency_id', true]] },
  { name: 'esm_proficiency_scales', pk: ['scale_id'], columns: [['scale_id', 't', true], ['scale_name_en', 't', true], ['scale_name_es', 't', true], ['ownership', 't', true], ['disclaimer', 't', true]] },
  { name: 'esm_proficiency_levels', pk: ['scale_id', 'level_code'], unique: [['scale_id', 'sort_order']], columns: [['scale_id', 't', true], ['level_code', 't', true], ['sort_order', 'i', true], ['label_en', 't', true], ['label_es', 't', true], ['descriptor_en', 't', true], ['descriptor_es', 't', true]],
    checks: ['CHECK (sort_order > 0)'], fks: [['scale_id', 'esm_proficiency_scales', 'scale_id', true]] },
  { name: 'esm_competency_level_descriptors', pk: ['competency_id', 'scale_id', 'level_code', 'language_code'], columns: [['competency_id', 't', true], ['scale_id', 't', true], ['level_code', 't', true], ['language_code', 't', true], ['descriptor', 't', true], ['descriptor_status', 't', true, "'editorial_draft'"]],
    checks: [LANG(), IN('descriptor_status', ['editorial_draft', 'reviewed', 'active', 'deprecated'])],
    fks: [['competency_id', 'esm_competencies', 'competency_id', true], ['scale_id', 'esm_proficiency_scales', 'scale_id', false], [['scale_id', 'level_code'], 'esm_proficiency_levels', ['scale_id', 'level_code'], false]], indexes: [['competency_id'], ['scale_id', 'level_code']] },
  // version_id: texto sin clave foránea (las tablas de marco no se importan).
  { name: 'esm_sources', pk: ['source_id'], columns: [['source_id', 't', true], ['version_id', 't', false], ['title', 't', true], ['publisher', 't', true], ['url', 't', true], ['evidence_note', 't', false], ['license_note', 't', false], ['checked_on', 'd', true, 'CURRENT_DATE']] },
  { name: 'esm_occupation_tasks', pk: ['task_id'], columns: [['task_id', 't', true], ['occupation_id', 't', true], ['task_type', 't', true], ['title_en', 't', true], ['title_es', 't', true], ['description_en', 't', true], ['description_es', 't', true],
    ['source_id', 't', false], ['confidence', 'n', true], ['review_status', 't', true, "'editorial_draft'"], ['metadata', 'j', true, "'{}'::jsonb"]],
    checks: [CONF, IN('task_type', ['observed_job_ad_theme', 'standardized_task', 'editorial_project'])], fks: [['occupation_id', 'esm_occupations', 'occupation_id', true], ['source_id', 'esm_sources', 'source_id', false]], indexes: [['occupation_id', 'task_type']] },
  { name: 'esm_task_competency_mappings', pk: ['task_id', 'competency_id'], columns: [['task_id', 't', true], ['competency_id', 't', true], ['mapping_type', 't', true], ['confidence', 'n', true], ['rationale', 't', true], ['review_status', 't', true, "'editorial_draft'"]],
    checks: [CONF, IN('mapping_type', ['exact_match', 'close_match', 'related', 'example_of'])], fks: [['task_id', 'esm_occupation_tasks', 'task_id', true], ['competency_id', 'esm_competencies', 'competency_id', false]], indexes: [['competency_id']] },
  { name: 'esm_occupation_requirements', pk: ['requirement_id'], columns: [['requirement_id', 't', true], ['occupation_id', 't', true], ['requirement_type', 't', true], ['requirement_label', 't', true], ['requirement_status', 't', true], ['frequency_count', 'i', false], ['sample_size', 'i', false],
    ['geography_code', 't', true, "'CO'"], ['observation_date', 'd', true], ['evidence_note', 't', true], ['source_posting_ids', 'a', true, "'{}'::text[]"], ['metadata', 'j', true, "'{}'::jsonb"]],
    checks: ['CHECK (frequency_count IS NULL OR sample_size IS NULL OR frequency_count <= sample_size)', 'CHECK (frequency_count IS NULL OR frequency_count >= 0)', 'CHECK (sample_size IS NULL OR sample_size > 0)'],
    fks: [['occupation_id', 'esm_occupations', 'occupation_id', true]], indexes: [['occupation_id', 'geography_code', 'observation_date']] },
  // Sin employer_name ni employer_confidential (decisión ES-465).
  { name: 'esm_job_postings', pk: ['posting_id'], unique: [['source_id', 'listing_url']], columns: [['posting_id', 't', true], ['source_id', 't', true], ['listing_url', 't', true], ['original_title', 't', true], ['geography_code', 't', true, "'CO'"], ['city', 't', false],
    ['role_cluster', 't', true], ['occupation_id', 't', false], ['first_observed_on', 'd', true], ['metadata', 'j', true, "'{}'::jsonb"]],
    fks: [['occupation_id', 'esm_occupations', 'occupation_id', false], ['source_id', 'esm_sources', 'source_id', false]], indexes: [['occupation_id', 'geography_code'], ['source_id', 'first_observed_on']] },
  { name: 'esm_job_posting_competencies', pk: ['posting_id', 'competency_id'], columns: [['posting_id', 't', true], ['competency_id', 't', true], ['mapping_basis', 't', true], ['confidence', 'n', true], ['evidence_note', 't', true], ['review_status', 't', true, "'editorial_draft'"]],
    checks: [CONF], fks: [['posting_id', 'esm_job_postings', 'posting_id', true], ['competency_id', 'esm_competencies', 'competency_id', false]], indexes: [['competency_id']] },
  // Sin ningún salary_* (salary_raw, salary_amount_min/max, salary_currency, salary_period, salary_parse_status).
  { name: 'esm_job_posting_observations', pk: ['observation_id'], unique: [['posting_id', 'observed_on']], columns: [['observation_id', 't', true], ['posting_id', 't', true], ['observed_on', 'd', true], ['published_on', 'd', false], ['verification_status', 't', true], ['application_signal', 't', false],
    ['work_mode_raw', 't', false], ['contract_raw', 't', false], ['experience_raw', 't', false], ['education_raw', 't', false], ['ai_mention_status', 't', true], ['ai_mention_evidence', 't', false], ['tasks_observed', 'j', true, "'[]'::jsonb"], ['tools_observed', 'j', true, "'[]'::jsonb"],
    ['evidence_note', 't', false], ['metadata', 'j', true, "'{}'::jsonb"]],
    checks: [IN('ai_mention_status', ['explicit', 'not_mentioned', 'unclear'])], fks: [['posting_id', 'esm_job_postings', 'posting_id', true]] },
  { name: 'esm_occupation_task_evidence', pk: ['task_id', 'posting_id'], columns: [['task_id', 't', true], ['posting_id', 't', true], ['evidence_note', 't', true]],
    fks: [['task_id', 'esm_occupation_tasks', 'task_id', true], ['posting_id', 'esm_job_postings', 'posting_id', true]], indexes: [['posting_id']] },
];

const SQL_TYPE = { t: 'text', d: 'date', ts: 'timestamp with time zone', n: 'numeric(4,3)', i: 'integer', b: 'boolean', j: 'jsonb', a: 'text[]' };
const list = (v) => (Array.isArray(v) ? v : [v]);
const q = (cols) => list(cols).map((c) => `"${c}"`).join(', ');

function createSql(t) {
  const lines = t.columns.map(([name, kind, notNull, def]) => `  "${name}" ${SQL_TYPE[kind]}${def ? ` DEFAULT ${def}` : ''}${notNull ? ' NOT NULL' : ''}`);
  lines.push(`  PRIMARY KEY (${q(t.pk)})`);
  for (const u of t.unique || []) lines.push(`  UNIQUE (${q(u)})`);
  for (const c of t.checks || []) lines.push(`  ${c}`);
  for (const [cols, ref, refCols, cascade] of t.fks || []) lines.push(`  FOREIGN KEY (${q(cols)}) REFERENCES "${ref}" (${q(refCols)})${cascade ? ' ON DELETE CASCADE' : ''}`);
  return `CREATE TABLE IF NOT EXISTS "${t.name}" (\n${lines.join(',\n')}\n)`;
}
const indexSql = (t) => (t.indexes || []).map((cols) => `CREATE INDEX IF NOT EXISTS "${t.name}_${list(cols).join('_')}_idx" ON "${t.name}" (${q(cols)})`);

module.exports = { TABLES, SQL_TYPE, createSql, indexSql, names: TABLES.map((t) => t.name) };
