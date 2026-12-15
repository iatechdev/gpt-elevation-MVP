// ES-465 · Lectura del catálogo esm_* (cargos y competencias de Colombia). SOLO LECTURA; todo es borrador editorial.
// No hay datos de personas en estas tablas. No se devuelve salario ni nombre de empleador (ni siquiera existen en la base).
// Consulta SQL directa (sin modelos Sequelize): las tablas las crea la migración 20261215010000-es465-esm-catalog, no sync().
const { sequelize } = require('../database');

const ID_RE = /^[A-Za-z0-9_:.-]{1,80}$/;

const NOTICE = {
  es: 'Borrador editorial. Los anuncios son una muestra intencional, no una medida del mercado; una mención en un anuncio no mide el nivel de una persona. Sin salarios ni porcentajes de mercado.',
  en: 'Editorial draft. The job ads are an intentional sample, not a measure of the market; a mention in an ad does not measure a person\'s level. No salaries or market percentages.',
};

const rows = (sql, bind) => sequelize.query(sql, { bind, type: sequelize.QueryTypes.SELECT });
const pair = (es, en) => ({ es: es ?? null, en: en ?? null });

async function listOccupations() {
  const data = await rows(`
    SELECT o.occupation_id, o.geography_code, o.occupation_status,
      (SELECT title FROM esm_occupation_i18n i WHERE i.occupation_id = o.occupation_id AND i.language_code = 'es' LIMIT 1) AS title_es,
      (SELECT title FROM esm_occupation_i18n i WHERE i.occupation_id = o.occupation_id AND i.language_code = 'en' LIMIT 1) AS title_en,
      (SELECT description FROM esm_occupation_i18n i WHERE i.occupation_id = o.occupation_id AND i.language_code = 'es' LIMIT 1) AS description_es,
      (SELECT description FROM esm_occupation_i18n i WHERE i.occupation_id = o.occupation_id AND i.language_code = 'en' LIMIT 1) AS description_en
    FROM esm_occupations o ORDER BY o.occupation_id`);
  return {
    status: 'borrador',
    notice: NOTICE,
    occupations: data.map((r) => ({
      id: r.occupation_id, country: r.geography_code, status: r.occupation_status === 'draft' ? 'borrador' : r.occupation_status,
      title: pair(r.title_es, r.title_en), description: pair(r.description_es, r.description_en),
    })),
  };
}

async function getOccupation(id) {
  if (typeof id !== 'string' || !ID_RE.test(id)) return null;
  const [occ] = await rows('SELECT occupation_id, geography_code, occupation_status FROM esm_occupations WHERE occupation_id = $1', [id]);
  if (!occ) return null;
  const [i18n, tasks, requirements, postings] = await Promise.all([
    rows('SELECT language_code, title, description FROM esm_occupation_i18n WHERE occupation_id = $1', [id]),
    rows(`SELECT task_id, task_type, title_es, title_en, description_es, description_en, confidence, review_status, source_id
          FROM esm_occupation_tasks WHERE occupation_id = $1 ORDER BY task_id`, [id]),
    rows(`SELECT requirement_id, requirement_type, requirement_label, requirement_status, frequency_count, sample_size, geography_code, observation_date, evidence_note
          FROM esm_occupation_requirements WHERE occupation_id = $1 ORDER BY requirement_id`, [id]),
    rows(`SELECT posting_id, source_id, listing_url, original_title, city, first_observed_on
          FROM esm_job_postings WHERE occupation_id = $1 ORDER BY posting_id`, [id]),
  ]);
  const taskIds = tasks.map((t) => t.task_id);
  const postingIds = postings.map((p) => p.posting_id);
  const [taskMaps, postingComps] = await Promise.all([
    taskIds.length ? rows('SELECT task_id, competency_id, mapping_type, confidence, rationale FROM esm_task_competency_mappings WHERE task_id = ANY($1::text[]) ORDER BY task_id, competency_id', [taskIds]) : [],
    postingIds.length ? rows('SELECT posting_id, competency_id, confidence FROM esm_job_posting_competencies WHERE posting_id = ANY($1::text[]) ORDER BY posting_id, competency_id', [postingIds]) : [],
  ]);
  const competencyIds = [...new Set([...taskMaps, ...postingComps].map((m) => m.competency_id))];
  const sourceIds = [...new Set([...tasks.map((t) => t.source_id), ...postings.map((p) => p.source_id)].filter(Boolean))];
  const [competencies, levels, descriptors, sources] = await Promise.all([
    competencyIds.length ? rows(`SELECT c.competency_id, c.competency_code, c.domain, i.language_code, i.label, i.definition, i.behavioral_indicators
                                 FROM esm_competencies c JOIN esm_competency_i18n i ON i.competency_id = c.competency_id
                                 WHERE c.competency_id = ANY($1::text[]) ORDER BY c.competency_id`, [competencyIds]) : [],
    rows('SELECT scale_id, level_code, sort_order, label_es, label_en, descriptor_es, descriptor_en FROM esm_proficiency_levels ORDER BY scale_id, sort_order'),
    competencyIds.length ? rows(`SELECT competency_id, scale_id, level_code, language_code, descriptor FROM esm_competency_level_descriptors
                                 WHERE competency_id = ANY($1::text[]) ORDER BY competency_id, level_code, language_code`, [competencyIds]) : [],
    sourceIds.length ? rows('SELECT source_id, title, publisher, url, checked_on FROM esm_sources WHERE source_id = ANY($1::text[]) ORDER BY source_id', [sourceIds]) : [],
  ]);
  const scales = await rows('SELECT scale_id, scale_name_es, scale_name_en, disclaimer FROM esm_proficiency_scales ORDER BY scale_id');

  const byLang = (lang) => i18n.find((r) => r.language_code === lang) || {};
  const comp = new Map();
  for (const r of competencies) {
    const c = comp.get(r.competency_id) || { id: r.competency_id, code: r.competency_code, domain: r.domain, label: pair(), definition: pair(), behavioralIndicators: pair(), levels: [] };
    c.label[r.language_code] = r.label; c.definition[r.language_code] = r.definition; c.behavioralIndicators[r.language_code] = r.behavioral_indicators;
    comp.set(r.competency_id, c);
  }
  for (const d of descriptors) {
    const c = comp.get(d.competency_id); if (!c) continue;
    let lvl = c.levels.find((l) => l.scaleId === d.scale_id && l.levelCode === d.level_code);
    if (!lvl) { lvl = { scaleId: d.scale_id, levelCode: d.level_code, descriptor: pair() }; c.levels.push(lvl); }
    lvl.descriptor[d.language_code] = d.descriptor;
  }
  const order = new Map(levels.map((l) => [`${l.scale_id}/${l.level_code}`, l.sort_order]));
  for (const c of comp.values()) c.levels.sort((a, b) => order.get(`${a.scaleId}/${a.levelCode}`) - order.get(`${b.scaleId}/${b.levelCode}`));

  return {
    status: 'borrador',
    notice: NOTICE,
    occupation: {
      id: occ.occupation_id, country: occ.geography_code, status: occ.occupation_status === 'draft' ? 'borrador' : occ.occupation_status,
      title: pair(byLang('es').title, byLang('en').title), description: pair(byLang('es').description, byLang('en').description),
    },
    tasks: tasks.map((t) => ({
      id: t.task_id, type: t.task_type, title: pair(t.title_es, t.title_en), description: pair(t.description_es, t.description_en), confidence: Number(t.confidence), reviewStatus: t.review_status, sourceId: t.source_id,
      competencies: taskMaps.filter((m) => m.task_id === t.task_id).map((m) => ({ competencyId: m.competency_id, mappingType: m.mapping_type, confidence: Number(m.confidence), rationale: m.rationale })),
    })),
    requirements: requirements.map((r) => ({
      id: r.requirement_id, type: r.requirement_type, label: r.requirement_label, status: r.requirement_status, frequencyCount: r.frequency_count, sampleSize: r.sample_size,
      country: r.geography_code, observationDate: r.observation_date, evidenceNote: r.evidence_note,
    })),
    competencies: [...comp.values()],
    scales: scales.map((s) => ({ id: s.scale_id, name: pair(s.scale_name_es, s.scale_name_en), disclaimer: s.disclaimer,
      levels: levels.filter((l) => l.scale_id === s.scale_id).map((l) => ({ code: l.level_code, order: l.sort_order, label: pair(l.label_es, l.label_en), descriptor: pair(l.descriptor_es, l.descriptor_en) })) })),
    sampleAds: postings.map((p) => ({
      id: p.posting_id, sourceId: p.source_id, url: p.listing_url, title: p.original_title, city: p.city, observedOn: p.first_observed_on,
      competencyIds: postingComps.filter((m) => m.posting_id === p.posting_id).map((m) => m.competency_id),
    })),
    sources: sources.map((s) => ({ id: s.source_id, title: s.title, publisher: s.publisher, url: s.url, checkedOn: s.checked_on })),
  };
}

module.exports = { listOccupations, getOccupation, NOTICE };
