// ES-467 · Estado de los 5 pasos del camino (Hoja de vida → Hablar → Mapa → Dirección → Entrega; el 4.º lo añadió ES-513). SOLO lectura y SIEMPRE de la persona dueña: cada señal recibe el id del titular
// (req.user.id) y lo lleva en la consulta. Ninguna señal lee el PDF ni el texto de una evaluación; la de la hoja pregunta a getConfirmedFacts (ES-468) y la de «Hablar», a talkProgress (ES-469), que relee los turnos propios para no contar los de crisis.
const ParticipantResume = require('../ParticipantResume');
const { talkProgress } = require('./guidedTalk');
const SkillAssessment = require('../SkillAssessment');
const ResumeDelivery = require('../ResumeDelivery');
const DirectionSuggestion = require('../DirectionSuggestion');
const { getConfirmedFacts, adoptSavedProfile } = require('./resumeFacts');
const { Op } = require('sequelize');

const exists = async (Model, where) => (await Model.findOne({ where, attributes: ['id'] })) !== null;

// Paso 1 · Hoja de vida. Devuelve 'none' | 'nothing_confirmed' | 'done'. ES-468: listo SOLO con al menos un dato confirmado o corregido (getConfirmedFacts, la única lectura
// hacia adelante; lo que la persona confirmó se conserva aunque borre la hoja); con hoja y nada confirmado → 'nothing_confirmed'; sin hoja ni datos → 'none'.
async function resumeStepSignal(userId) {
  if ((await getConfirmedFacts(userId)).length > 0) return 'done';
  if (await adoptSavedProfile(userId)) return 'done'; // ES-525
  return (await exists(ParticipantResume, { UserId: userId })) ? 'nothing_confirmed' : 'none';
}

// Paso 2 · Hablar. ES-469: listo con suficientes respuestas en la conversación guiada; un turno de crisis no cuenta y reinicia la cuenta. La respuesta no dice por qué.
async function talkStepSignal(userId) {
  return (await talkProgress(userId)).ready ? 'done' : 'none';
}

// Paso 3 · Mapa. ES-470: listo con al menos una capacidad CON NIVEL cuyos respaldos siguen vigentes (si borró o dejó «para revisión» el respaldo, el nivel ya no se muestra y el paso tampoco cuenta).
async function mapStepSignal(userId) {
  const rows = await SkillAssessment.findAll({ where: { UserId: userId, status: 'current', level: { [Op.ne]: null } }, attributes: ['evidenceRefs'] });
  if (rows.length === 0) return 'none';
  const { getConfirmedEvidence } = require('./evidence'); // aquí y no arriba: este módulo se importa en pruebas puras sin secretos
  const confirmed = new Map((await getConfirmedEvidence(userId, 'camino')).map((e) => [e.evidenceId, e.version]));
  return rows.some((row) => row.evidenceRefs.length > 0 && row.evidenceRefs.every((ref) => confirmed.get(ref.evidenceId) === ref.version)) ? 'done' : 'none';
}

// Paso 4 · Dirección (ES-513): listo cuando la persona DECIDIÓ: eligió una dirección o pulsó «Seguir sin dirección». Ver sugerencias no basta, y no exige IA ni permiso (siempre hay salida). Solo lee una marca de fecha.
// ES-552: con la dirección elegida «por revisar» (respuestas o mapa cambiaron desde que la eligió) el paso NO está hecho: 'for_review'. Quien no eligió o siguió sin dirección no pasa por aquí.
async function directionStepSignal(userId) {
  if (!(await exists(DirectionSuggestion, { UserId: userId, decidedAt: { [Op.ne]: null } }))) return 'none';
  const { directionReview } = require('./directions'); // aquí y no arriba: este módulo se importa en pruebas puras sin secretos
  return (await directionReview(userId)) ? 'for_review' : 'done';
}

// Paso 5 · Entrega (ES-471): listo con al menos un PDF generado sin error (ResumeDelivery, solo fecha y número de veces; no se sabe si la persona lo abrió).
async function deliveryStepSignal(userId) {
  return (await exists(ResumeDelivery, { UserId: userId })) ? 'done' : 'none';
}

const KEYS = ['resume', 'talk', 'map', 'direction', 'delivery'];

// Función pura. El paso actual («now») es el primero que no está listo; los posteriores quedan pendientes y dicen de qué paso dependen.
// Un paso listo se muestra listo aunque uno anterior no lo esté (cuentas de antes del camino). Si el paso actual se intentó y no dejó nada
// utilizable ('nothing_confirmed'), el siguiente está BLOQUEADO y el motivo lo dice.
function buildSteps(signals) {
  const current = KEYS.findIndex((key) => signals[key] !== 'done');
  const steps = KEYS.map((key, index) => {
    if (signals[key] === 'done') return { key, state: 'done', reason: null };
    if (signals[key] === 'for_review') return { key, state: 'review', reason: 'for_review' }; // ES-558: «Por revisar» es un estado propio (no es «ahora» ni «hecho»); cuenta como el paso actual si es el primero sin hacer
    if (index === current) return { key, state: 'now', reason: signals[key] === 'nothing_confirmed' ? signals[key] : null };
    if (index === current + 1 && signals[KEYS[current]] === 'nothing_confirmed') return { key, state: 'blocked', reason: 'nothing_confirmed' };
    return { key, state: 'pending', reason: `waits_for_${KEYS[index - 1]}` };
  });
  return { steps, next: current === -1 ? null : KEYS[current] };
}

// ES-527 · «Dirección» solo cuenta como hecha si Hoja de vida, Hablar y Mapa lo están. Elegir una dirección o «Seguir sin dirección» guarda la decisión (decidedAt) aunque falten esos pasos,
// y sin esta regla el paso 4 aparecía completado con los 1–3 por hacer. La decisión NO se borra: al completar los pasos anteriores el 4 vuelve a verse hecho. Entrega no depende de esto
// (su ruta no consulta el camino) y, si ya existe una entrega, sigue «hecha» como siempre.
function gateDirection(signals) {
  const before = signals.resume === 'done' && signals.talk === 'done' && signals.map === 'done';
  return signals.direction === 'done' && !before ? { ...signals, direction: 'none' } : signals;
}

// ES-558 · Una hoja ya generada («Entrega» hecha) no sigue «hecha» si la dirección con la que se armó quedó por revisar: su dependencia cambió. Vuelve a «hecha» al resolver la dirección.
function gateDelivery(signals) {
  return signals.delivery === 'done' && signals.direction === 'for_review' ? { ...signals, delivery: 'for_review' } : signals;
}

async function getCamino(userId) {
  const [resume, talk, map, direction, delivery] = await Promise.all([resumeStepSignal(userId), talkStepSignal(userId), mapStepSignal(userId), directionStepSignal(userId), deliveryStepSignal(userId)]);
  return buildSteps(gateDelivery(gateDirection({ resume, talk, map, direction, delivery })));
}

module.exports = { KEYS, buildSteps, gateDirection, gateDelivery, getCamino };
