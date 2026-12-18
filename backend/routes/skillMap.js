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

module.exports = router;
