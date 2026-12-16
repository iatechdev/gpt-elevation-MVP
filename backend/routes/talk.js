// backend/routes/talk.js — ES-469
// GET /api/user/talk — lo que necesita la pantalla «Hablar». El titular es siempre req.user.id (sin parámetros ni cuerpo); solo lectura. verificarToken está montado en server.js.
const router = require('express').Router();
const { readTalk } = require('../utils/guidedTalk');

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

module.exports = router;
