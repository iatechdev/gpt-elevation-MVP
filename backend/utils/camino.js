// ES-467 · Estado de los 4 pasos del camino (Hoja de vida → Hablar → Mapa → Entrega). SOLO lectura y SIEMPRE de la persona dueña: cada señal recibe el id del titular
// (req.user.id) y lo lleva en la consulta. Ninguna señal lee el PDF ni el texto de una evaluación; la de la hoja pregunta a getConfirmedFacts (ES-468) y la de «Hablar», a talkProgress (ES-469), que relee los turnos propios para no contar los de crisis.
const ParticipantResume = require('../ParticipantResume');
const { talkProgress } = require('./guidedTalk');
const SkillAssessment = require('../SkillAssessment');
const ResumeDelivery = require('../ResumeDelivery');
const { getConfirmedFacts } = require('./resumeFacts');

const exists = async (Model, where) => (await Model.findOne({ where, attributes: ['id'] })) !== null;

// Paso 1 · Hoja de vida. Devuelve 'none' | 'nothing_confirmed' | 'done'. ES-468: listo SOLO con al menos un dato confirmado o corregido (getConfirmedFacts, la única lectura
// hacia adelante; lo que la persona confirmó se conserva aunque borre la hoja); con hoja y nada confirmado → 'nothing_confirmed'; sin hoja ni datos → 'none'.
async function resumeStepSignal(userId) {
  if ((await getConfirmedFacts(userId)).length > 0) return 'done';
  return (await exists(ParticipantResume, { UserId: userId })) ? 'nothing_confirmed' : 'none';
}

// Paso 2 · Hablar. ES-469: listo con suficientes respuestas en la conversación guiada; un turno de crisis no cuenta y reinicia la cuenta. La respuesta no dice por qué.
async function talkStepSignal(userId) {
  return (await talkProgress(userId)).ready ? 'done' : 'none';
}

// Paso 3 · Mapa: hay al menos una capacidad vigente en el mapa de la persona.
async function mapStepSignal(userId) {
  return (await exists(SkillAssessment, { UserId: userId, status: 'current' })) ? 'done' : 'none';
}

// Paso 4 · Entrega (ES-471): listo con al menos un PDF generado sin error (ResumeDelivery, solo fecha y número de veces; no se sabe si la persona lo abrió).
async function deliveryStepSignal(userId) {
  return (await exists(ResumeDelivery, { UserId: userId })) ? 'done' : 'none';
}

const KEYS = ['resume', 'talk', 'map', 'delivery'];

// Función pura. El paso actual («now») es el primero que no está listo; los posteriores quedan pendientes y dicen de qué paso dependen.
// Un paso listo se muestra listo aunque uno anterior no lo esté (cuentas de antes del camino). Si el paso actual se intentó y no dejó nada
// utilizable ('nothing_confirmed'), el siguiente está BLOQUEADO y el motivo lo dice.
function buildSteps(signals) {
  const current = KEYS.findIndex((key) => signals[key] !== 'done');
  const steps = KEYS.map((key, index) => {
    if (signals[key] === 'done') return { key, state: 'done', reason: null };
    if (index === current) return { key, state: 'now', reason: signals[key] === 'nothing_confirmed' ? 'nothing_confirmed' : null };
    if (index === current + 1 && signals[KEYS[current]] === 'nothing_confirmed') return { key, state: 'blocked', reason: 'nothing_confirmed' };
    return { key, state: 'pending', reason: `waits_for_${KEYS[index - 1]}` };
  });
  return { steps, next: current === -1 ? null : KEYS[current] };
}

async function getCamino(userId) {
  const [resume, talk, map, delivery] = await Promise.all([resumeStepSignal(userId), talkStepSignal(userId), mapStepSignal(userId), deliveryStepSignal(userId)]);
  return buildSteps({ resume, talk, map, delivery });
}

module.exports = { KEYS, buildSteps, getCamino };
