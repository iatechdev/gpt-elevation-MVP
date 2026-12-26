// backend/utils/skillBackings.js
// ES-470 · «Mapa»: lo que la persona ve y toca de sus respaldos. Todo se ata al titular (userId viene del token) y nada llama a la IA.
//   - Ver respaldos de una habilidad, Quitar uno, declarar «lidero o enseño esto» y recalcular el nivel (siempre el techo de lo vigente).
//   - Borrador de respaldos propuestos sin confirmar: una fila por persona, cifrada, vence a los 7 días.
// Los números del techo son valores del piloto sin validar con datos (utils/skillMap.js, LEVEL_RULES).

const { createHash, randomUUID } = require('crypto');
const SkillAssessment = require('../SkillAssessment');
const SkillBacking = require('../SkillBacking');
const SkillLeadership = require('../SkillLeadership');
const BackingDraft = require('../BackingDraft');
const EvidenceVersion = require('../EvidenceVersion');
const evidence = require('./evidence');
const skillMap = require('./skillMap');
const skillCatalog = require('./skillCatalog');
const { encriptarV2, desencriptar } = require('./crypto');
const { getTalkAnswers } = require('./guidedTalk');

const { SkillMapError } = skillMap;
const REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;
const DRAFT_DAYS = 7;
const MAX_REFS = 8; // el mismo límite de evidencias por evaluación que en utils/skillMap.js
const MAX_QUOTE = 300;
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const bad = () => new SkillMapError(400, 'invalid_input', 'Datos inválidos.', 'Invalid data.');
const notFound = () => new SkillMapError(404, 'unknown_skill', 'Habilidad fuera del catálogo.', 'Skill is not in the catalog.');
const evidenceNotFound = () => new SkillMapError(404, 'evidence_not_found', 'Respaldo no encontrado.', 'Backing not found.');
const derivedId = (prefix, ...parts) => `${prefix}-${createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 40)}`;

async function requireSkill(skillKey) {
  if (typeof skillKey !== 'string' || !skillCatalog.KEY_RE.test(skillKey)) throw notFound();
  const catalog = await skillMap.shared.requireCatalog();
  if (!catalog.skills.has(skillKey)) throw notFound();
  return catalog;
}

// La frase que la persona puede corregir: lo entregado, o su responsabilidad, o el título (en ese orden).
const sentenceOf = (payload) => (payload.delivered && payload.delivered.text) || (payload.responsibility && payload.responsibility.text) || payload.title || '';
const clip = (text) => (typeof text === 'string' && text.length > MAX_QUOTE ? `${text.slice(0, MAX_QUOTE - 1)}…` : text);

/** Todo lo vigente de una habilidad: respaldos, techo, declaración y nivel mostrado. Solo lectura. */
async function viewOf(userId, skillKey) {
  const confirmed = new Map((await evidence.getConfirmedEvidence(userId, 'skill-map')).map((e) => [e.evidenceId, e]));
  const links = await SkillBacking.findAll({ where: { UserId: userId, skillKey } });
  const rows = await SkillAssessment.findAll({ where: { UserId: userId, skillKey, status: 'current' } });
  const ids = skillMap.shared.backingIdsOf(links, rows, confirmed, skillKey);
  const cited = ids.map((id) => confirmed.get(id));
  const refs = cited.map((e) => ({ evidenceId: e.evidenceId, version: e.version }));
  const groups = refs.length ? await skillMap.shared.experienceGroups(userId, refs) : new Map();
  const leads = await skillMap.leadsDeclared(userId, skillKey);
  const ceiling = skillMap.ceilingFrom(cited, groups, leads);

  const versions = refs.length ? await EvidenceVersion.findAll({ where: { UserId: userId, EvidenceId: ids } }) : [];
  const versionOf = new Map(versions.filter((v) => refs.some((r) => r.evidenceId === v.EvidenceId && r.version === v.version)).map((v) => [v.EvidenceId, v]));
  // La cita se guarda solo como huella; lo que la persona dijo se muestra desde su propia respuesta en «Hablar» (si ya no existe, queda en null).
  const answers = new Map((await getTalkAnswers(userId)).map(({ id, text }) => [id, text]));
  const backings = cited.map((e) => {
    const version = versionOf.get(e.evidenceId);
    const turn = (Array.isArray(version && version.origins) ? version.origins : []).find((o) => o && o.type === 'chat_turn');
    const text = turn ? answers.get(turn.id) : undefined;
    return {
      evidenceId: e.evidenceId, version: e.version, source: turn ? 'conversation' : 'direct',
      date: version ? version.createdAt : null, sentence: sentenceOf(e.payload), quote: text ? clip(text) : null,
      saysWhatYouDid: Boolean(e.payload.responsibility && Array.isArray(e.payload.actions) && e.payload.actions.length > 0),
      experienceId: groups.get(e.evidenceId) ?? e.evidenceId,
    };
  });
  const own = rows.find((r) => r.track === 'self');
  const stale = own ? own.evidenceRefs.some((ref) => confirmed.get(ref.evidenceId)?.version !== ref.version) : false;
  return { skillKey, level: own && !stale ? own.level : null, ceiling, leadsDeclared: leads, backings, refs, cited };
}
const publicView = ({ skillKey, level, ceiling, leadsDeclared, backings }) => ({ skillKey, level, ceiling, leadsDeclared, backings });

async function listBackings(userId, skillKey) {
  await requireSkill(skillKey);
  return publicView(await viewOf(userId, skillKey));
}

/** Pone el nivel de la persona en el techo de sus respaldos vigentes; sin respaldos, sin nivel (null). No llama a la IA. */
async function recalculate(userId, skillKey, requestId) {
  const view = await viewOf(userId, skillKey);
  if (view.refs.length === 0) {
    await skillMap.selfAssess(userId, { skillKey, level: null, requestId });
  } else {
    // Con más respaldos que el máximo por evaluación se citan los primeros: el techo se calcula con los mismos.
    const refs = view.refs.slice(0, MAX_REFS);
    const cited = view.cited.slice(0, MAX_REFS);
    const groups = await skillMap.shared.experienceGroups(userId, refs);
    const ceiling = skillMap.ceilingFrom(cited, groups, view.leadsDeclared);
    await skillMap.selfAssess(userId, { skillKey, level: ceiling.max, evidenceRefs: refs, requestId });
  }
  const after = await viewOf(userId, skillKey);
  return { skillKey, level: after.level, ceiling: after.ceiling };
}

async function recalculateRoute(userId, skillKey, body) {
  await requireSkill(skillKey);
  if (!isPlain(body) || !Object.keys(body).every((k) => k === 'requestId') || typeof body.requestId !== 'string' || !REQUEST_ID.test(body.requestId)) throw bad();
  return recalculate(userId, skillKey, body.requestId);
}

/** «Lidero o enseño esto en situaciones complejas»: lo declara la persona (no se verifica) y solo habilita el nivel 4. Idempotente. */
async function setLeadership(userId, skillKey, body) {
  await requireSkill(skillKey);
  if (!isPlain(body) || !Object.keys(body).every((k) => ['declared', 'requestId'].includes(k)) || typeof body.declared !== 'boolean'
    || typeof body.requestId !== 'string' || !REQUEST_ID.test(body.requestId)) throw bad();
  const row = await SkillLeadership.findOne({ where: { UserId: userId, skillKey } });
  const changed = !row || row.declared !== body.declared;
  if (!row) await SkillLeadership.create({ UserId: userId, skillKey, declared: body.declared, requestId: body.requestId });
  else if (changed) await row.update({ declared: body.declared, requestId: body.requestId });
  const current = await viewOf(userId, skillKey);
  // Solo hay nivel que recalcular si ya hay respaldos o una evaluación vigente.
  if (changed && (current.refs.length > 0 || current.level !== null)) await recalculate(userId, skillKey, derivedId('lead', body.requestId, skillKey, String(body.declared)));
  const after = await viewOf(userId, skillKey);
  return { skillKey, leadsDeclared: after.leadsDeclared, level: after.level, ceiling: after.ceiling, changed };
}

/** Quitar un respaldo: deja de contar para esa habilidad. Solo se borra la evidencia si ninguna otra habilidad la usa; la hoja de vida y las conversaciones no se tocan. */
async function removeBacking(userId, skillKey, evidenceId) {
  await requireSkill(skillKey);
  const id = Number(evidenceId);
  if (!Number.isSafeInteger(id) || id < 1) throw evidenceNotFound();
  const view = await viewOf(userId, skillKey);
  if (!view.backings.some((b) => b.evidenceId === id)) throw evidenceNotFound(); // ajeno, borrado o de otra habilidad: misma respuesta
  await SkillBacking.destroy({ where: { UserId: userId, skillKey, EvidenceId: id } });
  const others = await SkillBacking.count({ where: { UserId: userId, EvidenceId: id } });
  const usedElsewhere = others > 0 || (await SkillAssessment.findAll({ where: { UserId: userId, status: 'current' } }))
    .some((r) => r.skillKey !== skillKey && r.evidenceRefs.some((ref) => ref.evidenceId === id));
  if (!usedElsewhere) await evidence.remove(userId, id);
  await recalculate(userId, skillKey, derivedId('rm', randomUUID()));
  return publicView(await viewOf(userId, skillKey));
}

// ES-530: la misma regla de edición para corregir un respaldo ya guardado y para editar la propuesta ANTES de confirmarla. Devuelve una copia; no toca la entrada.
function cleanSentence(value) {
  if (typeof value !== 'string') throw bad();
  const sentence = value.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (sentence.length < 1 || sentence.length > 1000) throw bad();
  return sentence;
}
function applySentence(payload, sentence) {
  const next = { ...payload };
  if (next.delivered && next.delivered.text) next.delivered = { text: sentence, source: 'self_report' };
  else if (next.responsibility && next.responsibility.text) next.responsibility = { text: sentence, source: 'self_report' };
  else { if (sentence.length > 120) throw bad(); next.title = sentence; }
  return next;
}

/** Corregir la frase de un respaldo (la corrige la persona; queda como escrita por ella). Crea una versión nueva de la evidencia y recalcula; nada llama a la IA. */
async function correctBacking(userId, skillKey, evidenceId, body) {
  await requireSkill(skillKey);
  const id = Number(evidenceId);
  if (!Number.isSafeInteger(id) || id < 1) throw evidenceNotFound();
  if (!isPlain(body) || !Object.keys(body).every((k) => ['sentence', 'requestId'].includes(k)) || typeof body.sentence !== 'string'
    || typeof body.requestId !== 'string' || !REQUEST_ID.test(body.requestId)) throw bad();
  const sentence = cleanSentence(body.sentence);
  const view = await viewOf(userId, skillKey);
  const target = view.cited.find((e) => e.evidenceId === id);
  if (!target) throw evidenceNotFound(); // ajeno, borrado o de otra habilidad: misma respuesta
  const payload = applySentence(target.payload, sentence);
  const row = await EvidenceVersion.findOne({ where: { UserId: userId, EvidenceId: id, version: target.version } });
  const origins = (Array.isArray(row && row.origins) ? row.origins : []).filter((o) => o && o.type === 'chat_turn').map((o) => ({ type: 'chat_turn', id: o.id }));
  await evidence.update(userId, id, { payload, status: 'confirmed', baseVersion: target.version, requestId: derivedId('fix', body.requestId, String(id)), origins },
    { ownUse: Boolean(row && row.hasChatOrigin && row.consentVersion == null) });
  await recalculate(userId, skillKey, derivedId('fx', randomUUID()));
  return publicView(await viewOf(userId, skillKey));
}

/** Liga una evidencia recién confirmada con la habilidad que respalda (idempotente). */
async function linkBacking(userId, skillKey, evidenceId) {
  const [row] = await SkillBacking.findOrCreate({ where: { UserId: userId, skillKey, EvidenceId: evidenceId }, defaults: { UserId: userId, skillKey, EvidenceId: evidenceId } });
  return row;
}

// ---- Borrador de respaldos propuestos (7 días) ----

const draftExpiry = () => new Date(Date.now() + DRAFT_DAYS * 24 * 60 * 60 * 1000);

/** Guarda (reemplazando el anterior) lo que la IA propuso y la persona aún no confirmó. Solo ids, textos de la propuesta y citas de SUS respuestas. */
async function saveDraft(userId, proposals) {
  const payload = encriptarV2(JSON.stringify(proposals.map(({ skillKey, label, payload: p, origins }) => ({ skillKey, label, payload: p, origins }))));
  const expiresAt = draftExpiry();
  const row = await BackingDraft.findOne({ where: { UserId: userId } });
  if (row) await row.update({ payload, expiresAt }); else await BackingDraft.create({ UserId: userId, payload, expiresAt });
  return expiresAt;
}

async function loadDraft(userId) {
  const row = await BackingDraft.findOne({ where: { UserId: userId } });
  if (!row) return null;
  if (new Date(row.expiresAt).getTime() <= Date.now()) { await row.destroy(); return null; } // vencido: se borra al tocarlo
  return { row, proposals: JSON.parse(desencriptar(row.payload)) };
}

/** Lo que ve la pantalla del borrador. No llama a la IA ni gasta presupuesto. */
async function readDraft(userId) {
  const draft = await loadDraft(userId);
  if (!draft) return { proposals: [], expiresAt: null };
  return {
    proposals: draft.proposals.map((p) => ({
      skillKey: p.skillKey, label: p.label, sentence: sentenceOf(p.payload),
      quote: clip(((p.origins || []).find((o) => o && typeof o.quote === 'string') || {}).quote) || null,
    })),
    expiresAt: draft.row.expiresAt,
  };
}

async function deleteDraft(userId) {
  const row = await BackingDraft.findOne({ where: { UserId: userId } });
  if (row) await row.destroy();
  return { deleted: true };
}

/** Quita del borrador lo que ya se confirmó; si no queda nada, borra la fila. */
async function dropFromDraft(userId, skillKeys) {
  const draft = await loadDraft(userId);
  if (!draft) return;
  const rest = draft.proposals.filter((p) => !skillKeys.includes(p.skillKey));
  if (rest.length === 0) await draft.row.destroy();
  else await draft.row.update({ payload: encriptarV2(JSON.stringify(rest)) });
}

module.exports = {
  listBackings, recalculate, recalculateRoute, setLeadership, removeBacking, correctBacking, cleanSentence, applySentence, linkBacking, saveDraft, loadDraft, readDraft, deleteDraft, dropFromDraft, DRAFT_DAYS,
};
