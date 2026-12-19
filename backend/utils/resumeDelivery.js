// ES-471 · «Entrega» (paso 4): arma la hoja de vida enriquecida con lo que la persona confirmó y la entrega en PDF.
//  - Única fuente de datos: getConfirmedFacts (confirmado o corregido) sin los que esperan revisión (needsReview). Más getFactCounts (solo números) y el nombre de la cuenta.
//  - El propietario sale SIEMPRE de la sesión (userId) y se verifica en la consulta: cuenta activa de rol persona. Sin ids en la URL ni en el cuerpo.
//  - No se guarda el PDF, su texto ni el contacto. Solo ResumeDelivery (fecha y número de veces) para marcar el paso como listo.
//  - Nunca se registra contenido: los errores llevan solo un código.
const { sequelize } = require('../database');
const User = require('../User');
const { getConfirmedFacts, getFactCounts } = require('./resumeFacts');
const { DeliveryError, buildDocument, normalizeContact, contactLine, isLang } = require('./resumeDocument');
const { renderResumePdf } = require('./resumeDeliveryPdf');
const { readBackedSource } = require('./resumeBacking');

const forbidden = () => new DeliveryError(403, 'delivery_forbidden', 'Acceso no permitido.', 'Access not allowed.');
const FILENAME = { es: 'hoja-de-vida.pdf', en: 'resume.pdf' };

// Todo en una transacción de lectura: el modelo se arma con una vista coherente de los datos.
async function readSource(userId, enriched = false) {
  return sequelize.transaction(async (transaction) => {
    const user = await User.findOne({ where: { id: userId, active: true, role: 'user' }, attributes: ['id', 'name'], transaction });
    if (!user) throw forbidden();
    // En serie: una transacción es una sola conexión y no admite consultas a la vez.
    const confirmed = await getConfirmedFacts(userId, { transaction });
    const counts = await getFactCounts(userId, { transaction });
    const usable = confirmed.filter((fact) => !fact.needsReview);
    return { name: user.name, usable, counts: { confirmed: usable.length, pending: counts.suggested, needsReview: counts.needsReview } };
  }).then(async (source) => {
    // ES-489: con `enriched`, además los logros confirmados y las palabras clave con respaldo (lectura pura; la puerta de evidencias abre su propia transacción).
    if (!enriched) return { ...source, backing: null };
    const backing = await readBackedSource(userId);
    return { ...source, backing };
  });
}

/** Vista previa: { state: 'ready' | 'blocked', lang, document, counts }. `blocked` = ningún dato confirmado utilizable (no hay documento). */
async function getDelivery(userId, lang, { enriched = false } = {}) {
  if (!isLang(lang)) throw new DeliveryError(400, 'invalid_language', 'Idioma inválido.', 'Invalid language.');
  const { name, usable, counts, backing } = await readSource(userId, enriched);
  // D4 (Infra, 2026-12): también en modo enriquecido se exige hoja de vida confirmada; logros o palabras clave solos no hacen «listo» el documento.
  if (usable.length === 0) return { state: 'blocked', lang, document: null, counts };
  return { state: 'ready', lang, document: buildDocument({ lang, name, facts: usable, backing }), counts };
}

// Una fila por persona: la primera vez se crea; después suma. Atómico (ON CONFLICT): dos descargas a la vez no pierden la cuenta.
async function recordDelivery(userId, lang, factCount) {
  const now = new Date();
  await sequelize.query(
    `INSERT INTO "ResumeDeliveries" ("UserId", "lang", "factCount", "count", "generatedAt", "createdAt", "updatedAt")
     VALUES (:userId, :lang, :factCount, 1, :now, :now, :now)
     ON CONFLICT ("UserId") DO UPDATE SET "lang" = EXCLUDED."lang", "factCount" = EXCLUDED."factCount", "count" = "ResumeDeliveries"."count" + 1, "generatedAt" = EXCLUDED."generatedAt", "updatedAt" = EXCLUDED."updatedAt"`,
    { replacements: { userId, lang, factCount, now } },
  );
}

/** PDF: { buffer, filename }. `body` = { lang, contact? } ya recibido del cliente (se valida aquí). 409 `nothing_confirmed` si no hay datos confirmados utilizables. */
async function generateResume(userId, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((k) => !['lang', 'contact', 'enriched'].includes(k))) throw new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.');
  if (!isLang(body.lang)) throw new DeliveryError(400, 'invalid_language', 'Idioma inválido.', 'Invalid language.');
  if (body.enriched !== undefined && typeof body.enriched !== 'boolean') throw new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.');
  const contact = normalizeContact(body.contact);
  const { name, usable, backing } = await readSource(userId, body.enriched === true);
  if (usable.length === 0) throw new DeliveryError(409, 'nothing_confirmed', 'Primero confirma algo de tu hoja de vida.', 'First confirm something from your résumé.');
  const model = buildDocument({ lang: body.lang, name, facts: usable, backing });
  let buffer;
  try { buffer = await renderResumePdf(model, contactLine(contact)); } catch (error) {
    if (error && error.message === 'too_many_pages') throw new DeliveryError(422, 'document_too_long', 'Tu hoja tiene demasiado contenido para un solo documento. Quita algo que no necesites y vuelve a intentar.', 'Your résumé has too much content for one document. Remove something you do not need and try again.');
    throw error;
  }
  await recordDelivery(userId, body.lang, model.counts.confirmed + (model.counts.achievements || 0)); // solo si el PDF se armó sin error
  return { buffer, filename: FILENAME[body.lang] };
}

module.exports = { DeliveryError, getDelivery, generateResume, FILENAME };
