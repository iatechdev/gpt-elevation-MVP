// ES-544 · «Entrega»: cargo que busca la persona («Objetivo profesional») y términos del cargo que ELLA marcó. Nada entra sin su confirmación.
//  - Se guarda junto a su selección (DeliverySelections.terms: JSON cifrado v2, solo su dueña o dueño: siempre req.user.id). Lo escrito por la persona es texto suyo: se limpia, se acota y nunca viaja a la IA.
//  - Lo que se guarda son REFERENCIAS (cargo de catálogo + competencia) y texto escrito por ella. Las etiquetas de catálogo y el título de la dirección se leen del servidor AL ARMAR la hoja
//    (en el idioma del PDF): el cliente nunca manda un título de catálogo ni de dirección. Una referencia que ya no existe, o sin etiqueta en ese idioma, simplemente no entra.
//  - Sin IA, sin cifras ni competencias inventadas, sin promesa de pasar filtros.
const { DeliveryError, clean, isLang } = require('./resumeDocument');
const { encriptarV2, desencriptar } = require('./crypto');

const ID_RE = /^[A-Za-z0-9_:.-]{1,80}$/;
const MAX_ROLE = 80;
const MAX_TERM = 60;
const MAX_OWN = 10;
const MAX_CATALOG = 30;
const bad = () => new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.');
const tooLong = () => new DeliveryError(400, 'term_too_long', 'Un texto es demasiado largo.', 'A text is too long.');
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const exactly = (obj, keys) => Object.keys(obj).length === keys.length && keys.every((k) => Object.hasOwn(obj, k));

function ownText(value, max) {
  if (typeof value !== 'string' || value.length > max * 4) throw bad();
  const text = clean(value, max + 1);
  if (!text) throw bad();
  if (text.length > max) throw tooLong(); // se avisa, no se recorta en silencio
  return text;
}

/** Valida y normaliza. null / undefined = «sin cargo y sin términos». Forma: { role: null | {kind:'direction'} | {kind:'catalog', occupationId} | {kind:'own', text}, items: [{kind:'catalog', occupationId, competencyId} | {kind:'own', text}] } */
function parseTerms(value) {
  if (value === null || value === undefined) return null;
  if (!plain(value) || !exactly(value, ['role', 'items']) || !Array.isArray(value.items) || value.items.length > MAX_OWN + MAX_CATALOG) throw bad();
  let role = null;
  const r = value.role;
  if (r !== null) {
    if (!plain(r)) throw bad();
    if (r.kind === 'direction' && exactly(r, ['kind'])) role = { kind: 'direction' };
    else if (r.kind === 'catalog' && exactly(r, ['kind', 'occupationId']) && typeof r.occupationId === 'string' && ID_RE.test(r.occupationId)) role = { kind: 'catalog', occupationId: r.occupationId };
    else if (r.kind === 'own' && exactly(r, ['kind', 'text'])) role = { kind: 'own', text: ownText(r.text, MAX_ROLE) };
    else throw bad();
  }
  const items = []; const seen = new Set(); let own = 0; let catalog = 0;
  for (const it of value.items) {
    if (!plain(it)) throw bad();
    let item;
    if (it.kind === 'catalog' && exactly(it, ['kind', 'occupationId', 'competencyId']) && typeof it.occupationId === 'string' && ID_RE.test(it.occupationId) && typeof it.competencyId === 'string' && ID_RE.test(it.competencyId)) {
      item = { kind: 'catalog', occupationId: it.occupationId, competencyId: it.competencyId }; catalog += 1;
    } else if (it.kind === 'own' && exactly(it, ['kind', 'text'])) { item = { kind: 'own', text: ownText(it.text, MAX_TERM) }; own += 1; } else throw bad();
    const key = item.kind === 'catalog' ? `c|${item.occupationId}|${item.competencyId}` : `o|${item.text.toLowerCase()}`;
    if (seen.has(key)) continue; // repetir un término no cambia nada
    seen.add(key); items.push(item);
  }
  if (own > MAX_OWN || catalog > MAX_CATALOG) throw bad();
  if (role === null && items.length === 0) return null;
  return { role, items };
}

const seal = (terms) => (terms ? encriptarV2(JSON.stringify(terms)) : null);
function unseal(text) {
  if (!text) return null;
  try { return parseTerms(JSON.parse(desencriptar(text))); } catch { return null; } // lo ilegible o viejo no se arrastra ni revela nada
}

const defaults = () => ({ catalog: require('./esmCatalog'), directions: require('./directions') });

/**
 * Convierte lo guardado en lo que entra a la hoja, en el idioma del PDF. -> { objective: { text, source } | null, items: [{ label, source: 'catalog' | 'person', ref }] }
 * Todo se verifica contra el servidor: el cargo de catálogo y cada competencia deben existir y tener etiqueta en `lang`; la dirección se lee de esta persona.
 */
async function resolveTerms(userId, lang, saved, deps = defaults()) {
  const empty = { objective: null, items: [] };
  if (!saved || !isLang(lang)) return empty;
  const cache = new Map();
  const occupation = async (id) => {
    if (!cache.has(id)) cache.set(id, deps.catalog.getOccupation(id).catch(() => null));
    return cache.get(id);
  };
  let objective = null;
  const role = saved.role;
  if (role && role.kind === 'own') objective = { text: clean(role.text, MAX_ROLE), source: 'person' };
  else if (role && role.kind === 'catalog') {
    const found = await occupation(role.occupationId);
    const title = found && found.occupation && found.occupation.title && found.occupation.title[lang];
    if (title) objective = { text: clean(title, MAX_ROLE), source: 'catalog' };
  } else if (role && role.kind === 'direction') {
    const info = await deps.directions.readDirections(userId).catch(() => null);
    if (info && info.chosen && info.chosen.title) objective = { text: clean(info.chosen.title, MAX_ROLE), source: 'direction' };
  }
  if (objective && !objective.text) objective = null;
  const items = []; const seen = new Set();
  for (const it of saved.items) {
    let label = ''; let ref = ''; let source = 'person';
    if (it.kind === 'own') { label = clean(it.text, MAX_TERM); ref = `own:${items.length}`; } else {
      const found = await occupation(it.occupationId);
      const comp = found && Array.isArray(found.competencies) ? found.competencies.find((c) => c.id === it.competencyId) : null;
      label = comp && comp.label && comp.label[lang] ? clean(comp.label[lang], MAX_TERM) : '';
      ref = `catalog:${it.occupationId}:${it.competencyId}`; source = 'catalog';
    }
    if (!label || seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase()); items.push({ label, source, ref });
  }
  return { objective, items };
}

module.exports = { parseTerms, seal, unseal, resolveTerms, MAX_ROLE, MAX_TERM, MAX_OWN, MAX_CATALOG };
