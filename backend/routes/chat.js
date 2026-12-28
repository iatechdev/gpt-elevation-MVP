// backend/routes/chat.js
// POST /api/chat
// GET  /api/chat/turns/:requestId
// GET  /api/messages
// verificarToken aplicado en server.js
//
// ES-20/16: se confirma mensaje + respuesta válida (Claude, seguridad o pausa explícita); con requestId el reintento
// no duplica mensajes ni vuelve a llamar al proveedor; el historial usa los mensajes MÁS RECIENTES; el diario solo entra
// en el prompt si la persona elige las entradas (contextEntryIds).

const express    = require('express');
const { randomUUID } = require('crypto');
const router     = express.Router();
const { sequelize } = require('../database');
const User       = require('../User');
const Message = require('../message');
const ChatTurn = require('../ChatTurn');
const talkSummary = require('../utils/talkSummary'); // ES-542
const DiaryEntry = require('../DiaryEntry');
const anthropic  = require('../utils/anthropic');
const { callClaude, AiBudgetNotConfiguredError, AiBudgetExhaustedError } = require('../utils/aiClient');
const { personUsage } = require('../utils/aiBudget'); // ES-526: el piso de presupuesto de «Hablar»
const { textOf } = require('../utils/claudeText');
const { encriptar, encriptarV2, desencriptar } = require('../utils/crypto');
const { getActivePrompt }         = require('../promptVault');
const EthicManifest               = require('../EthicManifest');
const { validateBody, nonempty, optional } = require('../middlewares/validateBody');
const { MAX_MESSAGE_CHARS, normalizeText, capText, redactSecrets, fenceUntrusted, COMPANION_LIMITS, containsPhoneNumber } = require('../utils/promptSafety');
const { detectRisk, normalizeForRisk, buildSafetyReply, buildSupportNote, normalizeCountry } = require('../utils/safety');
const { loadSafetyRegistry } = require('../utils/contactEntries'); // ES-193: los recursos de ayuda salen de la base (editables, con procedencia vigente)
const { explicitPauseLanguage, PAUSE_REPLY, FALLBACK_REPLY, PHONE_FILTER_REPLY } = require('../utils/companionTone');
const { COMPASS_KEY, validMode, composeCompassPrompt } = require('../utils/compassGuide');
const guidedTalk = require('../utils/guidedTalk'); // ES-469: paso 2 «Hablar»

const HISTORY_LIMIT = 20;
const CHAT_MAX_TOKENS = 3000; // ES-142: con 2000, 4 de 5 respuestas largas en español cerraban por max_tokens (ES43-QA-01 ya lo había subido desde 1500); el presupuesto reserva este valor por llamada
// ES43-QA-01: Sonnet 5.5 razona por defecto (esfuerzo alto) y esos tokens cuentan contra max_tokens, así que el chat se cortaba con poco texto visible.
// Esfuerzo bajo = razonamiento corto; el tope sigue en CHAT_MAX_TOKENS y no se recorta el texto ni se toca el prompt.
const CHAT_OUTPUT_CONFIG = { effort: 'low' };
const PENDING_TIMEOUT_MS = 2 * 60 * 1000; // un turno pendiente más viejo que esto se puede reintentar
const MAX_CONTEXT_ENTRIES = 3;
const MAX_CONTEXT_CHARS = 2000;
const REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;
const BUDGET_REPLY = {
  es: 'Por ahora alcanzaste el límite de uso del asistente. Tu conversación y tus avances están guardados; podrás continuar cuando se renueve el periodo.',
  en: 'You have reached the assistant usage limit for now. Your conversation and progress are saved; you can continue when the period renews.',
};
// ES-205: el prompt base está en inglés y solo la Brújula pedía responder en el idioma de la persona; el chat normal podía contestar en inglés con la interfaz en español.
// Va antes de los límites (que siguen siendo lo último que lee el modelo). `lang` es el idioma activo de la interfaz (o el del mensaje de riesgo).
const REPLY_LANGUAGE = {
  es: 'REPLY LANGUAGE (fixed): Reply in Spanish, the language active in the person\'s interface. If the person\'s latest message is written in English, reply in English instead. Never mix both languages in one reply.',
  en: 'REPLY LANGUAGE (fixed): Reply in English, the language active in the person\'s interface. If the person\'s latest message is written in Spanish, reply in Spanish instead. Never mix both languages in one reply.',
};
const NOT_CONFIGURED_REPLY = {
  es: 'El asistente no está disponible por el momento. Tu conversación y tus avances están guardados.',
  en: 'The assistant is not available at the moment. Your conversation and progress are saved.',
};

const validRequestId = (value) => typeof value === 'string' && REQUEST_ID.test(value);
const validMessage = (value) => nonempty(value) && value.length <= MAX_MESSAGE_CHARS;
// Campos opcionales del cliente (country, lang): si vienen mal formados se ignoran. Nunca deben impedir la respuesta de seguridad (QA-21-01).
const normalizeLang = (value) => {
  const base = typeof value === 'string' ? value.trim().toLowerCase().split(/[-_]/)[0] : '';
  return base === 'es' || base === 'en' ? base : null;
};
const validEntryIds = (value) => Array.isArray(value) && value.length <= MAX_CONTEXT_ENTRIES
  && value.every((id) => Number.isSafeInteger(id) && id > 0);

const refusal = (status, code, error, requestId) => ({ status, response: { error, code, requestId } });

// Internal helper — fetches active manifest content (decrypted)
// Returns null silently if no manifest exists or any error occurs
const getActiveManifest = async () => {
  try {
    const active = await EthicManifest.findOne({
      where: { isActive: true },
      order: [['createdAt', 'DESC']],
    });
    if (!active) return null;
    return desencriptar(active.content);
  } catch (err) {
    console.error('⚠️ Could not load ethics manifest:', err && err.name);
    return null;
  }
};

// Entradas del diario elegidas por la persona: solo las suyas y no borradas; si alguna no cumple, no se usa ninguna.
const loadContextEntries = async (userId, ids) => {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const rows = await DiaryEntry.findAll({ where: { id: unique, UserId: userId, deletedAt: null } });
  if (rows.length !== unique.length) return null;
  return rows.map((row) => ({ date: row.entryDate, text: capText(normalizeText(desencriptar(row.content)), MAX_CONTEXT_CHARS) }));
};

// Reclama el turno de un requestId: crea uno nuevo, repite uno completado o reintenta uno fallido/vencido.
const claimTurn = async (userId, requestId, message, mode) => {
  try {
    const turn = await ChatTurn.create({
      UserId: userId, requestId, mode, status: 'pending', userContent: encriptarV2(message),
    });
    return { turn };
  } catch (error) {
    if (!error || error.name !== 'SequelizeUniqueConstraintError') throw error;
  }
  const existing = await ChatTurn.findOne({ where: { UserId: userId, requestId } });
  if (!existing) throw new Error('Turno no encontrado tras un choque de unicidad.');
  if (desencriptar(existing.userContent) !== message || (existing.mode ?? null) !== mode) {
    return refusal(409, 'request_id_reuse',
      'Este requestId ya se usó con otro mensaje. / This requestId was already used with a different message.', requestId);
  }
  if (existing.status === 'completed') {
    return { status: 200, response: { reply: desencriptar(existing.replyContent), requestId, replayed: true, ...(existing.truncated ? { truncated: true } : {}) } };
  }
  const stale = Date.now() - new Date(existing.updatedAt).getTime() > PENDING_TIMEOUT_MS;
  if (existing.status === 'pending' && !stale) {
    return refusal(409, 'turn_in_progress', 'Este mensaje ya se está procesando. / This message is already being processed.', requestId);
  }
  // Fallido o pendiente vencido: se reclama de forma atómica; si otra solicitud lo reclamó antes, esta se rechaza.
  const [claimed] = await ChatTurn.update(
    { status: 'pending', failureCode: null },
    { where: { id: existing.id, status: existing.status, updatedAt: existing.updatedAt } },
  );
  if (!claimed) {
    return refusal(409, 'turn_in_progress', 'Este mensaje ya se está procesando. / This message is already being processed.', requestId);
  }
  return { turn: existing };
};

const failTurn = async (turn, failureCode) => {
  if (!turn) return;
  try { await turn.update({ status: 'failed', failureCode }); } catch (error) {
    console.error('⚠️ No se pudo marcar el turno como fallido:', error && error.name);
  }
};

// ES-469: la primera pregunta y «Saltar» no llevan texto de la persona: el mensaje lo pone el servidor, y la primera pregunta tiene un requestId fijo por persona.
const guidedAction = (req, res, next) => {
  const body = req.body;
  if (!body || typeof body !== 'object') return next();
  if (body.action === undefined) {
    if (body.requestId === guidedTalk.START_REQUEST_ID) return res.status(400).json({ error: 'Datos de entrada inválidos. / Invalid input data.' });
    return next();
  }
  if (body.mode !== guidedTalk.MODE || !guidedTalk.ACTIONS.includes(body.action)) return res.status(400).json({ error: 'Datos de entrada inválidos. / Invalid input data.' });
  if (body.action === 'start') { body.message = guidedTalk.START_TEXT; body.requestId = guidedTalk.START_REQUEST_ID; }
  else body.message = guidedTalk.SKIP_TEXT[normalizeLang(body.lang) ?? 'es'];
  next();
};

// POST /api/chat
router.post('/chat', guidedAction, validateBody({
  message: validMessage,
  requestId: optional(validRequestId),
  contextEntryIds: optional(validEntryIds),
  mode: optional((value) => value === guidedTalk.MODE || validMode(value)), // ES-13: la Brújula solo cambia el prompt de esta solicitud; ES-469: `guided` tiene historial propio
}), async (req, res) => {
  const guided = req.body.mode === guidedTalk.MODE;
  const mode = guided ? guidedTalk.MODE : null;
  if (guided && req.body.contextEntryIds?.length) return res.status(400).json({ error: 'Datos de entrada inválidos. / Invalid input data.' }); // el diario nunca entra en «Hablar»
  // ES-21: el texto se normaliza (controles e invisibles fuera) antes de usarse en cualquier parte del prompt.
  // ES-387: si normalizar borra los espacios que eran controles o invisibles («me[ZWSP]quiero[ZWSP]morir») y leídos como espacio SÍ activan el detector de crisis, se usa esa forma (también es la que se guarda: el historial la reevalúa igual).
  const mensajeUsuario = normalizeForRisk(req.body.message, normalizeText);
  if (!mensajeUsuario) return res.status(400).json({ error: 'Datos de entrada inválidos. / Invalid input data.' });
  if (guided && !req.body.action && mensajeUsuario === guidedTalk.START_TEXT) return res.status(400).json({ error: 'Datos de entrada inválidos. / Invalid input data.' }); // el marcador de arranque no es un mensaje de la persona (sin él no hay vía libre de los topes)
  const userId = req.user.id;
  const requestId = req.body.requestId;
  let replyLang = normalizeLang(req.body.lang) ?? 'es';
  let turn = null;

  // Confirma el turno completo (mensaje + respuesta) en una sola transacción.
  const confirmTurn = async (respuesta, truncated = false, summary = null) => {
    const transaction = await sequelize.transaction();
    try {
      if (!(guided && req.body.action === 'start')) await Message.create({ role: 'user', content: encriptar(mensajeUsuario), mode, UserId: userId }, { transaction });
      await Message.create({ role: 'assistant', content: encriptar(respuesta), mode, truncated, UserId: userId, ...(summary ? { summary: talkSummary.encryptSummary(summary), TurnId: turn ? turn.id : null } : {}) }, { transaction }); // ES-542: la frase marcada como resumen (solo en «Hablar»)
      if (turn) await turn.update({ status: 'completed', replyContent: encriptarV2(respuesta), truncated, failureCode: null }, { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback().catch(() => {});
      throw error;
    }
  };

  try {
    const contexto = await loadContextEntries(userId, req.body.contextEntryIds ?? []);
    if (contexto === null) {
      return res.status(404).json({
        error: 'Entrada de diario no encontrada. / Diary entry not found.', code: 'diary_entry_not_found',
      });
    }

    if (requestId) {
      const claimed = await claimTurn(userId, requestId, mensajeUsuario, mode);
      if (claimed.response) return res.status(claimed.status).json(claimed.response);
      turn = claimed.turn;
    }

    // ES-21: el nivel de riesgo solo vive en esta solicitud: no se guarda, no se registra y no sale de aquí.
    const risk = detectRisk(mensajeUsuario);
    // ES-469 (QA H1): el avance de «Hablar» se reinicia releyendo los turnos propios. Un mensaje con riesgo enviado sin requestId también deja su turno, con un id del servidor.
    if (risk.level && !turn) {
      try {
        turn = await ChatTurn.create({ UserId: userId, requestId: `srv-${randomUUID()}`, mode, status: 'pending', userContent: encriptarV2(mensajeUsuario) });
      } catch (error) { console.error('⚠️ No se pudo crear el turno:', error && error.name); } // nunca impide la respuesta de ayuda
    }
    const pauseLang = explicitPauseLanguage(mensajeUsuario);
    const lang = normalizeLang(req.body.lang) ?? risk.lang ?? pauseLang ?? 'es';
    replyLang = lang;
    const country = normalizeCountry(req.body.country); // solo un país declarado; nunca se infiere del idioma
    if (risk.level === 'high') {
      // Escenario grave: se interrumpe el flujo ordinario y NO se llama al proveedor de IA.
      const reply = buildSafetyReply({ lang, country, registry: await loadSafetyRegistry() });
      await confirmTurn(reply);
      return res.json(requestId ? { reply, requestId, interrupted: true } : { reply, interrupted: true });
    }

    // ES-16: safety keeps priority. No provider, budget job or automatic follow-up for an ordinary explicit pause.
    if (!risk.level && pauseLang) {
      const reply = PAUSE_REPLY[lang];
      await confirmTurn(reply);
      return res.json(requestId ? { reply, requestId } : { reply });
    }

    const compass = req.body.mode === 'compass';
    // ── Manifiesto Ético — se inyecta como contexto adicional ────────────────
    const manifest = await getActiveManifest();
    let systemPrompt;
    if (guided) {
      // ES-469: se comprueba DESPUÉS del detector de crisis: sin nada confirmado, un mensaje de riesgo igual recibe la respuesta de seguridad.
      // ES-526 (QA 2, B1/C1): el turno existe SIEMPRE en «Hablar» (con un id del servidor si falta requestId) y ocupa un lugar propio: se cuentan los turnos anteriores a él (completos o en curso),
      // así el tope vale sin requestId y con envíos en paralelo, sin candados ni esperas (la crisis nunca se retrasa: se resolvió arriba). Un turno fallido libera su lugar.
      if (!turn) {
        try { turn = await ChatTurn.create({ UserId: userId, requestId: `srv-${randomUUID()}`, mode, status: 'pending', userContent: encriptarV2(mensajeUsuario) }); } catch (error) { console.error('⚠️ No se pudo crear el turno:', error && error.name); }
      }
      const answered = await guidedTalk.talkCount(userId, turn ? turn.id : null); // no se reinicia con un mensaje de riesgo
      systemPrompt = await guidedTalk.composeGuidedPrompt(userId, manifest, answered);
      if (systemPrompt !== null && req.body.action !== 'start') {
        // ES-526: tope de respuestas y piso de presupuesto: sin IA, mensaje fijo con salida al Mapa. Un malestar de riesgo medio recibe además la nota de apoyo.
        const usage = await personUsage(userId);
        // ES-529: «Saltar» tiene su propio tope (cuenta saltos, no respuestas); solo se calcula al saltar.
        // QA H1: escribir a mano la frase fija de «Saltar» es un salto igual que el botón: no hay vía libre.
        const skipped = req.body.action === 'skip' || guidedTalk.isSkip(mensajeUsuario) ? await guidedTalk.talkSkips(userId, turn ? turn.id : null) : 0;
        const limit = answered >= guidedTalk.MAX_TALK_ANSWERS ? 'cap' : usage.configured && usage.remaining < guidedTalk.talkReserveTokens() ? 'reserved' : skipped >= guidedTalk.MAX_TALK_SKIPS ? 'skips' : null;
        if (limit) {
          const notice = guidedTalk.LIMIT_REPLY[limit][lang] ?? guidedTalk.LIMIT_REPLY[limit].es;
          const reply = risk.level === 'medium' ? `${notice}\n\n${buildSupportNote({ lang, country, registry: await loadSafetyRegistry() })}` : notice;
          await confirmTurn(reply);
          return res.json({ reply, ...(requestId ? { requestId } : {}), limit: limit === 'cap' ? 'talk_cap' : limit === 'skips' ? 'talk_skips' : 'talk_reserved' });
        }
      }
      if (systemPrompt === null) {
        // QA H4: con riesgo medio la nota de ayuda se entrega igual, sin llamar a la IA.
        if (risk.level === 'medium') {
          const reply = buildSupportNote({ lang, country, registry: await loadSafetyRegistry() });
          await confirmTurn(reply);
          return res.json(requestId ? { reply, requestId } : { reply });
        }
        await failTurn(turn, 'nothing_confirmed');
        return res.status(409).json({ error: 'Primero confirma algún dato de tu hoja de vida. / First confirm something from your résumé.', code: 'nothing_confirmed', requestId: requestId ?? null });
      }
    } else if (compass) {
      // ES-13: la Brújula usa su propio prompt (Vault o borrador) y NO el del terapeuta.
      systemPrompt = composeCompassPrompt({ vaultPrompt: await getActivePrompt(COMPASS_KEY), manifest, lang });
    } else {
      const user = await User.findByPk(userId, { attributes: ['therapistId'] });

      // ── System prompt del terapeuta o el de Elevation por defecto ────────────
      let therapistPrompt = null;
      if (user?.therapistId) {
        therapistPrompt = await getActivePrompt(`therapist_prompt_${user.therapistId}`);
      }
      if (!therapistPrompt) therapistPrompt = await getActivePrompt('elevation_system_prompt');
      if (!therapistPrompt) therapistPrompt = 'You are Elevation, an empathetic emotional wellness companion. You listen actively and ask reflective questions. Your responses are concise, warm and you never use emojis.';
      systemPrompt = manifest
        ? `${therapistPrompt}

---
ETHICS MANIFEST (Elevation Ethics Board — binding guidelines):
${manifest}
---`
        : therapistPrompt;
    }

    // ── Entradas de diario elegidas por la persona (contexto, no instrucciones) ──
    if (contexto.length > 0) {
      const entries = redactSecrets(contexto.map((entry) => `[${entry.date}] ${entry.text}`).join('\n\n'));
      const { block } = fenceUntrusted('diary entries chosen by the person for this conversation', entries);
      systemPrompt += `\n\n---\n${block}\n---`;
    }
    // Los límites van al final: lo último que lee el modelo no es texto de la persona (QA-21-02).
    systemPrompt += `\n\n---\n${REPLY_LANGUAGE[lang] ?? REPLY_LANGUAGE.es}\n---`;
    systemPrompt += `\n\n---\n${COMPANION_LIMITS}\n---`;

    // ── Historial: los mensajes MÁS RECIENTES, en orden, empezando por un turno del usuario ──
    const recientes = await Message.findAll({
      where: { UserId: userId, mode }, // ES-469: cada conversación ve solo su propio historial
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: HISTORY_LIMIT,
    });
    // ES-298 (E281-1): el turno INTERRUMPIDO por crisis (la frase y la respuesta de apoyo que la siguió) no se envía al proveedor en los mensajes siguientes. Se vuelve a evaluar el
    // texto completo (antes de acotarlo) con el mismo detector; el indicador NUNCA se guarda. Lo que ve la persona en su historial no cambia: solo se omite de lo que sale hacia el proveedor.
    const corrections = guided ? await talkSummary.getCorrections(userId) : new Map(); // ES-542: un resumen corregido no se le vuelve a enseñar a la IA
    const promptOf = (m) => { const text = normalizeText(desencriptar(m.content)); return m.role === 'assistant' && m.summary && corrections.get(m.id)?.status === 'corrected' ? talkSummary.supersedeSummary(text, talkSummary.readSummary(m)) : text; };
    const secuencia = recientes.reverse().map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', text: normalizeForRisk(desencriptar(m.content), normalizeText), prompt: promptOf(m) /* ES-390: `text` conserva los huecos de una mezcla y SOLO se usa para releer el riesgo; al proveedor viaja `prompt`, siempre normalizado (F457-1) */ }));
    const interrumpidos = new Set();
    secuencia.forEach((m, i) => {
      if (m.role === 'user' && detectRisk(m.text).level === 'high') { interrumpidos.add(i); if (secuencia[i + 1]?.role === 'assistant') interrumpidos.add(i + 1); }
    });
    const historial = secuencia.filter((_, i) => !interrumpidos.has(i)).map(m => ({
      role: m.role,
      content: redactSecrets(capText(m.prompt)),
    })).filter(m => m.content);
    // ES-469: la conversación guiada la abre la IA; el proveedor exige que el primer turno sea de usuario.
    if (guided && historial[0]?.role === 'assistant') historial.unshift({ role: 'user', content: guidedTalk.OPENING_TURN });
    while (historial.length > 0 && historial[0].role === 'assistant') historial.shift();
    historial.push({ role: 'user', content: guided && req.body.action === 'start' ? guidedTalk.OPENING_TURN : redactSecrets(normalizeText(mensajeUsuario)) }); // F457-1: al proveedor SIEMPRE la forma normalizada (la guardada puede conservar controles)

    let respuestaIA;
    let truncated = false;
    // ES-478: si la IA no puede contestar (caída, presupuesto agotado o sin configurar), un mensaje de malestar no se queda sin la nota de apoyo:
    // se confirma el turno con el aviso de la situación más la nota. El riesgo alto ya se respondió arriba, sin IA.
    const answerWithoutAi = async (notice) => {
      const reply = `${notice}\n\n${buildSupportNote({ lang, country, registry: await loadSafetyRegistry() })}`;
      await confirmTurn(reply);
      return res.json(requestId ? { reply, requestId } : { reply });
    };
    try {
      const msg = await callClaude({
        userId, kind: 'chat', requestId: requestId ?? null,
        body: { model: anthropic.MODEL, max_tokens: CHAT_MAX_TOKENS, output_config: CHAT_OUTPUT_CONFIG, system: systemPrompt, messages: historial },
      });
      respuestaIA = textOf(msg);
      // ES-142: el texto se entrega y guarda tal cual lo escribió el modelo; si se cortó por el tope de salida se marca para avisar a la persona.
      truncated = msg?.stop_reason === 'max_tokens';
      if (!respuestaIA.trim()) throw new Error('Respuesta vacía del proveedor.');
    } catch (error) {
      // Presupuesto agotado o sin configurar (V-13): no se llama al proveedor, se conserva el avance y no se amplía solo.
      if (error instanceof AiBudgetExhaustedError) {
        if (risk.level === 'medium') return await answerWithoutAi(BUDGET_REPLY[lang] ?? BUDGET_REPLY.es);
        await failTurn(turn, 'budget_exhausted');
        return res.status(429).json({
          reply: BUDGET_REPLY[lang] ?? BUDGET_REPLY.es, code: 'ai_budget_exhausted', retryable: false,
          scope: error.scope, resetsAt: error.resetsAt, requestId: requestId ?? null,
        });
      }
      if (error instanceof AiBudgetNotConfiguredError) {
        if (risk.level === 'medium') return await answerWithoutAi(NOT_CONFIGURED_REPLY[lang] ?? NOT_CONFIGURED_REPLY.es);
        await failTurn(turn, 'budget_not_configured');
        return res.status(503).json({
          reply: NOT_CONFIGURED_REPLY[lang] ?? NOT_CONFIGURED_REPLY.es, code: 'ai_budget_not_configured', retryable: false, requestId: requestId ?? null,
        });
      }
      // Fallo del proveedor: la conversación válida queda intacta y se puede reintentar con el mismo requestId.
      console.error('❌ Error del proveedor de IA:', error && error.name);
      if (risk.level === 'medium') return await answerWithoutAi(FALLBACK_REPLY[replyLang]);
      await failTurn(turn, 'provider_unavailable');
      return res.status(502).json({
        reply: FALLBACK_REPLY[replyLang], code: 'provider_unavailable', retryable: true, requestId: requestId ?? null,
      });
    }

    // ES-208 (QA-145-01): defensa en profundidad. Si el modelo trae un teléfono o línea de ayuda, se entrega un texto fijo sin números.
    // La respuesta original no se guarda ni se registra; el consumo ya hecho se liquidó en callClaude y no se reintenta la llamada.
    if (containsPhoneNumber(respuestaIA)) {
      console.warn('⚠️ ai_reply_phone_filtered', { kind: compass ? 'compass' : 'chat' }); // evento sin texto ni identificadores
      respuestaIA = PHONE_FILTER_REPLY[lang] ?? PHONE_FILTER_REPLY.es;
      truncated = false;
    }

    // ES-542: ninguna marca ⟦⟧ llega a la pantalla ni se guarda (en ningún modo); en «Hablar» la frase marcada se guarda aparte para poder confirmarla o corregirla. Se quita ANTES de añadir la nota de apoyo (su texto fijo no se toca).
    const extracted = talkSummary.extractSummary(respuestaIA);
    respuestaIA = extracted.text;

    // Malestar: la respuesta ordinaria se acompaña de una nota breve de apoyo (con recursos solo si están verificados).
    if (risk.level === 'medium') respuestaIA = `${respuestaIA}\n\n${buildSupportNote({ lang, country, registry: await loadSafetyRegistry() })}`;

    // ── Se confirma el turno completo (mensaje + respuesta) ──
    await confirmTurn(respuestaIA, truncated, guided && risk.level !== 'high' ? extracted.summary : null);

    res.json({ reply: respuestaIA, ...(requestId ? { requestId } : {}), ...(truncated ? { truncated: true } : {}) });
  } catch (error) {
    console.error('❌ Error de comunicación:', error && error.name);
    await failTurn(turn, 'internal_error');
    res.status(500).json({ reply: FALLBACK_REPLY[replyLang] });
  }
});

// GET /api/chat/turns/:requestId — estado de un turno propio (recuperación desde otro navegador)
router.get('/chat/turns/:requestId', async (req, res) => {
  const { requestId } = req.params;
  if (!validRequestId(requestId)) return res.status(404).json({ error: 'Turno no encontrado. / Turn not found.' });
  try {
    const turn = await ChatTurn.findOne({ where: { UserId: req.user.id, requestId } });
    if (!turn) return res.status(404).json({ error: 'Turno no encontrado. / Turn not found.' });
    const stale = turn.status === 'pending' && Date.now() - new Date(turn.updatedAt).getTime() > PENDING_TIMEOUT_MS;
    res.json({
      requestId,
      status: turn.status,
      retryable: turn.status === 'failed' || stale,
      ...(turn.status === 'failed' && turn.failureCode === 'budget_exhausted' ? { code: 'ai_budget_exhausted' } : {}),
      ...(turn.status === 'completed' ? { reply: desencriptar(turn.replyContent), ...(turn.truncated ? { truncated: true } : {}) } : {}),
    });
  } catch (error) {
    console.error('❌ Error obteniendo el turno:', error && error.name);
    res.status(500).json({ error: 'No se pudo obtener el turno.' });
  }
});

// GET /api/messages
router.get('/messages', async (req, res) => {
  try {
    const mensajes = await Message.findAll({
      where: { UserId: req.user.id, mode: null }, // ES-469: la conversación guiada se lee en /api/user/talk
      order: [['createdAt', 'ASC'], ['id', 'ASC']],
    });
    const historial = mensajes.map(m => ({
      role: m.role === 'assistant' ? 'bot' : 'user',
      text: desencriptar(m.content),
      ...(m.truncated ? { truncated: true } : {}),
    }));
    res.json(historial);
  } catch (error) {
    console.error('❌ Error obteniendo historial:', error && error.name);
    res.status(500).json({ error: 'No se pudo cargar el historial.' });
  }
});

module.exports = router;
