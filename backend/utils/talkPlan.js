// ES-540 · «Hablar»: objetivo de la persona y desde qué experiencia confirmada empieza. Solo su dueña o dueño (siempre req.user.id).
//  - `goal`: una opción fija (`kind`) y/o su texto en sus palabras (≤300). El texto es DATO, nunca instrucción: normalizado, sin secretos y cifrado v2 al guardar; pasa por el detector de riesgo
//    ANTES de guardarse. Con riesgo no se guarda nada (ni el contexto de la misma solicitud) y se devuelve la misma ayuda que daría el chat, sin IA y sin guardar ninguna marca de crisis.
//  - `context`: `suggested` | `other` (con `factId` de una EXPERIENCIA confirmada y vigente de esa persona) | `none` (sin historial; sin factId).
//  - Esquema cerrado, al menos `goal` o `context`. Sin fila = conversación anterior a ES-540 (sigue como estaba).
const TalkPlan = require('../TalkPlan');
const { encriptarV2, desencriptar } = require('./crypto');
const { normalizeText, redactSecrets } = require('./promptSafety');
const { detectRisk, buildSafetyReply, buildSupportNote, normalizeCountry } = require('./safety');
const { loadSafetyRegistry } = require('./contactEntries');
const { getConfirmedFacts } = require('./resumeFacts');

const GOAL_KINDS = ['strengths', 'job_search', 'one_experience', 'continue'];
const CONTEXT_KINDS = ['suggested', 'other', 'none'];
const MAX_GOAL_CHARS = 300;
// Etiquetas FIJAS en inglés para el prompt: el tipo nunca lleva texto de la persona.
const GOAL_LABELS = { strengths: 'discover their strengths', job_search: 'prepare their job search', one_experience: 'tell one specific experience', continue: 'continue an earlier conversation' };

class TalkPlanError extends Error { constructor(status, code, es, en) { super(`${es} / ${en}`); this.status = status; this.code = code; } }
const invalid = (code = 'invalid_input') => new TalkPlanError(400, code, 'Datos de entrada inválidos.', 'Invalid input data.');
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const onlyKeys = (v, keys) => Object.keys(v).every((k) => keys.includes(k));

/** Experiencia SUGERIDA: la más reciente. Primero la actual (isCurrent), luego por año de fin; sin fechas, el orden estable por id. null si no hay experiencias. */
function suggestedExperience(facts) {
  const jobs = facts.filter((f) => f.kind === 'experience').sort((a, b) => a.id - b.id);
  if (!jobs.length) return null;
  const rank = (f) => (f.value.isCurrent ? 2 : Number.isInteger(f.value.endYear) ? 1 : 0);
  const year = (f) => (Number.isInteger(f.value.endYear) ? f.value.endYear : -1);
  return [...jobs].sort((a, b) => rank(b) - rank(a) || year(b) - year(a) || a.id - b.id)[0];
}

const usableExperiences = async (userId) => (await getConfirmedFacts(userId)).filter((f) => !f.needsReview && f.kind === 'experience');

/** El plan guardado, listo para la pantalla y el prompt; null si la persona nunca lo fijó. `goalText` ya descifrado. */
async function getPlan(userId) {
  const row = await TalkPlan.findOne({ where: { UserId: userId }, attributes: ['goalKind', 'goalText', 'contextKind', 'contextFactId'] });
  if (!row) return null;
  let goalText = null;
  if (row.goalText) { try { goalText = desencriptar(row.goalText); } catch { goalText = null; } } // un texto ilegible no tumba la pantalla
  return { goalKind: row.goalKind || null, goalText, contextKind: row.contextKind || null, contextFactId: row.contextFactId ?? null };
}

function parseBody(body) {
  if (!isPlain(body) || !onlyKeys(body, ['goal', 'context', 'lang', 'country'])) throw invalid();
  if (body.goal === undefined && body.context === undefined) throw invalid();
  const out = { lang: body.lang === 'en' ? 'en' : 'es', country: normalizeCountry(body.country) };
  if (body.lang !== undefined && body.lang !== 'es' && body.lang !== 'en') throw invalid();
  if (body.country !== undefined && typeof body.country !== 'string') throw invalid();
  if (body.goal !== undefined) {
    const g = body.goal;
    if (!isPlain(g) || !onlyKeys(g, ['kind', 'text'])) throw invalid();
    if (g.kind !== undefined && g.kind !== null && !GOAL_KINDS.includes(g.kind)) throw invalid();
    if (g.text !== undefined && g.text !== null && typeof g.text !== 'string') throw invalid();
    if (typeof g.text === 'string' && g.text.length > MAX_GOAL_CHARS * 2) throw invalid('goal_text_too_long'); // tope bruto: lo que cuenta es el texto ya normalizado
    if ((g.kind === undefined || g.kind === null) && (typeof g.text !== 'string' || !g.text.trim())) throw invalid(); // QA2-540-I1: un objetivo vacío no crea un plan
    out.goal = { kind: g.kind ?? null, text: typeof g.text === 'string' ? g.text : null, setKind: g.kind !== undefined, setText: g.text !== undefined };
  }
  if (body.context !== undefined) {
    const c = body.context;
    if (!isPlain(c) || !onlyKeys(c, ['kind', 'factId']) || !CONTEXT_KINDS.includes(c.kind)) throw invalid();
    if (c.kind === 'none' ? c.factId !== undefined : !(Number.isSafeInteger(c.factId) && c.factId > 0)) throw invalid();
    out.context = { kind: c.kind, factId: c.kind === 'none' ? null : c.factId };
  }
  return out;
}

/** -> { saved: true, plan } | { saved: false, risk: true, reply } (con riesgo no se guarda nada). */
async function savePlan(userId, body) {
  const input = parseBody(body);
  let text = null;
  if (input.goal && input.goal.setText && input.goal.text !== null) {
    text = redactSecrets(normalizeText(input.goal.text)).trim();
    if (text.length > MAX_GOAL_CHARS) throw invalid('goal_text_too_long');
    const risk = detectRisk(text);
    if (risk.level) {
      const registry = await loadSafetyRegistry(); const lang = input.lang; const country = input.country;
      const reply = risk.level === 'high' ? buildSafetyReply({ lang, country, registry }) : buildSupportNote({ lang, country, registry });
      return { saved: false, risk: true, reply };
    }
  }
  if (input.context && input.context.kind !== 'none') {
    const jobs = await usableExperiences(userId); // el dato debe ser una experiencia confirmada y vigente de ESTA persona
    if (!jobs.some((f) => f.id === input.context.factId)) throw new TalkPlanError(409, 'context_not_available', 'Esa experiencia ya no está disponible.', 'That experience is no longer available.');
  }
  const changes = {};
  if (input.goal) {
    if (input.goal.setKind) changes.goalKind = input.goal.kind;
    if (input.goal.setText) changes.goalText = text ? encriptarV2(text) : null;
  }
  if (input.context) { changes.contextKind = input.context.kind; changes.contextFactId = input.context.factId; }
  const [row] = await TalkPlan.findOrCreate({ where: { UserId: userId }, defaults: { UserId: userId } });
  await row.update(changes);
  return { saved: true, plan: await getPlan(userId) };
}

module.exports = { GOAL_KINDS, CONTEXT_KINDS, GOAL_LABELS, MAX_GOAL_CHARS, TalkPlanError, suggestedExperience, getPlan, savePlan };
