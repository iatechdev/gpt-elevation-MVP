// ES-494 · Entrega v2 (servidor): dejar fuera líneas sueltas (`exclude`) y listar lo que la persona puede elegir (`selection`).
//  - Claves por ORIGEN, las mismas de `sources` y de los ids de traducción: f{factId} (hoja de vida), e{evidenceId} (logro) y k{skillKey} (palabra clave).
//  - `exclude` solo RESTA y solo sobre lo de la propia persona (lo que lee readSource con su sesión): una clave ajena o vieja no coincide con nada y se ignora; nunca añade ni revela datos.
//  - Se aplica ANTES de armar el documento: lo excluido no aparece en el PDF, no entra en la traducción ni en su hash y no viaja a la IA.
//  - `selection` sale del origen SIN excluir (con `excluded: true/false` por línea) para que la pantalla muestre todo lo elegible. El nivel NO entra en la hoja: solo se informa aquí.
const { DeliveryError, clean } = require('./resumeDocument');
const { groupAchievements } = require('./resumeBacking');

const KEY_RE = /^(?:[fe][1-9]\d{0,9}|k[a-z0-9_.-]{1,48})$/;
const MAX_EXCLUDE = 500;
const bad = () => new DeliveryError(400, 'invalid_request', 'Solicitud inválida.', 'Invalid request.');

// Criterio único (QA2-542-01): la exclusión es un CONJUNTO. Repetir una clave, en la misma lista o en varios parámetros `exclude` del GET, no cambia nada (200); solo una clave mal formada o más de MAX_EXCLUDE distintas dan 400.
/** value: arreglo de claves (POST) o texto separado por comas (GET). -> Set de claves. Lanza 400 ante cualquier forma inválida (sin recortar en silencio). */
function parseExclude(value, { csv = false } = {}) {
  if (value === undefined || value === '') return new Set();
  const list = typeof value === 'string' && csv ? value.split(',') : value; // el texto con comas es solo del GET
  if (!Array.isArray(list) || list.length > MAX_EXCLUDE * 2) throw bad(); // el tope real es sobre claves DISTINTAS (abajo); este solo acota el trabajo
  const out = new Set();
  for (const key of list) {
    if (typeof key !== 'string' || !KEY_RE.test(key)) throw bad();
    out.add(key);
    if (out.size > MAX_EXCLUDE) throw bad();
  }
  return out;
}

/** Devuelve { usable, backing } sin lo excluido (copias; no toca la entrada). */
function applyExclusions({ usable, backing }, exclude) {
  const ex = exclude || new Set();
  const keepEvidence = (id) => !ex.has(`e${id}`);
  // ES-537: primero lo que la persona dejó fuera (por ejemplo, clave e{id}), después se juntan los de la misma situación y se aplica el tope.
  const grouped = backing && groupAchievements(backing.achievements.filter((a) => keepEvidence(a.evidenceId)));
  if (ex.size === 0) return { usable, backing: backing && { ...backing, achievements: grouped.achievements, achievementsDropped: grouped.dropped } };
  return {
    usable: usable.filter((fact) => !ex.has(`f${fact.id}`)),
    backing: backing && {
      ...backing,
      achievements: grouped.achievements,
      achievementsDropped: grouped.dropped,
      // Una palabra clave sin ningún respaldo que quede en la hoja se retira (QA2-542-02): no puede aparecer ni en el documento, ni en las tarjetas, ni en la frase del perfil.
      skills: backing.skills.filter((k) => !ex.has(`k${k.skillKey}`)).map((k) => ({
        ...k,
        evidenceIds: k.evidenceIds.filter(keepEvidence),
        backers: Array.isArray(k.backers) ? k.backers.filter((b) => keepEvidence(b.evidenceId)) : k.backers,
      })).filter((k) => k.evidenceIds.length > 0),
    },
  };
}

const FACT_LABEL = { experience: (v) => v.role, education: (v) => v.title, skill: (v) => v.name, language: (v) => v.name, achievement: (v) => v.text };
// ES-554: una línea ligada a una experiencia se lista con la experiencia (no en «Logros»).
const sectionOf = (fact) => (fact.kind === 'education' ? (fact.value && fact.value.kind === 'certification' ? 'certification' : 'education') : fact.kind === 'achievement' && fact.value && fact.value.experienceId ? 'experience' : fact.kind);

/** Todo lo elegible, con su clave y si hoy está excluido. Nivel solo si ya existe en el servidor (SkillAssessment); nunca entra en el documento. */
function buildSelection({ lang, usable, backing, exclude }) {
  const ex = exclude || new Set();
  const facts = usable.filter((f) => FACT_LABEL[f.kind]).map((f) => ({ key: `f${f.id}`, section: sectionOf(f), label: clean(FACT_LABEL[f.kind](f.value || {}), 160), excluded: ex.has(`f${f.id}`) })).filter((f) => f.label);
  const stories = (backing ? backing.achievements : []).map((a) => ({ key: `e${a.evidenceId}`, title: clean(a.title, 160), origin: a.origin === 'talk' ? 'talk' : 'map', excluded: ex.has(`e${a.evidenceId}`) }));
  const names = (backing && backing.territoryLabels) || {};
  const keywords = (backing ? backing.skills : []).map((k) => {
    const id = Object.keys(names).find((t) => (k.territories || []).includes(t)) || null; // el mismo territorio principal que usa el documento
    return {
      key: `k${k.skillKey}`, label: clean(k.labels && k.labels[lang], 60), origin: 'map',
      territory: id ? { id, label: clean(names[id][lang], 60) } : null,
      backers: (k.backers || []).map((b) => ({ key: `e${b.evidenceId}`, title: clean(b.title, 160), origin: b.origin === 'talk' ? 'talk' : 'map' })).filter((b) => b.title),
      backerCount: (k.evidenceIds || []).length,
      level: k.level === undefined ? null : k.level, // 1..4 si hay evaluación vigente; null si no (no se infiere)
      // excluded = la persona la quitó (k…) O ya no le queda ningún respaldo en la hoja (todos sus e… excluidos): en ambos casos NO sale del documento. withoutBacking dice cuál de las dos: la pantalla ofrece «volver a incluir» el respaldo.
      excluded: ex.has(`k${k.skillKey}`) || (k.evidenceIds || []).every((id) => ex.has(`e${id}`)),
      withoutBacking: (k.evidenceIds || []).every((id) => ex.has(`e${id}`)),
    };
  }).filter((k) => k.label);
  return { facts, stories, keywords, storiesOmitted: backing ? groupAchievements(backing.achievements.filter((a) => !ex.has(`e${a.evidenceId}`))).dropped + Math.max(0, Number(backing.achievementsDropped) || 0) : 0 };
}

module.exports = { parseExclude, applyExclusions, buildSelection, MAX_EXCLUDE };
