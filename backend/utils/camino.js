// ES-467 · Estado de los 4 pasos del camino (Hoja de vida → Hablar → Mapa → Entrega). SOLO lectura y SIEMPRE de la persona dueña: cada señal recibe el id del titular
// (req.user.id) y lo lleva en la consulta. Las señales solo preguntan si EXISTE algo: nunca leen ni descifran el PDF, los mensajes, ni el texto de una evaluación.
const ParticipantResume = require('../ParticipantResume');
const ChatTurn = require('../ChatTurn');
const SkillAssessment = require('../SkillAssessment');

const exists = async (Model, where) => (await Model.findOne({ where, attributes: ['id'] })) !== null;

// Paso 1 · Hoja de vida. Devuelve 'none' | 'nothing_confirmed' | 'done'.
// POR CONECTAR con ES-468 (PR 517): hoy «listo» = la persona tiene una hoja guardada. Cuando exista `getConfirmedFacts`, ESTA es la única función que cambia:
// sin hoja → 'none'; con hoja y ningún dato confirmado o corregido → 'nothing_confirmed'; con al menos uno → 'done'.
async function resumeStepSignal(userId) {
  return (await exists(ParticipantResume, { UserId: userId })) ? 'done' : 'none';
}

// Paso 2 · Hablar. Provisional hasta que ES-469 defina cuándo la conversación está «lista para seguir»: hoy basta un turno respondido.
async function talkStepSignal(userId) {
  return (await exists(ChatTurn, { UserId: userId, status: 'completed' })) ? 'done' : 'none';
}

// Paso 3 · Mapa: hay al menos una capacidad vigente en el mapa de la persona.
async function mapStepSignal(userId) {
  return (await exists(SkillAssessment, { UserId: userId, status: 'current' })) ? 'done' : 'none';
}

// Paso 4 · Entrega: la hoja enriquecida llega con ES-471; hasta entonces nunca está lista.
async function deliveryStepSignal() {
  return 'none';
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
