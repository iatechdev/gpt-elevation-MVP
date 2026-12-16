// backend/routes/resumeFacts.js
// ES-468 — «Lo que entendimos»: datos leídos de la hoja de vida con su estado (por revisar / confirmado / corregido / quitado).
//   GET   /api/user/resume-facts           { facts, summary } (sin los quitados)
//   POST  /api/user/resume-facts           { requestId, kind, value } agrega un dato propio (nace confirmado; idempotente por requestId)
//   POST  /api/user/resume-facts/review    { changes: [{ id, expectedVersion, action, value? }] } lo decidido en la pantalla, todo o nada; responde { facts, summary }
//   PATCH /api/user/resume-facts/:id       { expectedVersion, action: confirm|correct|remove|reset, value? }
// Solo la persona dueña (rol user; propietario de la sesión). verificarToken está montado en server.js. Nunca se registra el contenido.
const router = require('express').Router();
const facts = require('../utils/resumeFacts');

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!Number.isSafeInteger(req.user.id) || req.user.id <= 0 || req.user.role !== 'user') return res.status(403).json({ code: 'resume_forbidden', error: 'Acceso no permitido. / Access not allowed.' });
  next();
});
const fail = (res, error) => {
  if (error instanceof facts.ResumeFactsError) return res.status(error.status).json({ code: error.code, error: error.message });
  console.error('Error en «Lo que entendimos»:', error && (error.code || error.name)); // solo el tipo: nunca contenido
  return res.status(500).json({ code: 'internal_error', error: 'No se pudo completar la operación. / The operation could not be completed.' });
};

router.get('/', async (req, res) => { try { res.json(await facts.listFacts(req.user.id)); } catch (error) { fail(res, error); } });
router.post('/', async (req, res) => {
  try { const result = await facts.addFact(req.user.id, req.body); res.status(result.created ? 201 : 200).json(result); } catch (error) { fail(res, error); }
});
router.post('/review', async (req, res) => {
  try { res.json(await facts.reviewFacts(req.user.id, req.body)); } catch (error) { fail(res, error); }
});
router.patch('/:id', async (req, res) => {
  try {
    const id = /^[1-9][0-9]{0,9}$/.test(req.params.id) ? Number(req.params.id) : 0;
    res.json(await facts.changeFact(req.user.id, id, req.body));
  } catch (error) { fail(res, error); }
});
router.use((req, res) => res.status(404).json({ code: 'not_found', error: 'No encontrado. / Not found.' }));
module.exports = router;
