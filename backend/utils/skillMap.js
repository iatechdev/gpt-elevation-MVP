// backend/utils/skillMap.js
// Skill Map trazable con nivel nullable (ES-29, RF-06). Contrato: docs/elevation-skillmap/21-CONTRATO-SKILL-MAP.md.
// Un nivel (1–4) existe solo si lo sustentan evidencias CONFIRMADAS y VIGENTES de la persona; si no, es null. Autoevaluación y revisión son
// pistas separadas. La confianza se calcula por reglas (la que declara un modelo no está calibrada). Este módulo NO lee ánimo, diario,
// chat ni crisis: su única entrada personal son las evidencias confirmadas (utils/evidence.getConfirmedEvidence).

const { Transaction } = require('sequelize');
const { sequelize } = require('../database');
const SkillAssessment = require('../SkillAssessment');
const SkillBacking = require('../SkillBacking');
const SkillLeadership = require('../SkillLeadership');
const DerivedInvalidation = require('../DerivedInvalidation');
const { encriptarV2, desencriptar } = require('./crypto');
const { normalizeText, redactSecrets } = require('./promptSafety');
const { getConfirmedEvidence } = require('./evidence');
const EvidenceVersion = require('../EvidenceVersion');
const skillCatalog = require('./skillCatalog');
const CareerContextVersion = require('../CareerContextVersion');

const CONFIDENCE_RULE_VERSION = 1;
const AUTONOMY_LEVEL = Object.freeze({ conceptual: 1, assisted: 2, autonomous: 3, leads: 4 });
const MAX_REFS = 8;
const MAX_ATTEMPTS = 6;
const CONFIDENCE_REASONS = Object.freeze({
  single_evidence: { es: 'Se apoya en una sola evidencia.', en: 'It rests on a single piece of evidence.' },
  multiple_evidence: { es: 'Se apoya en dos o más evidencias, todas de autorreporte.', en: 'It rests on two or more pieces of evidence, all self-reported.' },
  examined_provenance: { es: 'Se apoya en dos o más evidencias, con procedencia examinada u observada.', en: 'It rests on two or more pieces of evidence, with examined or observed provenance.' },
});

class SkillMapError extends Error {
  constructor(status, code, es, en, extra = {}) {
    super(`${es} / ${en}`);
    this.status = status;
    this.code = code;
    Object.assign(this, extra);
  }
}
const invalid = (es = 'Datos inválidos.', en = 'Invalid data.') => new SkillMapError(400, 'invalid_input', es, en);
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const onlyKeys = (obj, keys) => Object.keys(obj).every((k) => keys.includes(k));

const claimsOf = (payload) => [payload.responsibility, ...(payload.actions || []), payload.delivered, payload.observedEffect?.claim].filter(Boolean);

// Confianza cualitativa por reglas: depende de la cantidad y la procedencia de la evidencia, no de lo que diga un modelo.
function confidenceFor(evidences) {
  const examined = evidences.some((e) => claimsOf(e.payload).some((c) => c.source && c.source !== 'self_report'));
  if (evidences.length >= 2 && examined) return { confidence: 'high', code: 'examined_provenance' };
  if (evidences.length >= 2) return { confidence: 'medium', code: 'multiple_evidence' };
  return { confidence: 'low', code: 'single_evidence' };
}

// ES-470: qué evidencias son «la misma experiencia»: comparten algún turno de origen del chat. Solo ids propios, nunca contenido ni citas.
// Devuelve Map evidenceId -> id del grupo. Dos respaldos de la misma respuesta de la persona cuentan como una sola experiencia.
async function experienceGroups(userId, refs) {
  const ids = refs.map((ref) => ref.evidenceId);
  const rows = ids.length ? await EvidenceVersion.findAll({ where: { UserId: userId, EvidenceId: ids }, attributes: ['EvidenceId', 'version', 'origins'] }) : [];
  const versionOf = new Map(refs.map((ref) => [ref.evidenceId, ref.version]));
  const parent = new Map(ids.map((id) => [id, id]));
  const find = (id) => { let root = id; while (parent.get(root) !== root) root = parent.get(root); parent.set(id, root); return root; };
  const firstWithTurn = new Map();
  for (const row of rows) {
    if (versionOf.get(row.EvidenceId) !== row.version) continue;
    for (const origin of Array.isArray(row.origins) ? row.origins : []) {
      if (!origin || origin.type !== 'chat_turn') continue;
      if (firstWithTurn.has(origin.id)) parent.set(find(row.EvidenceId), find(firstWithTurn.get(origin.id)));
      else firstWithTurn.set(origin.id, row.EvidenceId);
    }
  }
  return new Map(ids.map((id) => [id, find(id)]));
}

// ES-470 · Techo de nivel por respaldos. Un RESPALDO es una experiencia distinta (dos evidencias de la misma respuesta cuentan una) que la persona confirmó y sigue vigente.
// VALORES DEL PILOTO, SIN VALIDAR CON DATOS: se fijaron por propuesta y aprobación del tech lead (ES-470, 17-dic-2026), no con evidencia observada.
//   0 respaldos → null · 1 → nivel 1 · 1 donde cuenta lo que hizo ella → 2 · 2 distintos → 3 · 3 distintos + declara que lidera o enseña (autonomy 'leads') → 4. Sin esa declaración el tope es 3.
const LEVEL_RULES = Object.freeze({ distinctForLevel3: 2, distinctForLevel4: 3 });
const ownActions = (payload) => Boolean(payload.responsibility && Array.isArray(payload.actions) && payload.actions.length > 0);

// Función pura: `cited` = evidencias confirmadas ({ evidenceId, payload }); `groups` = Map evidenceId -> experiencia.
function ceilingFrom(cited, groups, leads = false) {
  const distinct = new Set(cited.map((e) => groups.get(e.evidenceId) ?? e.evidenceId));
  const own = new Set(cited.filter((e) => ownActions(e.payload)).map((e) => groups.get(e.evidenceId) ?? e.evidenceId));
  let max = 0;
  if (distinct.size >= 1) max = 1;
  if (own.size >= 1) max = 2;
  if (own.size >= LEVEL_RULES.distinctForLevel3) max = 3;
  if (own.size >= LEVEL_RULES.distinctForLevel4 && (leads || cited.some((e) => e.payload.autonomy === 'leads'))) max = 4;
  return { max, distinct: distinct.size };
}
// ES-470: `leads` = la persona declaró «lidero o enseño esto» para esa habilidad (SkillLeadership). Sin skillKey solo cuenta lo que dicen las evidencias.
async function leadsDeclared(userId, skillKey) {
  if (!skillKey) return false;
  const row = await SkillLeadership.findOne({ where: { UserId: userId, skillKey } });
  return Boolean(row && row.declared);
}
async function levelCeiling(userId, cited, skillKey) { return ceilingFrom(cited, await experienceGroups(userId, cited), await leadsDeclared(userId, skillKey)); }

const isoNow = () => new Date();
// ES-295 (como QA-25-01 en el Puente): las autoevaluaciones de una MISMA persona se atienden de una en una dentro de este proceso. Antes, con N simultáneas de la misma habilidad solo una
// ganaba el INSERT por ronda y la última podía necesitar N intentos (> MAX_ATTEMPTS) → 409 aunque no hubiera ningún error real. Límite conocido: la cola es por PROCESO (una sola réplica); con más de
// una réplica el índice único sigue siendo el respaldo y el 409 reintentable (abajo) NO cambia.
const ownerQueues = new Map();
function serialize(userId, fn) {
  const previous = ownerQueues.get(userId) || Promise.resolve();
  const run = previous.then(fn, fn);
  const tail = run.then(() => {}, () => {});
  ownerQueues.set(userId, tail);
  tail.then(() => { if (ownerQueues.get(userId) === tail) ownerQueues.delete(userId); });
  return run;
}

async function ownTransaction(fn) {
  const transaction = await sequelize.transaction();
  try {
    const result = await fn(transaction);
    await transaction.commit();
    return result;
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

async function requireCatalog() {
  const catalog = await skillCatalog.getPublished();
  if (!catalog) throw new SkillMapError(503, 'catalog_unavailable', 'El catálogo de habilidades aún no está disponible.', 'The skill catalog is not available yet.');
  return catalog;
}

function parseSelf(body) {
  if (!isPlain(body) || !onlyKeys(body, ['skillKey', 'level', 'evidenceRefs', 'rationale', 'requestId'])) throw invalid();
  if (typeof body.skillKey !== 'string' || !skillCatalog.KEY_RE.test(body.skillKey)) throw invalid();
  if (body.level !== null && !(Number.isInteger(body.level) && body.level >= 1 && body.level <= 4)) throw invalid();
  if (typeof body.requestId !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(body.requestId)) throw invalid();
  const refs = body.evidenceRefs === undefined ? [] : body.evidenceRefs;
  if (!Array.isArray(refs) || refs.length > MAX_REFS) throw invalid();
  const seen = new Set();
  const evidenceRefs = refs.map((r) => {
    if (!isPlain(r) || !onlyKeys(r, ['evidenceId', 'version']) || !Number.isSafeInteger(r.evidenceId) || r.evidenceId < 1 || !Number.isSafeInteger(r.version) || r.version < 1) throw invalid();
    if (seen.has(r.evidenceId)) throw invalid();
    seen.add(r.evidenceId);
    return { evidenceId: r.evidenceId, version: r.version };
  });
  let rationale = null;
  if (body.rationale !== undefined && body.rationale !== null) {
    if (typeof body.rationale !== 'string') throw invalid();
    rationale = redactSecrets(normalizeText(body.rationale));
    if (rationale.length < 1 || rationale.length > 500) throw invalid('La nota debe tener entre 1 y 500 caracteres.', 'The note must be 1 to 500 characters.');
  }
  return { skillKey: body.skillKey, level: body.level, evidenceRefs, rationale, requestId: body.requestId };
}

const summarize = (row) => ({
  skillKey: row.skillKey, track: row.track, level: row.level, state: row.state, confidence: row.confidence,
  confidenceReason: CONFIDENCE_REASONS[row.confidenceReasonCode], evidenceRefs: row.evidenceRefs, catalogVersion: row.catalogVersion, authoring: row.authoring,
});

// Autoevaluación de la persona. `level: null` retira la vigente. Un nivel exige evidencias propias, confirmadas y en su versión vigente.
async function selfAssess(userId, body) {
  const input = parseSelf(body);
  const catalog = await requireCatalog();
  const skill = catalog.skills.get(input.skillKey);
  if (!skill) throw new SkillMapError(400, 'unknown_skill', 'Habilidad fuera del catálogo.', 'Skill is not in the catalog.');

  if (input.level === null) {
    return ownTransaction(async (transaction) => {
      const current = await SkillAssessment.findAll({ where: { UserId: userId, skillKey: input.skillKey, track: 'self', status: 'current' }, transaction, lock: Transaction.LOCK.UPDATE });
      for (const row of current) await row.update({ status: 'superseded' }, { transaction });
      return { cleared: current.length > 0 };
    });
  }
  if (!input.evidenceRefs.length) {
    throw new SkillMapError(422, 'evidence_required', 'Un nivel necesita al menos una evidencia.', 'A level needs at least one piece of evidence.');
  }
  const confirmed = new Map((await getConfirmedEvidence(userId, 'skill-map')).map((e) => [e.evidenceId, e]));
  const cited = input.evidenceRefs.map((ref, index) => {
    const found = confirmed.get(ref.evidenceId);
    if (!found || found.version !== ref.version) {
      throw new SkillMapError(422, 'evidence_not_valid', 'Una evidencia no existe, no está confirmada o ya no es la versión vigente.', 'A piece of evidence does not exist, is not confirmed, or is no longer the current version.', { index });
    }
    return found;
  });
  const ceiling = await levelCeiling(userId, cited, input.skillKey);
  if (input.level > ceiling.max) {
    throw new SkillMapError(422, 'level_above_ceiling', `Con los respaldos confirmados, el nivel más alto posible es ${ceiling.max}.`, `With the confirmed backing, the highest possible level is ${ceiling.max}.`, { ceiling: ceiling.max });
  }
  const { confidence, code } = confidenceFor(cited);
  const autonomies = cited.map((e) => AUTONOMY_LEVEL[e.payload.autonomy]).filter(Boolean);
  // Discrepancia entre el nivel de la persona y lo que declaran sus propias evidencias: requiere revisión humana, no se resuelve sola.
  const state = autonomies.length && Math.abs(input.level - Math.max(...autonomies)) >= 2 ? 'contradictory' : 'initial';

  return serialize(userId, async () => { for (let attempt = 1; ; attempt++) {
    try {
      return await ownTransaction(async (transaction) => {
        const repeated = await SkillAssessment.findOne({ where: { UserId: userId, requestId: input.requestId }, transaction });
        if (repeated) return { assessment: summarize(repeated), created: false };
        const current = await SkillAssessment.findAll({ where: { UserId: userId, skillKey: input.skillKey, track: 'self', status: 'current' }, transaction, lock: Transaction.LOCK.UPDATE });
        for (const row of current) await row.update({ status: 'superseded' }, { transaction });
        const row = await SkillAssessment.create({
          UserId: userId, skillKey: input.skillKey, track: 'self', level: input.level, state, catalogVersion: catalog.version, rubricHash: skill.rubricHash,
          evidenceRefs: input.evidenceRefs, confidence, confidenceReasonCode: code, confidenceRuleVersion: CONFIDENCE_RULE_VERSION,
          rationale: input.rationale === null ? null : encriptarV2(input.rationale), authoring: 'person', status: 'current', requestId: input.requestId,
        }, { transaction });
        return { assessment: summarize(row), created: true };
      });
    } catch (error) {
      if (error && error.name === 'SequelizeUniqueConstraintError' && attempt < MAX_ATTEMPTS) continue;
      if (error && error.name === 'SequelizeUniqueConstraintError') throw new SkillMapError(409, 'conflict', 'Otro cambio ocurrió al mismo tiempo. Reintenta.', 'Another change happened at the same time. Retry.');
      throw error;
    }
  } });
}

// El mapa: una entrada por habilidad del catálogo vigente. Sin evidencia vigente el nivel es null. Sin agregados ni porcentajes.
// ES-121: claves de habilidad de los insights AUTORIZADOS y vigentes (versión activa del puente). Metadato privado de la persona: no es nivel ni evidencia.
async function skillsInConversation(userId) {
  const row = await CareerContextVersion.findOne({ where: { UserId: userId, status: 'active' }, attributes: ['id', 'origins'] });
  return new Set(((row && row.origins) || []).map((o) => o.skillKey).filter(Boolean));
}

// ES-470: ids de las evidencias confirmadas y vigentes que respaldan una habilidad: las ligadas a ella al confirmar un respaldo y las que cita su evaluación propia vigente.
function backingIdsOf(links, rows, confirmed, skillKey) {
  const ids = new Set(links.filter((l) => l.skillKey === skillKey).map((l) => l.EvidenceId));
  const own = rows.find((r) => r.skillKey === skillKey && r.track === 'self');
  if (own) for (const ref of own.evidenceRefs) ids.add(ref.evidenceId);
  return [...ids].filter((id) => confirmed.has(id)).sort((a, b) => a - b);
}

async function getMap(userId) {
  const catalog = await requireCatalog();
  const confirmed = new Map((await getConfirmedEvidence(userId, 'skill-map')).map((e) => [e.evidenceId, e]));
  const rows = await SkillAssessment.findAll({ where: { UserId: userId, status: 'current' } });
  const conversation = await skillsInConversation(userId);
  // ES-470: respaldos vigentes por habilidad (los ligados a ella más los que cita su evaluación vigente) y techo de nivel. Un solo cálculo de experiencias para todo el mapa.
  const links = await SkillBacking.findAll({ where: { UserId: userId } });
  const leads = new Set((await SkillLeadership.findAll({ where: { UserId: userId } })).filter((l) => l.declared).map((l) => l.skillKey));
  const backingIds = (skillKey) => backingIdsOf(links, rows, confirmed, skillKey);
  const allRefs = new Map();
  for (const skill of catalog.skills.values()) for (const id of backingIds(skill.skillKey)) allRefs.set(id, { evidenceId: id, version: confirmed.get(id).version });
  const groups = allRefs.size ? await experienceGroups(userId, [...allRefs.values()]) : new Map();
  const skills = [];
  for (const skill of catalog.skills.values()) {
    const entry = { skillKey: skill.skillKey, type: skill.type, labels: skill.labels, territories: skill.territories ?? [], rubric: { levels: skill.rubric.levels, source: skill.rubric.source, verifiedAt: skill.rubric.verifiedAt }, self: null, review: null };
    for (const track of ['self', 'review']) {
      const row = rows.find((r) => r.skillKey === skill.skillKey && r.track === track);
      if (!row) continue;
      // Si alguna evidencia citada cambió, se borró o dejó de estar vigente, el nivel deja de mostrarse hasta recalcular.
      const stale = row.evidenceRefs.some((ref) => confirmed.get(ref.evidenceId)?.version !== ref.version);
      entry[track] = {
        level: stale ? null : row.level, state: stale ? 'stale' : row.state, stale, catalogOutdated: row.rubricHash !== skill.rubricHash, confidence: row.confidence,
        confidenceReason: CONFIDENCE_REASONS[row.confidenceReasonCode], evidenceCount: row.evidenceRefs.length, authoring: row.authoring,
        rationale: row.rationale ? desencriptar(row.rationale) : null, needsReview: !stale && row.state === 'contradictory',
      };
    }
    const ids = backingIds(skill.skillKey);
    entry.backingCount = ids.length;
    entry.leadsDeclared = leads.has(skill.skillKey);
    entry.levelCeiling = ceilingFrom(ids.map((id) => confirmed.get(id)), groups, entry.leadsDeclared).max;
    entry.state = entry.self || entry.review ? (entry.review || entry.self).state : 'no_evidence';
    entry.inConversation = conversation.has(skill.skillKey) && !['self', 'review'].some((track) => entry[track] && entry[track].level !== null);
    skills.push(entry);
  }
  // Los eventos de invalidación de evidencia ya están reflejados en este cálculo: se marcan como procesados.
  // ES-110: las invalidaciones de la hoja de vida (versión borrada o autorización retirada) también están reflejadas aquí (lo derivado salió «para revisión»): se consumen igual.
  const pending = await DerivedInvalidation.findAll({ where: { UserId: userId, sourceType: ['evidence', 'resume'], handledAt: null } });
  for (const event of pending) await event.update({ handledAt: isoNow() });
  return { catalogVersion: catalog.version, skills };
}

const normalizeForQuote = (s) => normalizeText(String(s)).replace(/\s+/g, ' ').toLowerCase();
function evidenceTexts(payload) {
  const out = [];
  const walk = (value) => {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (isPlain(value)) Object.values(value).forEach(walk);
  };
  walk(payload);
  return out.map(normalizeForQuote);
}

// Validación pura de la salida de un modelo (la usará la propuesta con IA de ES-28). Descarta lo inválido y explica por qué; nunca confía
// en la confianza que declare el modelo. `skillKeys`: Set del catálogo vigente. `evidence`: Map evidenceId -> { version, payload }.
function validateAssessmentOutput(output, { skillKeys, evidence }) {
  const valid = [];
  const rejected = [];
  if (!Array.isArray(output) || output.length > 20) return { valid, rejected: [{ index: -1, reason: 'schema' }] };
  const seen = new Set();
  output.forEach((item, index) => {
    const reject = (reason) => rejected.push({ index, reason });
    if (!isPlain(item) || !onlyKeys(item, ['skillKey', 'level', 'evidenceRefs', 'rationale'])) return reject('schema');
    if (typeof item.skillKey !== 'string' || !skillKeys.has(item.skillKey)) return reject('unknown_skill');
    if (seen.has(item.skillKey)) return reject('duplicate_skill');
    if (item.level !== null && !(Number.isInteger(item.level) && item.level >= 1 && item.level <= 4)) return reject('level');
    if (!Array.isArray(item.evidenceRefs) || item.evidenceRefs.length > MAX_REFS) return reject('schema');
    if (item.level !== null && item.evidenceRefs.length === 0) return reject('level_without_evidence');
    if (typeof item.rationale !== 'string' || item.rationale.length < 1 || item.rationale.length > 500) return reject('rationale');
    const refs = [];
    for (const ref of item.evidenceRefs) {
      if (!isPlain(ref) || !onlyKeys(ref, ['evidenceId', 'version', 'quote']) || !Number.isSafeInteger(ref.evidenceId) || !Number.isSafeInteger(ref.version)) return reject('schema');
      const owned = evidence.get(ref.evidenceId);
      if (!owned || owned.version !== ref.version) return reject('evidence_not_owned_or_stale');
      if (ref.quote !== undefined) {
        const quote = normalizeForQuote(ref.quote);
        if (typeof ref.quote !== 'string' || !quote || !evidenceTexts(owned.payload).some((t) => t.includes(quote))) return reject('quote_not_found');
      }
      refs.push({ evidenceId: ref.evidenceId, version: ref.version });
    }
    seen.add(item.skillKey);
    valid.push({ skillKey: item.skillKey, level: item.level, evidenceRefs: refs, rationale: redactSecrets(normalizeText(item.rationale)) });
  });
  return { valid, rejected };
}

module.exports = {
  SkillMapError, selfAssess, getMap, validateAssessmentOutput, confidenceFor, CONFIDENCE_RULE_VERSION, LEVEL_RULES, ceilingFrom, levelCeiling, leadsDeclared,
  // Internos que reutiliza la confirmación de las propuestas de la IA (ES-28).
  shared: { backingIdsOf, experienceGroups, summarize, AUTONOMY_LEVEL, CONFIDENCE_REASONS, ownTransaction, requireCatalog, MAX_ATTEMPTS, queueSize: () => ownerQueues.size }, // queueSize: solo para pruebas (ES-295/E256-1: la cola debe vaciarse)
};
