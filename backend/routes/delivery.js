// backend/routes/delivery.js — ES-471 · «Entrega»: hoja de vida enriquecida (paso 4 del camino). Solo la persona dueña (rol user); verificarToken está montado en server.js.
//   GET  /api/user/delivery?lang=es|en   → { state: 'ready' | 'blocked', lang, document, counts } (vista previa; el contacto no va aquí)
//   POST /api/user/delivery/resume.pdf   { lang, contact?: { city, email, phone, link } } → application/pdf (POST para que el contacto no viaje en la URL)
//   POST /api/user/delivery/translation  { sourceLang, targetLang, approveAi: true, enriched? } → { sourceHash, items: [{ id, original, translation }] } (ES-490; nada se guarda)
//   GET/PUT /api/user/delivery/selection → ES-534: la selección de la hoja (qué queda fuera) se conserva; { saved, exclude, seen } / { exclude } → { saved, exclude }
// ES-489: `?enriched=1` (GET) y `enriched: true` (POST) suman logros confirmados y palabras clave con respaldo; sin ellos el contrato de ES-471 no cambia.
// El titular es siempre req.user.id (sin ids en la URL ni en el cuerpo). Nunca se guarda ni se registra el contacto ni el contenido.
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { DeliveryError, getDelivery, generateResume, proposeTranslation } = require('../utils/resumeDelivery');
const { respondError } = require('../utils/aiProposals');
const { getSelection, saveSelection } = require('../utils/deliverySelection');

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!Number.isSafeInteger(req.user.id) || req.user.id <= 0 || req.user.role !== 'user') return res.status(403).json({ code: 'delivery_forbidden', error: 'Acceso no permitido. / Access not allowed.' });
  next();
});
const fail = (res, error) => {
  if (error instanceof DeliveryError) return res.status(error.status).json({ code: error.code, error: error.message });
  const tag = ['render_timeout', 'too_many_pages'].includes(error && error.message) ? error.message : error && (error.code || error.name);
  console.error('Error en «Entrega»:', tag); // solo el tipo: nunca contenido
  return res.status(503).json({ code: 'delivery_unavailable', error: 'No pudimos preparar tu hoja. Tus datos siguen como estaban. / We could not prepare your résumé. Your data stays as it was.' });
};

// Tope por persona (propuesta sin base empírica: 10 por hora; se lee en cada petición para poder probarlo).
const pdfLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: () => Number(process.env.DELIVERY_PDF_RATE_MAX) || 10,
  keyGenerator: (req) => `delivery-${req.user.id}`,
  standardHeaders: true, legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  message: { code: 'rate_limited', error: 'Demasiadas descargas seguidas. Inténtalo más tarde. / Too many downloads in a row. Please try later.' },
});

router.get('/', async (req, res) => {
  try {
    const lang = typeof req.query.lang === 'string' ? req.query.lang : '';
    const enriched = req.query.enriched === '1';
    // ES-491: ?profile=0 y ?contributions=0 dejan fuera esos bloques opcionales (solo con enriched).
    const options = { profile: { include: req.query.profile !== '0' }, contributions: { include: req.query.contributions !== '0' } };
    // ES-494: ?exclude=f12,e5,kcomunicacion deja fuera esas líneas (claves por origen); solo con enriched.
    // Varios parámetros `exclude` se unen (conjunto); cualquier otra forma (objeto) llega como null y da 400.
    const q = req.query.exclude;
    const exclude = typeof q === 'string' ? q : q === undefined ? undefined : Array.isArray(q) && q.every((v) => typeof v === 'string') ? q.join(',') : null;
    res.json(await getDelivery(req.user.id, lang, { enriched, options, exclude })); // ES-489: sin enriched, el contrato de ES-471 no cambia
  } catch (error) { fail(res, error); }
});

// ES-534: la selección de la hoja (qué queda fuera) se conserva entre recargas y sesiones. Siempre de req.user.id; solo claves. PUT = reemplazo completo (idempotente).
const selectionLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: () => Number(process.env.DELIVERY_SELECTION_RATE_MAX) || 60, // propuesta sin base empírica
  keyGenerator: (req) => `delivery-selection-${req.user.id}`,
  standardHeaders: true, legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  message: { code: 'rate_limited', error: 'Demasiados cambios seguidos. Inténtalo en un momento. / Too many changes in a row. Please try again shortly.' },
});
router.get('/selection', async (req, res) => {
  try { res.json(await getSelection(req.user.id)); } catch (error) { fail(res, error); }
});
router.put('/selection', selectionLimiter, async (req, res) => {
  try { res.json(await saveSelection(req.user.id, req.body)); } catch (error) { fail(res, error); }
});

router.post('/resume.pdf', pdfLimiter, async (req, res) => {
  try {
    const { buffer, filename } = await generateResume(req.user.id, req.body);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"`, 'X-Content-Type-Options': 'nosniff', 'Content-Length': String(buffer.length) });
    res.end(buffer);
  } catch (error) { fail(res, error); }
});

// ES-490: propone la traducción con IA (la persona la revisa antes de descargar). Mismo tope de IA por persona que Hablar (callClaude); además, un tope de propuestas por hora.
const translationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: () => Number(process.env.DELIVERY_TRANSLATION_RATE_MAX) || 6, // propuesta sin base empírica
  keyGenerator: (req) => `delivery-translation-${req.user.id}`,
  standardHeaders: true, legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  // Solo cuentan las propuestas que llegan a la IA: lo que se rechaza antes (sin aprobar la IA 403, solicitud inválida 400, nada confirmado 409, demasiado largo 422, tope de IA 429) no gasta el cupo.
  skipFailedRequests: true,
  requestWasSuccessful: (req, res) => ![400, 403, 404, 409, 422, 429].includes(res.statusCode),
  message: { code: 'rate_limited', error: 'Demasiadas traducciones seguidas. Inténtalo más tarde. / Too many translations in a row. Please try later.' },
});
router.post('/translation', translationLimiter, async (req, res) => {
  try { res.json(await proposeTranslation(req.user.id, req.body)); } catch (error) { if (!respondError(res, error)) fail(res, error); }
});

router.use((req, res) => res.status(404).json({ code: 'not_found', error: 'No encontrado. / Not found.' }));
module.exports = router;
