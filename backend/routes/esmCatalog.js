// backend/routes/esmCatalog.js — lectura para personas autenticadas (ES-465). verificarToken aplicado en server.js. SOLO lectura; sin datos de personas.
// GET /api/esm/occupations      — los cargos del catálogo (borrador editorial)
// GET /api/esm/occupations/:id  — un cargo con tareas, requisitos, competencias con sus niveles (ES/EN), anuncios de muestra y fuentes

const express = require('express');
const router = express.Router();
const catalog = require('../utils/esmCatalog');

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const failed = (res, error) => {
  console.error('Error leyendo el catálogo esm:', error && error.name);
  res.status(500).json({ code: 'catalog_failed', error: 'No se pudo completar la operación. / The operation could not be completed.' });
};

router.get('/occupations', async (req, res) => {
  try {
    res.json(await catalog.listOccupations());
  } catch (error) {
    failed(res, error);
  }
});

router.get('/occupations/:id', async (req, res) => {
  try {
    const found = await catalog.getOccupation(req.params.id);
    if (!found) return res.status(404).json({ code: 'occupation_not_found', error: 'Cargo no encontrado. / Occupation not found.' });
    res.json(found);
  } catch (error) {
    failed(res, error);
  }
});

module.exports = router;
