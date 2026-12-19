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
const { getConfirmedEvidence } = require('./evidence');

const MAX_ACHIEVEMENTS = 20; // tope de logros por documento (las páginas máximas del PDF son el límite duro)
const MAX_SKILLS = 40;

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
  return { title: textOf(p.title).trim(), lines };
}

/**
 * -> { achievements: [{ evidenceId, version, origin: 'talk' | 'map', title, lines: string[] }], skills: [{ skillKey, labels: { es, en }, evidenceIds: number[] }] }
 * No lanza por falta de catálogo: sin catálogo publicado simplemente no hay palabras clave.
 */
async function readBackedSource(userId) {
  const confirmed = (await getConfirmedEvidence(userId, 'resume-delivery')).slice(0, MAX_ACHIEVEMENTS * 2);
  if (confirmed.length === 0) return { achievements: [], skills: [] };
  const ids = confirmed.map((e) => e.evidenceId);
  const chatRows = await EvidenceVersion.findAll({ where: { UserId: userId, EvidenceId: ids, hasChatOrigin: true }, attributes: ['EvidenceId', 'version'] });
  const fromTalk = new Set(chatRows.map((r) => `${r.EvidenceId}:${r.version}`));
  const achievements = [];
  for (const e of confirmed) {
    const story = storyOf(e.payload);
    if (!story.title || achievements.length >= MAX_ACHIEVEMENTS) continue; // sin título no hay logro que mostrar
    achievements.push({ evidenceId: e.evidenceId, version: e.version, origin: fromTalk.has(`${e.evidenceId}:${e.version}`) ? 'talk' : 'map', ...story });
  }

  const valid = new Set(confirmed.map((e) => `${e.evidenceId}:${e.version}`));
  const catalog = await skillCatalog.getPublished();
  const skills = [];
  if (catalog) {
    const rows = await SkillAssessment.findAll({ where: { UserId: userId, status: 'current' }, attributes: ['skillKey', 'evidenceRefs'] });
    const byKey = new Map();
    for (const row of rows) {
      const def = catalog.skills.get(row.skillKey);
      if (!def || !def.labels || !def.labels.es || !def.labels.en) continue;
      const backing = (Array.isArray(row.evidenceRefs) ? row.evidenceRefs : []).filter((ref) => ref && valid.has(`${ref.evidenceId}:${ref.version}`)).map((ref) => ref.evidenceId);
      if (backing.length === 0) continue; // sin ningún respaldo confirmado y vigente no hay palabra clave
      const known = byKey.get(row.skillKey) || { skillKey: row.skillKey, labels: { es: def.labels.es, en: def.labels.en }, evidenceIds: [] };
      known.evidenceIds = [...new Set([...known.evidenceIds, ...backing])].sort((a, b) => a - b);
      byKey.set(row.skillKey, known);
    }
    skills.push(...[...byKey.values()].sort((a, b) => a.skillKey.localeCompare(b.skillKey)).slice(0, MAX_SKILLS));
  }
  return { achievements, skills };
}

module.exports = { readBackedSource, storyOf, MAX_ACHIEVEMENTS, MAX_SKILLS };
