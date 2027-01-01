// ES-471 · «Entrega» (paso 4): arma la hoja de vida enriquecida con lo que la persona confirmó y la entrega en PDF.
//  - Única fuente de datos: getConfirmedFacts (confirmado o corregido) sin los que esperan revisión (needsReview). Más getFactCounts (solo números) y el nombre de la cuenta.
//  - El propietario sale SIEMPRE de la sesión (userId) y se verifica en la consulta: cuenta activa de rol persona. Sin ids en la URL ni en el cuerpo.
//  - No se guarda el PDF, su texto ni el contacto. Solo ResumeDelivery (fecha y número de veces) para marcar el paso como listo.
//  - Nunca se registra contenido: los errores llevan solo un código.
const { sequelize } = require('../database');
const User = require('../User');
const { getConfirmedFacts, getFactCounts } = require('./resumeFacts');
const { DeliveryError, buildDocument, normalizeContact, contactLine, isLang, clean } = require('./resumeDocument');
const { stripUnsupported } = require('./resumeGlyphs');
const { askForJson, ProposalError, invalidOutput } = require('./aiProposals');
const translation = require('./resumeTranslation');
const { renderResumePdf, countPages } = require('./resumeDeliveryPdf');
const { readBackedSource } = require('./resumeBacking');
const { parseExclude, applyExclusions, buildSelection } = require('./resumeSelection');
const DeliverySelection = require('../DeliverySelection');
const { unseal, resolveTerms } = require('./deliveryTerms');

const forbidden = () => new DeliveryError(403, 'delivery_forbidden', 'Acceso no permitido.', 'Access not allowed.');
const FILENAME = { es: 'hoja-de-vida.pdf', en: 'resume.pdf' };

// ES-552: con la dirección elegida «por revisar», ni vista previa, ni PDF, ni traducción: 409 con un motivo fijo (sin contenido). La persona la revisa sin IA en «Dirección»; nada se cambia solo.
// ES-558: el bloqueo deja UNA línea de registro con el motivo y la ruta (preview | download | translation); nunca id de persona, texto ni datos de la hoja.
async function assertDirectionCurrent(userId, route) {
  const { directionReview } = require('./directions'); // aquí: este módulo se importa en pruebas puras sin secretos
  if (await directionReview(userId)) {
    console.info(JSON.stringify({ event: 'delivery_blocked', code: 'direction_for_review', route }));
    throw new DeliveryError(409, 'direction_for_review', 'Revisa tu dirección antes de ver o descargar tu hoja.', 'Review your direction before previewing or downloading your résumé.');
  }
}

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

// ES-491: bloques opcionales del modo enriquecido. profile: { include?: boolean, text?: string } (el texto editado es de la persona); contributions: { include?: boolean }.
const PROFILE_MAX = 600; // el mismo tope con el que el documento limpia el texto del perfil
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function parseOptions(body) {
  const out = {};
  for (const [key, allowed] of [['profile', ['include', 'text']], ['contributions', ['include']]]) {
    const v = body[key];
    if (v === undefined) continue;
    if (!plain(v) || Object.keys(v).some((k) => !allowed.includes(k)) || (v.include !== undefined && typeof v.include !== 'boolean') || (v.text !== undefined && typeof v.text !== 'string')) throw new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.');
    if (typeof v.text === 'string' && v.text.length > PROFILE_MAX) throw new DeliveryError(400, 'profile_too_long', `Tu perfil es demasiado largo: máximo ${PROFILE_MAX} caracteres.`, `Your profile is too long: ${PROFILE_MAX} characters at most.`); // se avisa, no se recorta en silencio
    if (body.enriched !== true) throw new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.'); // los bloques opcionales son del modo enriquecido
    out[key] = v;
  }
  return out;
}

// ES-544: cargo y términos que la persona marcó y guardó (solo modo enriquecido). Se resuelven en el idioma del documento; nada de esto viaja a la IA.
const termsFor = async (userId, lang, enriched) => {
  if (!enriched) return null;
  const row = await DeliverySelection.findOne({ where: { UserId: userId }, attributes: ['terms'] });
  return resolveTerms(userId, lang, row ? unseal(row.terms) : null);
};

/** Vista previa: { state: 'ready' | 'blocked', lang, document, counts }. `blocked` = ningún dato confirmado utilizable (no hay documento). */
async function getDelivery(userId, lang, { enriched = false, options = {}, exclude } = {}) {
  if (!isLang(lang)) throw new DeliveryError(400, 'invalid_language', 'Idioma inválido.', 'Invalid language.');
  const ex = parseExclude(exclude, { csv: true });
  if (ex.size > 0 && !enriched) throw new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.'); // la exclusión por línea es del modo enriquecido
  await assertDirectionCurrent(userId, 'preview');
  const source = await readSource(userId, enriched);
  const { name, counts } = source;
  const { usable, backing } = applyExclusions(source, ex);
  // D4 (Infra, 2026-12): también en modo enriquecido se exige hoja de vida confirmada; logros o palabras clave solos no hacen «listo» el documento.
  if (usable.length === 0) return { state: 'blocked', lang, document: null, counts };
  const result = { state: 'ready', lang, document: buildDocument({ lang, name, facts: usable, backing, options, terms: await termsFor(userId, lang, enriched) }), counts };
  if (enriched) result.pages = await countPages(result.document); // ES-530: para avisar si pasa de 2 páginas (null = no se pudo calcular: no se avisa)
  if (enriched) result.selection = buildSelection({ lang, usable: source.usable, backing: source.backing, exclude: ex }); // ES-494: todo lo elegible, con lo que hoy está fuera
  return result;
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
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((k) => !['lang', 'contact', 'enriched', 'translation', 'profile', 'contributions', 'exclude'].includes(k))) throw new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.');
  if (!isLang(body.lang)) throw new DeliveryError(400, 'invalid_language', 'Idioma inválido.', 'Invalid language.');
  if (body.enriched !== undefined && typeof body.enriched !== 'boolean') throw new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.');
  const contact = normalizeContact(body.contact);
  const ex = parseExclude(body.exclude);
  if (ex.size > 0 && body.enriched !== true) throw badRequest();
  await assertDirectionCurrent(userId, 'download');
  const source = await readSource(userId, body.enriched === true);
  const { name } = source;
  const { usable, backing } = applyExclusions(source, ex);
  if (usable.length === 0) throw new DeliveryError(409, 'nothing_confirmed', 'Primero confirma algo de tu hoja de vida.', 'First confirm something from your résumé.');
  const options = parseOptions(body);
  let model = buildDocument({ lang: body.lang, name, facts: usable, backing, options, terms: await termsFor(userId, body.lang, body.enriched === true) });
  if (body.translation !== undefined) model = applyReviewedTranslation(model, body);
  let buffer;
  try { buffer = await renderResumePdf(model, contactLine(contact)); } catch (error) {
    if (error && error.message === 'too_many_pages') throw new DeliveryError(422, 'document_too_long', 'Tu hoja tiene demasiado contenido para un solo documento. Quita algo que no necesites y vuelve a intentar.', 'Your résumé has too much content for one document. Remove something you do not need and try again.');
    throw error;
  }
  await recordDelivery(userId, body.lang, model.counts.confirmed + (model.counts.achievements || 0)); // solo si el PDF se armó sin error
  return { buffer, filename: FILENAME[body.lang] };
}

// ── ES-490 · Traducción con IA, revisada por la persona ─────────────────────────────────────────────────────────────────
const badRequest = () => new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.');
const MAX_EDITS = translation.MAX_ITEMS;

/** Propone la traducción de los textos confirmados (nada se guarda). body = { sourceLang, targetLang, approveAi: true, enriched? }. */
async function proposeTranslation(userId, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((k) => !['sourceLang', 'targetLang', 'approveAi', 'enriched', 'exclude'].includes(k))) throw badRequest();
  if (!isLang(body.sourceLang) || !isLang(body.targetLang) || body.sourceLang === body.targetLang) throw new DeliveryError(400, 'invalid_language', 'Idioma inválido.', 'Invalid language.');
  if (body.enriched !== undefined && typeof body.enriched !== 'boolean') throw badRequest();
  // Aprobación explícita de la persona (la casilla) en CADA envío: sin ella no se llama a la IA ni se gasta presupuesto.
  if (body.approveAi !== true) throw new ProposalError(403, 'ai_approval_required', 'Aprueba el envío de tu texto a la IA para traducirlo.', 'Approve sending your text to the AI to translate it.');
  const ex = parseExclude(body.exclude);
  if (ex.size > 0 && body.enriched !== true) throw badRequest();
  await assertDirectionCurrent(userId, 'translation');
  const source = await readSource(userId, body.enriched === true);
  const { name } = source;
  const { usable, backing } = applyExclusions(source, ex); // lo excluido no entra en los textos que viajan a la IA
  if (usable.length === 0) throw new DeliveryError(409, 'nothing_confirmed', 'Primero confirma algo de tu hoja de vida.', 'First confirm something from your résumé.');
  const items = translation.collectItems(buildDocument({ lang: body.targetLang, name, facts: usable, backing }));
  if (items.length === 0) throw new DeliveryError(422, 'nothing_to_translate', 'No hay textos para traducir.', 'There is no text to translate.');
  const chars = items.reduce((n, i) => n + i.text.length, 0);
  if (items.length > translation.MAX_ITEMS || chars > translation.MAX_TOTAL_CHARS) throw new DeliveryError(422, 'translation_too_long', 'Hay demasiado texto para traducir de una vez. Deja fuera algo que no necesites.', 'There is too much text to translate at once. Leave out something you do not need.');
  const sent = translation.prepare(items);
  const raw = await askForJson({ userId, kind: 'resume_translation', prompt: translation.buildPrompt(body.sourceLang, body.targetLang, sent), maxTokens: Math.min(8000, Math.max(1000, Math.ceil(chars / 2) + 400)) });
  const translated = translation.validateTranslation(raw, sent);
  if (!translated) throw invalidOutput(); // se descarta toda la respuesta: nunca se arregla ni se inventa
  return {
    sourceHash: translation.sourceHashOf(body.sourceLang, body.targetLang, items), sourceLang: body.sourceLang, targetLang: body.targetLang,
    items: items.map((i) => ({ id: i.id, original: i.text, translation: translated.get(i.id) })),
  };
}

// Aplica el texto que la persona revisó (sin volver a llamar a la IA). Los datos deben ser los mismos con que se tradujo.
function applyReviewedTranslation(model, body) {
  const t = body.translation;
  if (!t || typeof t !== 'object' || Array.isArray(t) || Object.keys(t).some((k) => !['sourceHash', 'sourceLang', 'reviewed', 'items'].includes(k))) throw badRequest();
  if (t.reviewed !== true) throw new DeliveryError(400, 'review_required', 'Revisa la traducción y apruébala antes de descargar.', 'Review the translation and approve it before downloading.');
  if (!isLang(t.sourceLang) || t.sourceLang === body.lang || typeof t.sourceHash !== 'string' || !Array.isArray(t.items) || t.items.length > MAX_EDITS) throw badRequest();
  const items = translation.collectItems(model);
  if (translation.sourceHashOf(t.sourceLang, body.lang, items) !== t.sourceHash) throw new DeliveryError(409, 'source_changed', 'Tus datos cambiaron. Vuelve a traducir.', 'Your data changed. Translate again.');
  const original = new Map(items.map((i) => [i.id, i.text]));
  const texts = new Map();
  for (const entry of t.items) {
    if (entry && typeof entry === 'object' && typeof entry.id === 'string' && entry.id.startsWith('c') && !original.has(entry.id)) continue; // ES-537: tarjeta que hoy no está en la hoja (apagada o cambiada): se ignora, no es un error
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).some((k) => !['id', 'text'].includes(k)) || typeof entry.id !== 'string' || typeof entry.text !== 'string' || !original.has(entry.id) || texts.has(entry.id)) throw badRequest();
    const max = Math.min(translation.MAX_ITEM_CHARS, Math.ceil(original.get(entry.id).length * 2.5) + 40);
    if (entry.text.length > max * 2) throw badRequest();
    const text = stripUnsupported(clean(entry.text, max)).text; // es texto de la persona: se limpia como cualquier otro y se quita lo que la fuente no dibuja
    if (text) texts.set(entry.id, text); // vacío = dejó el original
  }
  return translation.applyTexts(model, texts);
}

/** ES-534: claves e{id} de los logros confirmados de la persona (lo que «Entrega» puede ofrecer). Lectura pura. */
async function getStoryKeys(userId) {
  const source = await readSource(userId, true);
  return source.backing ? source.backing.achievements.map((a) => `e${a.evidenceId}`) : [];
}

module.exports = { DeliveryError, getDelivery, generateResume, proposeTranslation, getStoryKeys, FILENAME };
