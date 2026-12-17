// ES-469 · Paso 2 «Hablar»: conversación guiada sobre el trabajo, a partir de lo que la persona confirmó en «Lo que entendimos».
//  - Al modelo solo llega lo de getConfirmedFacts (releído en cada turno), acotado y dentro de fenceUntrusted.
//  - El avance y lo que pasa adelante se calculan releyendo los turnos con detectRisk: NO se guarda ninguna marca de crisis (mismo criterio que evidencias e insights).
const ChatTurn = require('../ChatTurn');
const Message = require('../message');
const { desencriptar } = require('./crypto');
const { getConfirmedFacts } = require('./resumeFacts');
const { normalizeText, capText, redactSecrets, fenceUntrusted } = require('./promptSafety');
const { detectRisk, normalizeForRisk } = require('./safety');
const { explicitPauseLanguage } = require('./companionTone');

const MODE = 'guided';
const ACTIONS = ['start', 'skip'];
const START_REQUEST_ID = 'guided-start'; // una sola primera pregunta por persona: la unicidad (UserId, requestId) da la idempotencia, también entre pestañas
const START_TEXT = '[guided:start]';
const SKIP_TEXT = { es: 'Prefiero saltar esta pregunta.', en: 'I would rather skip this question.' };
const OPENING_TURN = '(The person opened the conversation. Ask your first question.)';
// Cuántas respuestas de la persona hacen falta para decir «ya tenemos suficiente para armar tu mapa». Punto de partida, sin base empírica (ES-469, comentario 13232, punto B).
const READY_ANSWERS = 3;
const SCAN_LIMIT = 200;
const MAX_FACTS_CHARS = 12000;

// BORRADOR: pendiente de revisión de tono con la guía Brújula.
const GUIDED_PROMPT = [
  'You are the assistant in the "Talk" step of Elevation, a non-clinical career self-knowledge tool. You are an AI and never pretend otherwise.',
  'Your only job is to help the person describe real situations from their work, so they can later see evidence of what they know how to do.',
  'Ask ONE short, concrete question per reply, starting from something they confirmed. Look for: what the situation was, what they personally did, and what changed afterwards. When an example is complete, move to another item.',
  'Use plain words and at most three short sentences. No lists, no headings, no emojis.',
  'Use only the confirmed items and what the person says. Never invent jobs, employers, dates, figures, results or skills, and never assume they did something they did not say.',
  'Do not rate or score the person, do not flatter them, do not promise employment or results, and do not give medical, psychological or legal advice.',
  'If the person wants to skip a question, accept it without asking why and ask about something else. Do not ask for contact details, ID numbers or other personal identifiers.',
].join('\n');

// Lo que puede ir al modelo: confirmado o corregido y sin pendiente de revisión. Un dato cuya hoja se borró o cuyo permiso de lectura se retiró espera a que la persona lo revise (QA H5).
const usableFacts = async (userId) => (await getConfirmedFacts(userId)).filter((fact) => !fact.needsReview);

const describeFacts = (facts) => capText(facts.map(({ kind, value }) => JSON.stringify({ kind, ...value })).join('\n'), MAX_FACTS_CHARS);

/** Prompt de sistema sin los límites finales (chat.js añade idioma y COMPANION_LIMITS al final). null = no hay nada confirmado: no se llama al proveedor. */
async function composeGuidedPrompt(userId, manifest) {
  const facts = await usableFacts(userId);
  if (facts.length === 0) return null;
  const { block } = fenceUntrusted('work history items the person confirmed', redactSecrets(normalizeText(describeFacts(facts))));
  const ethics = manifest ? `\n\n---\nETHICS MANIFEST (Elevation Ethics Board — binding guidelines):\n${manifest}\n---` : '';
  return `${GUIDED_PROMPT}${ethics}\n\n---\n${block}\n---`;
}

const readText = (turn) => normalizeForRisk(desencriptar(turn.userContent), normalizeText);
const isFixed = (text) => text === START_TEXT || text === SKIP_TEXT.es || text === SKIP_TEXT.en;

/**
 * Respuestas de la persona que cuentan como avance, de la más reciente hacia atrás y SOLO hasta el último mensaje con riesgo (medio o alto):
 * un turno de crisis reinicia la cuenta. El riesgo se busca en todos sus turnos, también en los del chat de siempre y en los que fallaron.
 */
async function talkProgress(userId) {
  const turns = await ChatTurn.findAll({
    where: { UserId: userId }, attributes: ['id', 'mode', 'status', 'userContent'],
    order: [['createdAt', 'DESC'], ['id', 'DESC']], limit: SCAN_LIMIT, // por cuándo LLEGÓ el mensaje: reintentarlo o contestarlo tarde no lo pasa a después de una crisis (QA H2, H3)
  });
  const ids = [];
  for (const turn of turns) {
    const text = readText(turn);
    if (detectRisk(text).level) break;
    if (turn.mode !== MODE || turn.status !== 'completed' || isFixed(text) || explicitPauseLanguage(text)) continue;
    ids.push(turn.id);
  }
  return { answers: ids.length, ready: ids.length >= READY_ANSWERS };
}

/**
 * Lo que la persona contó en «Hablar» y puede pasar adelante (ES-470: proponer respaldos). Es la única lectura hacia el motor profesional:
 * solo turnos guiados respondidos, sin saltos ni pausas, y sin ningún mensaje en el que el detector vea riesgo.
 */
async function getTalkAnswers(userId) {
  const turns = await ChatTurn.findAll({
    where: { UserId: userId, mode: MODE, status: 'completed' }, attributes: ['id', 'userContent'], order: [['id', 'ASC']],
  });
  return turns.map((turn) => ({ id: turn.id, text: readText(turn) }))
    .filter(({ text }) => text && !detectRisk(text).level && !isFixed(text) && !explicitPauseLanguage(text))
    .map(({ id, text }) => ({ id, text: redactSecrets(normalizeText(text)) }));
}

/** Lo que necesita la pantalla: lo confirmado, la conversación guiada propia y si ya se puede ofrecer el mapa. */
async function readTalk(userId) {
  const [facts, rows, progress] = await Promise.all([
    usableFacts(userId),
    Message.findAll({ where: { UserId: userId, mode: MODE }, order: [['createdAt', 'ASC'], ['id', 'ASC']] }),
    talkProgress(userId),
  ]);
  return {
    facts: facts.map(({ id, kind, value }) => ({ id, kind, value })),
    messages: rows.map((m) => ({ role: m.role === 'assistant' ? 'bot' : 'user', text: desencriptar(m.content), ...(m.truncated ? { truncated: true } : {}) })),
    ready: facts.length > 0 && progress.ready,
  };
}

module.exports = { usableFacts, describeFacts, MODE, ACTIONS, START_REQUEST_ID, START_TEXT, SKIP_TEXT, OPENING_TURN, READY_ANSWERS, composeGuidedPrompt, talkProgress, getTalkAnswers, readTalk };
