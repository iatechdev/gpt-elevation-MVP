// backend/routes/skillMap.js
// GET  /api/skill-map       — el mapa de la propia persona: una entrada por habilidad del catálogo vigente (nivel null sin evidencia)
// POST /api/skill-map/self  — { skillKey, level, evidenceRefs, rationale?, requestId } autoevaluación; level null la retira
// El titular siempre es req.user.id. No hay ruta de lectura para administradores, terapeutas ni facilitadores (la revisión humana
// llegará con la consola de facilitación, ES-35). verificarToken aplicado en server.js.

const express = require('express');
const router = express.Router();
const skillMap = require('../utils/skillMap');
const aiProposals = require('../utils/aiProposals');
const { proposeAssessments, confirmProposals } = require('../utils/skillProposal');
const backing = require('../utils/backing');
const skillBackings = require('../utils/skillBackings');
const { EvidenceError } = require('../utils/evidence');
const rateLimit = require('express-rate-limit');
const directions = require('../utils/directions');

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (aiProposals.respondError(res, error)) return;
    if (error instanceof EvidenceError) { // al confirmar un respaldo se guarda una evidencia: sus errores (permiso, cita, versión) llegan tal cual
      const body = { code: error.code, error: error.message };
      if (error.missing) body.missing = error.missing;
      return res.status(error.status).json(body);
    }
    if (error instanceof skillMap.SkillMapError) {
      const body = { code: error.code, error: error.message };
      if (error.index !== undefined) body.index = error.index;
      if (error.ceiling !== undefined) body.ceiling = error.ceiling;
      return res.status(error.status).json(body);
    }
    console.error('Error en el Skill Map:', error && error.name);
    res.status(500).json({ code: 'skill_map_failed', error: 'No se pudo completar la operación. / The operation could not be completed.' });
  }
};

router.get('/', handle(async (req, res) => { res.json(await skillMap.getMap(req.user.id)); }));

router.post('/self', handle(async (req, res) => {
  const result = await skillMap.selfAssess(req.user.id, req.body);
  if (result.cleared !== undefined) return res.json(result);
  res.status(result.created ? 201 : 200).json(result);
}));

// ES-28: la IA propone evaluaciones desde las evidencias confirmadas; nada se guarda hasta confirmar (y al confirmar solo se puede bajar el nivel).
router.post('/proposals', handle(async (req, res) => { res.json(await proposeAssessments(req.user.id, req.body)); }));
router.post('/proposals/confirm', handle(async (req, res) => {
  const result = await confirmProposals(req.user.id, req.body);
  res.status(result.created ? 201 : 200).json(result);
}));

// ES-470 · Paso 3: respaldos que la persona confirma (nada se guarda hasta confirmar) y el mapa armado con ellos.
router.post('/backing/proposals', handle(async (req, res) => { res.json(await backing.proposeBacking(req.user.id, req.body)); }));
router.post('/backing/confirm', handle(async (req, res) => {
  const result = await backing.confirmBacking(req.user.id, req.body);
  res.status(result.created ? 201 : 200).json(result);
}));
// ES-470 · Pantalla «Mapa»: respaldos de una habilidad, declaración de liderazgo, recálculo y borrador de respaldos por confirmar. Nada de esto llama a la IA.
router.get('/skills/:skillKey/backings', handle(async (req, res) => { res.json(await skillBackings.listBackings(req.user.id, req.params.skillKey)); }));
router.patch('/skills/:skillKey/backings/:evidenceId', handle(async (req, res) => { res.json(await skillBackings.correctBacking(req.user.id, req.params.skillKey, req.params.evidenceId, req.body)); })); // ES-470: «Corregir»
router.delete('/skills/:skillKey/backings/:evidenceId', handle(async (req, res) => { res.json(await skillBackings.removeBacking(req.user.id, req.params.skillKey, req.params.evidenceId)); }));
router.post('/skills/:skillKey/leadership', handle(async (req, res) => { res.json(await skillBackings.setLeadership(req.user.id, req.params.skillKey, req.body)); }));
router.post('/skills/:skillKey/recalculate', handle(async (req, res) => { res.json(await skillBackings.recalculateRoute(req.user.id, req.params.skillKey, req.body)); }));
router.get('/backing/draft', handle(async (req, res) => { res.json(await skillBackings.readDraft(req.user.id)); }));
router.delete('/backing/draft', handle(async (req, res) => { res.json(await skillBackings.deleteDraft(req.user.id)); }));
router.post('/build', handle(async (req, res) => {
  const result = await backing.buildMap(req.user.id, req.body);
  res.status(result.created ? 201 : 200).json(result);
}));

// ES-513 · «¿Hacia dónde apuntar tu hoja de vida?». Solo la persona (rol user). GET nunca llama a la IA; POST sí, y solo cuando ella lo pide.
//   GET    /api/skill-map/directions         → estado + sugerencias guardadas
//   POST   /api/skill-map/directions         { requestId, locale?, force? } → pide sugerencias (sin force y con resultado guardado: no llama a la IA)
//   PUT    /api/skill-map/directions/choice  { directionId: string|null } → elige la dirección que usará «Entrega» (elegir = decidir; null quita la elección)
//   PUT    /api/skill-map/directions/discard { directionId, discarded: boolean } → ES-559: «No me representa» guardado (409 si es la elegida)
//   POST   /api/skill-map/directions/skip    {} → «Seguir sin dirección» (decide sin IA ni permiso)
//   DELETE /api/skill-map/directions         → borra lo guardado
const personOnly = (req, res, next) => (Number.isSafeInteger(req.user.id) && req.user.id > 0 && req.user.role === 'user' ? next() : res.status(403).json({ code: 'directions_forbidden', error: 'Acceso no permitido. / Access not allowed.' }));
// Topes por persona (propuesta sin base empírica, configurables): solo cuentan las peticiones que llegaron a la IA (res.locals.countedAi); lo que se responde sin IA, o se rechaza antes, no gasta cupo.
const aiLimiter = (name, windowMs, envVar, fallback) => rateLimit({
  windowMs, limit: () => Number(process.env[envVar]) || fallback, keyGenerator: (req) => `directions-${name}-${req.user.id}`,
  standardHeaders: true, legacyHeaders: false, validate: { keyGeneratorIpFallback: false },
  skipFailedRequests: true, requestWasSuccessful: (req, res) => res.locals.countedAi === true,
  message: { code: 'rate_limited', error: 'Demasiadas búsquedas de sugerencias. Inténtalo más tarde. / Too many suggestion searches. Please try later.' },
});
const hourLimiter = aiLimiter('hour', 60 * 60 * 1000, 'DIRECTIONS_RATE_HOUR', 3);
const dayLimiter = aiLimiter('day', 24 * 60 * 60 * 1000, 'DIRECTIONS_RATE_DAY', 5);
router.get('/directions', personOnly, handle(async (req, res) => { res.json(await directions.readDirections(req.user.id)); }));
router.post('/directions', personOnly, hourLimiter, dayLimiter, handle(async (req, res) => {
  const meta = {};
  try { res.json(await directions.generateDirections(req.user.id, req.body, meta)); } finally { res.locals.countedAi = meta.aiCalled === true; }
}));
router.put('/directions/choice', personOnly, handle(async (req, res) => { res.json(await directions.chooseDirection(req.user.id, req.body)); }));
router.put('/directions/discard', personOnly, handle(async (req, res) => { res.json(await directions.discardDirection(req.user.id, req.body)); })); // ES-559
router.post('/directions/skip', personOnly, handle(async (req, res) => { res.json(await directions.skipDirections(req.user.id, req.body)); }));
router.delete('/directions', personOnly, handle(async (req, res) => { res.json(await directions.deleteDirections(req.user.id)); }));

module.exports = router;
