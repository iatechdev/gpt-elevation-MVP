// backend/routes/talk.js — ES-469
// GET /api/user/talk — lo que necesita la pantalla «Hablar». El titular es siempre req.user.id (sin parámetros ni cuerpo); solo lectura. verificarToken está montado en server.js.
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { readTalk } = require('../utils/guidedTalk');
const { savePlan, TalkPlanError } = require('../utils/talkPlan'); // ES-540
const { saveCorrection, TalkSummaryError } = require('../utils/talkSummary'); // ES-542

const fail = (res, status, code, es, en) => res.status(status).json({ error: `${es} / ${en}`, code });

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!Number.isSafeInteger(req.user.id) || req.user.id <= 0 || req.user.role !== 'user') return fail(res, 403, 'talk_forbidden', 'Acceso no permitido.', 'Access not allowed.');
  next();
});

router.get('/', async (req, res) => {
  try { res.json(await readTalk(req.user.id)); } catch (error) {
    console.error('Error leyendo la conversación guiada:', error && error.name);
    fail(res, 503, 'talk_unavailable', 'No pudimos cargar la conversación.', 'We could not load the conversation.');
  }
});

// ES-540: PUT /api/user/talk/plan — el objetivo y la experiencia desde la que empieza la persona. { goal?: { kind?, text? }, context?: { kind, factId? }, lang?, country? } → { saved, plan } | { saved: false, risk: true, reply }
const planLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: () => Number(process.env.TALK_PLAN_RATE_MAX) || 30, // propuesta sin base empírica: editar un objetivo no es una ráfaga
  keyGenerator: (req) => `talk-plan-${req.user.id}`,
  standardHeaders: true, legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  message: { code: 'rate_limited', error: 'Demasiados cambios seguidos. Inténtalo en un momento. / Too many changes in a row. Please try again shortly.' },
});
router.put('/plan', planLimiter, async (req, res) => {
  try { res.json(await savePlan(req.user.id, req.body)); } catch (error) {
    if (error instanceof TalkPlanError) return res.status(error.status).json({ code: error.code, error: error.message });
    console.error('Error guardando el objetivo de «Hablar»:', error && error.name);
    fail(res, 503, 'talk_unavailable', 'No pudimos guardar tu objetivo.', 'We could not save your goal.');
  }
});

// ES-542: PUT /api/user/talk/summary/:messageId — la persona confirma o corrige el resumen que hizo la IA en ese mensaje. { status: 'confirmed' } | { status: 'corrected', text, lang?, country? } → { saved, status, text } | { saved: false, risk: true, reply }.
const summaryLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: () => Number(process.env.TALK_SUMMARY_RATE_MAX) || 30, // propuesta sin base empírica: corregir un resumen no es una ráfaga
  keyGenerator: (req) => `talk-summary-${req.user.id}`,
  standardHeaders: true, legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  message: { code: 'rate_limited', error: 'Demasiados cambios seguidos. Inténtalo en un momento. / Too many changes in a row. Please try again shortly.' },
});
router.put('/summary/:messageId', summaryLimiter, async (req, res) => {
  try {
    const raw = req.params.messageId;
    res.json(await saveCorrection(req.user.id, /^[1-9][0-9]{0,9}$/.test(raw) ? Number(raw) : 0, req.body));
  } catch (error) {
    if (error instanceof TalkSummaryError) return res.status(error.status).json({ code: error.code, error: error.message });
    console.error('Error guardando la corrección del resumen:', error && error.name);
    fail(res, 503, 'talk_unavailable', 'No pudimos guardar tu respuesta.', 'We could not save your answer.');
  }
});

module.exports = router;
