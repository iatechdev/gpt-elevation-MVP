// ES-489 · Entrega v2 (servidor, sin IA): lo que el PDF puede leer ADEMÁS de la hoja de vida confirmada.
//  - Logros: las evidencias confirmadas y vigentes de la persona, SOLO por la única puerta de lectura (evidence.getConfirmedEvidence): sin turnos ni citas del chat;
//    las que nacieron en Hablar solo llegan con el consentimiento vigente (esa puerta lo comprueba). Lo marcado «para revisión» tampoco llega.
//  - Palabras clave: las habilidades del catálogo publicado con al menos UN respaldo confirmado y vigente. Sin nivel, sin confianza, sin justificación.
//    Las etiquetas ES/EN salen del catálogo (no hay traducción por IA). Una evidencia borrada o cambiada de versión ya no respalda nada.
//  - Lectura pura: no escribe nada (a diferencia de skillMap.getMap, que marca como procesadas las invalidaciones).
//  - El origen de cada línea es «talk» (nació en Hablar) o «map» (escrita en el Mapa): un dato booleano, nunca la cita.
const SkillAssessment = require('../SkillAssessment');
const EvidenceVersion = require('../EvidenceVersion');
const skillCatalog = require('./skillCatalog');
const { territoryLabels } = require('./skillTerritories');
const { getConfirmedEvidence } = require('./evidence');
const { overlap, nearlySame } = require('./resumeDocument');

const MAX_ACHIEVEMENTS = 20; // tope de logros por documento (las páginas máximas del PDF son el límite duro)

const textOf = (value) => (typeof value === 'string' ? value : value && typeof value === 'object' && typeof value.text === 'string' ? value.text : '');

// Los campos que dice la persona, en el orden en que se leen: situación, responsabilidad, acciones, meta, entrega y efecto observado (solo si lo declaró).
function storyOf(payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const lines = [
    textOf(p.situation), textOf(p.responsibility),
    ...(Array.isArray(p.actions) ? p.actions.map(textOf) : []),
    textOf(p.goal), textOf(p.delivered),
    p.observedEffect && p.observedEffect.known === true ? textOf(p.observedEffect.claim) : '',
  ].map((line) => line.trim()).filter(Boolean);
  // ES-530: las partes por separado (para armar viñetas de logro en el documento). `goal` no está: la meta nunca se presenta como logro.
  const parts = {
    actions: (Array.isArray(p.actions) ? p.actions.map(textOf) : []).map((line) => line.trim()).filter(Boolean),
    responsibility: textOf(p.responsibility).trim(),
    // Candidatos a viñeta de resultado, en orden: primero el efecto observado conocido, luego lo entregado. El documento usa el primero que pase la limpieza.
    results: [p.observedEffect && p.observedEffect.known === true ? textOf(p.observedEffect.claim).trim() : '', textOf(p.delivered).trim()].filter(Boolean),
  };
  return { title: textOf(p.title).trim(), lines, parts };
}

// ES-537 · Una misma situación es UN solo logro. Varias capacidades pueden haber salido del mismo episodio (cada una con su evidencia confirmada); en la hoja se ven como un logro,
// sin borrar ni reescribir nada guardado (lectura pura). Se junta DESPUÉS de aplicar lo que la persona dejó fuera (la selección es por ejemplo: cada clave e{id} sigue existiendo) y ANTE LA DUDA NO SE JUNTA.
// Mismo episodio = misma situación (casi idéntica) o situación muy parecida y dos o más viñetas ESPECÍFICAS iguales. Nunca: otras cifras, otros nombres propios (empleador, organización), viñetas genéricas cortas.
// Se queda el de menor id (su clave e{id} no cambia) y se le suman, en memoria, las acciones y resultados distintos de los demás.
const SIM_STRICT = 0.85; // situación casi idéntica (palabras con sentido en común / las de la más larga)
const SIM_LOOSE = 0.6; // situación muy parecida: solo junta si además comparten 2 o más viñetas específicas
const SPECIFIC_WORDS = 3; // una viñeta con menos palabras con sentido es genérica («Atendí clientes») y no prueba nada
const digits = (text) => [...new Set(String(text).match(/\d+(?:[.,]\d+)?/g) || [])].sort().join('|');
function properNouns(text) { // palabras en mayúscula que no abren frase: empleadores, organizaciones, lugares
  const out = new Set(); const tokens = String(text).split(/\s+/).filter(Boolean);
  tokens.forEach((raw, k) => {
    const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (k > 0 && /^\p{Lu}/u.test(word) && !/[.!?:]$/.test(tokens[k - 1])) out.add(word.toLowerCase());
  });
  return [...out].sort().join('|');
}
function sameEpisode(a, b) {
  const sa = a.situation; const sb = b.situation;
  if (!sa || !sb || digits(sa) !== digits(sb) || properNouns(sa) !== properNouns(sb)) return false;
  const { x, y, common } = overlap(sa, sb);
  if (Math.min(x.size, y.size) < 3) return false;
  if (nearlySame(sa, sb) || common / Math.max(x.size, y.size) >= SIM_STRICT) return true;
  if (common / Math.min(x.size, y.size) < SIM_LOOSE) return false;
  const lines = (s) => [...s.parts.actions, ...s.parts.results];
  const other = lines(b);
  const shared = lines(a).filter((line) => overlap(line, line).x.size >= SPECIFIC_WORDS && other.some((o) => nearlySame(line, o))).length;
  return shared >= 2;
}
function collapseEpisodes(stories) {
  const groups = [];
  for (const story of stories) {
    const group = groups.find((g) => g.every((member) => sameEpisode(member, story))); // con TODOS los del grupo: la cercanía no se encadena (A~B y B~C no juntan a A con C)
    if (group) group.push(story); else groups.push([story]);
  }
  return groups.map((group) => {
    const [head, ...rest] = group; // entran por id ascendente
    if (rest.length === 0) return head;
    const add = (key) => { const seen = [...head.parts[key]]; for (const r of rest) for (const line of r.parts[key]) if (!seen.some((k) => nearlySame(k, line))) seen.push(line); return seen; };
    return { ...head, parts: { ...head.parts, actions: add('actions'), results: add('results') }, mergedEvidenceIds: rest.map((r) => r.evidenceId) };
  });
}
/** Logros de la hoja: junta los de la misma situación (ya sin lo que la persona dejó fuera) y aplica el tope. -> { achievements, dropped } */
function groupAchievements(list) {
  const all = collapseEpisodes(list);
  return { achievements: all.slice(0, MAX_ACHIEVEMENTS), dropped: Math.max(0, all.length - MAX_ACHIEVEMENTS) };
}

/**
 * -> { achievements: [...], achievementsDropped: number, skills: [{ skillKey, labels: { es, en }, evidenceIds: number[] }] }
 * No lanza por falta de catálogo: sin catálogo publicado simplemente no hay palabras clave.
 */
async function readBackedSource(userId) {
  // Los respaldos vigentes se calculan con TODAS las evidencias confirmadas; el tope de logros se aplica después y lo que queda fuera se cuenta (no se pierde en silencio).
  const confirmed = await getConfirmedEvidence(userId, 'resume-delivery');
  if (confirmed.length === 0) return { achievements: [], achievementsDropped: 0, skills: [], territoryLabels: {} };
  const ids = confirmed.map((e) => e.evidenceId);
  const chatRows = await EvidenceVersion.findAll({ where: { UserId: userId, EvidenceId: ids, hasChatOrigin: true }, attributes: ['EvidenceId', 'version'] });
  const fromTalk = new Set(chatRows.map((r) => `${r.EvidenceId}:${r.version}`));
  const info = new Map(); // evidencia vigente -> { version, origin, title } (para la frase que respalda cada capacidad)
  const stories = []; const achievementsDropped = 0;
  for (const e of confirmed) {
    const story = storyOf(e.payload);
    if (!story.title) continue; // sin título no hay logro que mostrar
    info.set(e.evidenceId, { evidenceId: e.evidenceId, version: e.version, origin: fromTalk.has(`${e.evidenceId}:${e.version}`) ? 'talk' : 'map', title: story.title, responsibility: story.parts.responsibility, actions: story.parts.actions });
    stories.push({ evidenceId: e.evidenceId, version: e.version, origin: fromTalk.has(`${e.evidenceId}:${e.version}`) ? 'talk' : 'map', situation: textOf(e.payload && e.payload.situation).trim(), ...story });
  }
  // ES-537: aquí salen TODOS los ejemplos (una clave e{id} cada uno, para que la selección de la persona sea por ejemplo); juntar y el tope los aplica groupAchievements, ya sin lo excluido.
  const achievements = stories;

  const valid = new Set(confirmed.map((e) => `${e.evidenceId}:${e.version}`));
  const catalog = await skillCatalog.getPublished();
  const skills = [];
  const labels = territoryLabels();
  if (catalog) {
    const rows = await SkillAssessment.findAll({ where: { UserId: userId, status: 'current' }, attributes: ['skillKey', 'evidenceRefs', 'level', 'track'] });
    const byKey = new Map();
    for (const row of rows) {
      const def = catalog.skills.get(row.skillKey);
      if (!def || !def.labels || !def.labels.es || !def.labels.en) continue;
      const backing = (Array.isArray(row.evidenceRefs) ? row.evidenceRefs : []).filter((ref) => ref && valid.has(`${ref.evidenceId}:${ref.version}`)).map((ref) => ref.evidenceId);
      if (backing.length === 0) continue; // sin ningún respaldo confirmado y vigente no hay palabra clave
      const known = byKey.get(row.skillKey) || { skillKey: row.skillKey, labels: { es: def.labels.es, en: def.labels.en }, evidenceIds: [], territories: (Array.isArray(def.territories) ? def.territories : []).filter((id) => labels.has(id)) };
      known.evidenceIds = [...new Set([...known.evidenceIds, ...backing])].sort((a, b) => a - b);
      known.backers = known.evidenceIds.map((id) => info.get(id)).filter(Boolean); // quién respalda, en orden de id: de ahí sale la frase de «Qué puedo aportar»
      // ES-494: nivel SOLO para la pantalla de selección (nunca entra al documento): el de la revisión si existe; si no, el que la persona se puso.
      const tracks = { ...(known.levelByTrack || {}), [row.track]: Number(row.level) };
      known.levelByTrack = tracks;
      const lv = tracks.review !== undefined ? tracks.review : tracks.self;
      if (Number.isInteger(lv) && lv >= 1 && lv <= 4) known.level = lv;
      byKey.set(row.skillKey, known);
    }
    skills.push(...[...byKey.values()].sort((a, b) => a.skillKey.localeCompare(b.skillKey))); // acotadas por el catálogo: sin tope aparte
  }
  return { achievements, achievementsDropped, skills, territoryLabels: Object.fromEntries(labels) };
}

module.exports = { readBackedSource, storyOf, collapseEpisodes, groupAchievements, MAX_ACHIEVEMENTS };
