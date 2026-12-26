// ES-534 · «Entrega»: la selección de la hoja de vida se conserva entre recargas y sesiones (solo su dueña o dueño: siempre req.user.id).
//  - Se guarda lo que la persona dejó FUERA (`excluded`: claves e{id} logro, f{id} línea, k{palabra clave}) y los logros que la pantalla le MOSTRÓ al guardar (`seen`: lo manda el cliente y el servidor lo valida contra los logros de esa persona).
//  - Sin fila = nunca eligió: aplica el valor por defecto de ES-530 (los 6 logros más recientes). Un logro NUEVO (no visto al guardar) entra solo mientras haya menos de 6 incluidos; si no, queda fuera para que la hoja no crezca sola.
//  - Una clave de logro que ya no existe se ignora al leer y se poda al guardar; nunca revela nada. Solo claves: ningún texto de la persona.
const { sequelize } = require('../database');
const DeliverySelection = require('../DeliverySelection');
const { DeliveryError } = require('./resumeDocument');
const { parseExclude, MAX_EXCLUDE } = require('./resumeSelection');
const { getStoryKeys } = require('./resumeDelivery');

const STORY_RE = /^e[1-9]\d{0,9}$/;
const DEFAULT_ACHIEVEMENTS = 6; // el mismo valor de ES-530 (frontend/deliveryDefaults.ts)
const idOf = (key) => Number(key.slice(1));
const parseList = (text) => { try { const v = JSON.parse(text); return Array.isArray(v) ? v.filter((k) => typeof k === 'string') : []; } catch { return []; } };

/** Pura. row = { excluded: string[], seen: string[] } | null; storyKeys = claves e{id} de los logros de hoy. -> { saved, exclude, seen } */
function resolveSelection(row, storyKeys) {
  const stories = new Set(storyKeys);
  const saved = Boolean(row);
  const seen = new Set(saved ? row.seen : []);
  const exclude = new Set((saved ? row.excluded : []).filter((k) => !k.startsWith('e') || stories.has(k))); // lo viejo no se arrastra
  let included = storyKeys.filter((k) => seen.has(k) && !exclude.has(k)).length;
  const fresh = storyKeys.filter((k) => !seen.has(k)).sort((a, b) => idOf(b) - idOf(a)); // los más recientes primero
  for (const key of fresh) { if (included < DEFAULT_ACHIEVEMENTS) included += 1; else exclude.add(key); }
  return { saved, exclude: [...exclude].sort(), seen: storyKeys.filter((k) => seen.has(k)).sort() };
}

async function getSelection(userId) {
  const [row, storyKeys] = await Promise.all([DeliverySelection.findOne({ where: { UserId: userId }, attributes: ['excluded', 'seen'] }), getStoryKeys(userId)]);
  return resolveSelection(row ? { excluded: parseList(row.excluded), seen: parseList(row.seen) } : null, storyKeys);
}

/** Reemplazo completo (idempotente). body = { exclude: string[], seen: string[] }. `seen` lo manda el cliente = los logros que la pantalla MOSTRÓ; el servidor lo valida contra los logros de esta persona (QA2-534-M1): uno que nunca vio sigue la regla de «nuevo». */
async function saveSelection(userId, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((k) => k !== 'exclude' && k !== 'seen') || !Array.isArray(body.exclude) || !Array.isArray(body.seen) || body.seen.length > MAX_EXCLUDE * 2) throw new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.');
  const exclude = parseExclude(body.exclude);
  if (body.seen.some((k) => typeof k !== 'string' || !STORY_RE.test(k))) throw new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.');
  const storyKeys = await getStoryKeys(userId);
  const stories = new Set(storyKeys);
  const shown = [...new Set(body.seen)].filter((k) => stories.has(k)).sort(); // solo logros de esta persona; una clave ajena o vieja no coincide y se ignora
  const kept = [...exclude].filter((k) => !k.startsWith('e') || stories.has(k)).sort(); // poda logros que ya no existen
  await sequelize.query(
    `INSERT INTO "DeliverySelections" ("UserId","excluded","seen","createdAt","updatedAt") VALUES (:userId,:excluded,:seen,now(),now())
     ON CONFLICT ("UserId") DO UPDATE SET "excluded" = EXCLUDED."excluded", "seen" = EXCLUDED."seen", "updatedAt" = now()`,
    { replacements: { userId, excluded: JSON.stringify(kept), seen: JSON.stringify(shown) } });
  return { saved: true, exclude: kept };
}

module.exports = { resolveSelection, getSelection, saveSelection, DEFAULT_ACHIEVEMENTS };
