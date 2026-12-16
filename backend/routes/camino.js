// backend/routes/camino.js — ES-467
// GET /api/user/camino — en qué paso va la propia persona. El titular es siempre req.user.id (sin parámetros ni cuerpo); solo lectura. verificarToken está montado en server.js.
const router = require('express').Router();
const { getCamino } = require('../utils/camino');

const fail = (res, status, code, es, en) => res.status(status).json({ error: `${es} / ${en}`, code });

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!Number.isSafeInteger(req.user.id) || req.user.id <= 0 || req.user.role !== 'user') return fail(res, 403, 'camino_forbidden', 'Acceso no permitido.', 'Access not allowed.');
  next();
});

router.get('/', async (req, res) => {
  try { res.json(await getCamino(req.user.id)); } catch (error) {
    console.error('Error leyendo el camino:', error && error.name);
    fail(res, 503, 'camino_unavailable', 'No pudimos ver en qué paso vas.', 'We could not see which step you are on.');
  }
});

module.exports = router;
