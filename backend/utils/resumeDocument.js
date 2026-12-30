// ES-471 · Hoja de vida enriquecida: MODELO DEL DOCUMENTO (puro, sin base de datos ni PDF).
// Es lo único que leen la vista previa y el escritor de PDF. Reglas (contrato aprobado en ES-471, comentario 13272):
//  - Solo entran datos `confirmed`/`corrected` sin `needsReview` (los filtra quien llama con getConfirmedFacts). Todo lo demás es imposible de dibujar: no llega a este módulo.
//  - TODO bloque de texto lleva los ids de los datos de origen (`sources`). Un bloque sin origen confirmado NO se crea: el constructor lanza (trazabilidad por construcción).
//  - Orden y años son deterministas; el modelo de IA no interviene y no se calcula ninguna cifra («años de experiencia»).
//  - Los textos de la persona salen tal como los confirmó (solo limpieza de caracteres invisibles); solo cambian los encabezados fijos según el idioma. Nada se traduce solo.
//  - El contacto (ciudad, correo, teléfono, enlace) no sale de los hechos: lo escribe la persona al generar, se valida aquí y NO se guarda ni se registra.
const { normalizeText, stripInvisible } = require('./promptSafety');
const { stripUnsupported } = require('./resumeGlyphs');

class DeliveryError extends Error {
  constructor(status, code, es, en) { super(`${es} / ${en}`); this.status = status; this.code = code; }
}

const LANGS = ['es', 'en'];
const isLang = (value) => LANGS.includes(value);

// Encabezados y palabras fijas: viven en código, no en datos.
const LABELS = {
  es: {
    title: 'Hoja de vida', objective: 'Objetivo profesional', roleTerms: 'Términos del cargo', present: 'Actual', until: 'hasta', otherSkills: 'Otras competencias',
    sections: { profile: 'Perfil profesional', experience: 'Experiencia profesional', education: 'Formación', certification: 'Certificaciones', skill: 'Competencias clave', language: 'Idiomas', achievement: 'Logros', contribution: 'Qué puedo aportar' },
  },
  en: {
    title: 'Résumé', objective: 'Professional objective', roleTerms: 'Target-role keywords', present: 'Present', until: 'until', otherSkills: 'Other skills',
    sections: { profile: 'Professional profile', experience: 'Professional experience', education: 'Education', certification: 'Certifications', skill: 'Key skills', language: 'Languages', achievement: 'Key achievements', contribution: 'What I can contribute' },
  },
};
const SECTION_ORDER = ['experience', 'education', 'certification', 'skill', 'language', 'achievement'];

const baseClean = (value, max = 600) => {
  const text = stripInvisible(normalizeText(String(value ?? ''))).replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max).trim() : text;
};
const clean = baseClean;

// ── Años ────────────────────────────────────────────────────────────────────────────────────────────────────
function yearsLabel(lang, { startYear = null, endYear = null, isCurrent = false } = {}) {
  const l = LABELS[lang];
  if (startYear !== null && isCurrent) return `${startYear} – ${l.present}`;
  if (startYear !== null && endYear !== null) return startYear === endYear ? `${startYear}` : `${startYear} – ${endYear}`;
  if (startYear !== null) return `${startYear}`;
  if (endYear !== null) return `${l.until} ${endYear}`;
  return '';
}

// ── Orden: más reciente primero; lo que no tiene años va al final en su orden de creación (id) ─────────────────────
const num = (value) => (Number.isInteger(value) ? value : null);
const byId = (a, b) => a.id - b.id;
function compareExperience(a, b) {
  const av = a.value; const bv = b.value;
  if (av.isCurrent !== bv.isCurrent) return av.isCurrent ? -1 : 1;
  const ae = num(av.endYear); const be = num(bv.endYear);
  if (ae !== be) { if (ae === null) return 1; if (be === null) return -1; return be - ae; }
  const as = num(av.startYear); const bs = num(bv.startYear);
  if (as !== bs) { if (as === null) return 1; if (bs === null) return -1; return bs - as; }
  return byId(a, b);
}
function compareEducation(a, b) {
  const ay = num(a.value.year); const by = num(b.value.year);
  if (ay !== by) { if (ay === null) return 1; if (by === null) return -1; return by - ay; }
  return byId(a, b);
}

const source = (fact) => ({ factId: fact.id, origin: fact.origin });

// ES-491 · «Perfil profesional»: frase FIJA (ninguna IA la escribe) con el cargo más reciente, su organización y hasta tres capacidades con respaldo.
function profileSentence(lang, { role, organization, years, skills }) {
  const where = organization ? (lang === 'es' ? ` con experiencia en ${organization}` : ` with experience at ${organization}`) : '';
  const when = years ? ` (${years})` : '';
  const backed = skills && skills.length ? (lang === 'es' ? ` Capacidades: ${skills.join(', ')}.` : ` Skills: ${skills.join(', ')}.`) : '';
  return `${role}${where}${when}.${backed}`;
}
// ES-520 · El PDF no repite ideas ni mezcla personas gramaticales. Es lectura de lo que la persona ya confirmó: no se reescribe ni se inventa nada, solo se OMITE.
//  - Una línea de un logro que repite (casi) al título o a una línea anterior se omite (≥ 75 % de las palabras con sentido de la más corta, comparadas por raíz).
//  - El PDF habla en primera persona (es una hoja de vida): una línea que empieza con una marca CIERTA de tercera persona («Se …», «Ella …», «La persona …», pretérito en -ó, «She/He/The person …») se omite y se cuenta.
const STOP = new Set(['de', 'la', 'el', 'los', 'las', 'un', 'una', 'y', 'o', 'en', 'a', 'con', 'por', 'para', 'del', 'al', 'que', 'se', 'lo', 'su', 'sus', 'the', 'an', 'and', 'of', 'to', 'in', 'for', 'with', 'my', 'mi', 'mis', 'i', 'yo']);
const words = (text) => String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((w) => (w.length > 1 || /\d/.test(w)) && !STOP.has(w));
const stem = (w) => { const s = w.length > 3 ? w.replace(/s$/, '') : w; return s.length > 5 ? s.slice(0, 5) : s; }; // «renegocié»/«renegociación», «pago»/«pagos»: la misma idea
const numbersIn = (text) => [...new Set(String(text).match(/\d+(?:[.,]\d+)?/g) || [])].sort().join('|');
// Misma idea = mismas cifras Y (con ≥ 3 palabras con sentido en la más corta) casi las mismas palabras; con 1–2 palabras solo si son idénticas (no se descarta nada por parecerse a un título corto).
// `covered`: cuánto de la línea `a` está dentro de `b` (para comparar con el título: la línea solo sobra si NO aporta detalle).
function overlap(a, b) {
  const x = new Set(words(a).map(stem)); const y = new Set(words(b).map(stem));
  let common = 0; for (const w of x) if (y.has(w)) common += 1;
  return { x, y, common };
}
function nearlySame(a, b) {
  if (numbersIn(a) !== numbersIn(b)) return false;
  const { x, y, common } = overlap(a, b);
  if (x.size === 0 || y.size === 0) return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  if (Math.min(x.size, y.size) < 3) return x.size === y.size && common === x.size;
  // La corta debe estar CONTENIDA en la larga (o casi idénticas): «equipos de cómputo» y «equipos médicos» comparten palabras pero ninguna contiene a la otra.
  return common === Math.min(x.size, y.size) || common / Math.max(x.size, y.size) >= 0.9;
}
// La línea repite al título solo si el título tiene ≥ 3 palabras con sentido y la línea no añade nada (casi todas sus palabras están en el título) ni cambia las cifras.
function repeatsTitle(title, line) {
  if (String(title).trim().toLowerCase() === String(line).trim().toLowerCase()) return true; // idéntica al título: sobra siempre
  if (numbersIn(title) !== numbersIn(line)) return false;
  const { x: t, y: l, common } = overlap(title, line);
  return t.size >= 3 && l.size > 0 && common / l.size >= 0.75;
}
const FIRST_PERSON = /(?:^|[^\p{L}])(?:mi|mis|yo|me|nos|nuestro|nuestra|i|my|me|we|our)(?![\p{L}])|[\p{L}]+(?:[éí]|amos|emos|imos|use|uve|uje)(?![\p{L}])|(?:^|[^\p{L}])(?:fui|hice|dije|pude|tuve|puse|supe|quise|vine|traje)(?![\p{L}])/iu;
function isThirdPerson(line) {
  const t = String(line).trim();
  if (/^(?:ella|she|he|they)(?![\p{L}])/iu.test(t)) return true;
  // «Se …», «Su …», «Her/His/Their …» pueden ser un resultado PROPIO («Se redujeron los errores con mi lista de verificación»): solo cuentan como tercera persona si la línea no trae mi/yo/verbo en primera.
  if (/^(?:se|su|sus|her|his|their)(?![\p{L}])/iu.test(t)) return !FIRST_PERSON.test(t);
  if (/^(?:la\s+(?:persona|usuaria|candidata)|el\s+(?:usuario|candidato)|the\s+(?:person|user|candidate))(?![\p{L}])/iu.test(t)) return true;
  const first = (t.match(/^\p{L}+/u) || [''])[0].toLowerCase();
  return first.length > 3 && first.endsWith('ó'); // pretérito de tercera: «renegoció» (el de primera, «renegocié», no entra)
}
function tidyLines(title, lines) {
  const kept = []; let omittedPerson = 0;
  for (const line of lines) {
    if (isThirdPerson(line)) { omittedPerson += 1; continue; }
    if (repeatsTitle(title, line)) continue;
    const i = kept.findIndex((k) => nearlySame(k, line));
    if (i >= 0) { if (line.length > kept[i].length) kept[i] = line; continue; } // si repiten, se conserva la más larga (la que trae el detalle)
    kept.push(line);
  }
  return { kept, omittedPerson };
}
// ES-530: viñetas de logro. Texto confirmado por la persona, sin reescribir; nunca se corta una frase a la mitad (se quitan frases completas del final; una sola frase larga se deja entera).
const BULLET_SOFT_MAX = 320;
function wholeSentences(text, max = BULLET_SOFT_MAX) {
  if (text.length <= max) return text;
  const sentences = text.split(/(?<=[.!?…])\s+/);
  let out = '';
  for (const sentence of sentences) {
    const next = out ? `${out} ${sentence}` : sentence;
    if (next.length > max) break;
    out = next;
  }
  return out || sentences[0];
}
const MAX_ACTION_BULLETS = 2;
/** Viñetas de un logro: las acciones (máx. 2; si no hay, lo que le tocaba) y UNA de resultado solo si la persona lo dijo. Sin resultado, queda cualitativo. */
function achievementBullets(a, clean) {
  const parts = a.parts;
  if (!parts) return (a.lines || []).map((line) => clean(line, 400)).filter(Boolean);
  const done = (parts.actions.length ? parts.actions.slice(0, MAX_ACTION_BULLETS) : (parts.responsibility ? [parts.responsibility] : [])).map((line) => wholeSentences(clean(line, 1000))).filter(Boolean);
  // ES-530 (QA M1): el resultado es el primer candidato (efecto observado conocido, luego lo entregado) que sobrevive a la limpieza: no en 3.ª persona, no repite el título ni una acción. Ninguno válido = queda cualitativo (nada inventado).
  const title = clean(a.title, 160);
  const result = (parts.results || []).map((line) => wholeSentences(clean(line, 1000))).find((line) => line && !isThirdPerson(line) && !repeatsTitle(title, line) && !done.some((d) => nearlySame(d, line)));
  return result ? [...done, result] : done;
}
const MAX_CONTRIBUTIONS = 6;
const PROFILE_TEXT_MAX = 600; // igual a PROFILE_MAX de resumeDelivery (que rechaza con 400 lo que pase de aquí)
const MAX_PROFILE_SKILLS = 3;

/**
 * facts: lo que devuelve getConfirmedFacts YA filtrado (confirmado/corregido, sin needsReview): [{ id, kind, origin, status, value }].
 * Devuelve { lang, header: { name, headline }, sections: [{ key, heading, blocks }], counts: { confirmed } }.
 * Cada bloque: { kind: 'entry' | 'inline' | 'bullet', ..., sources: [{ factId, origin }] }.
 */
function buildDocument({ lang, name, facts, backing = null, options = {}, terms = null }) {
  if (!isLang(lang)) throw new DeliveryError(400, 'invalid_language', 'Idioma inválido.', 'Invalid language.');
  const l = LABELS[lang];
  // Lo que la fuente no dibuja se quita del texto y se cuenta (se avisa en la vista previa); un bloque que se queda sin texto se descarta.
  let omitted = 0;
  const clean = (value, max) => { const r = stripUnsupported(baseClean(value, max)); omitted += r.omitted; return r.text; };
  const usable = (Array.isArray(facts) ? facts : []).filter((f) => f && f.status !== 'suggested' && f.status !== 'removed' && !f.needsReview && ['confirmed', 'corrected'].includes(f.status));
  const of = (kind, predicate = () => true) => usable.filter((f) => f.kind === kind && predicate(f.value));

  const sections = [];
  const add = (key, blocks) => { if (blocks.length > 0) sections.push({ key, heading: l.sections[key], blocks }); };

  const experiences = of('experience').sort(compareExperience);
  // ES-554: las líneas confirmadas de cada experiencia (lo que la hoja decía bajo su cargo) salen bajo ese cargo. Una línea cuya experiencia no está confirmada no sale en ninguna parte.
  const lineFacts = of('achievement', (v) => Number.isInteger(v.experienceId)).sort(byId);
  const linesOf = (experienceId) => lineFacts.filter((f) => f.value.experienceId === experienceId).map((f) => ({ text: clean(f.value.text, 300), sources: [source(f)] })).filter((line) => line.text);
  add('experience', experiences.map((f) => {
    const lines = linesOf(f.id);
    return { kind: 'entry', emphasis: true, title: clean(f.value.role, 120), detail: clean(f.value.organization, 120), dates: yearsLabel(lang, f.value), ...(lines.length ? { lines } : {}), sources: [source(f), ...lines.flatMap((line) => line.sources)] };
  }));
  add('education', of('education', (v) => v.kind === 'education').sort(compareEducation).map((f) => ({
    kind: 'entry', emphasis: true, title: clean(f.value.title, 160), detail: clean(f.value.institution, 120), dates: yearsLabel(lang, { startYear: num(f.value.year) }), sources: [source(f)],
  })));
  add('certification', of('education', (v) => v.kind === 'certification').sort(compareEducation).map((f) => ({
    kind: 'entry', emphasis: false, title: clean(f.value.title, 160), detail: clean(f.value.institution, 120), dates: yearsLabel(lang, { startYear: num(f.value.year) }), sources: [source(f)],
  })));
  const skills = of('skill').sort(byId);
  add('skill', skills.length ? [{ kind: 'inline', text: skills.map((f) => clean(f.value.name, 60)).filter(Boolean).join(' · '), sources: skills.map(source) }] : []);
  const languages = of('language').sort(byId);
  add('language', languages.length ? [{ kind: 'inline', text: languages.map((f) => { const name = clean(f.value.name, 40); const level = clean(f.value.level, 40); return name && level ? `${name} (${level})` : name; }).filter(Boolean).join(' · '), sources: languages.map(source) }] : []);
  add('achievement', of('achievement', (v) => !v.experienceId).sort(byId).map((f) => ({ kind: 'bullet', text: clean(f.value.text, 500), sources: [source(f)] })));

  // ES-489 (solo si quien llama pasa `backing`, ya leído con utils/resumeBacking): logros confirmados con su origen y palabras clave con respaldo.
  // Los orígenes son `{ evidenceId, version, origin: 'talk' | 'map' }` y `{ skillKey, origin: 'map' }`: nunca la cita del chat.
  const stories = []; const keywords = [];
  if (backing) {
    for (const a of backing.achievements || []) {
      const title = clean(a.title, 160);
      if (!title) continue;
      const tidy = tidyLines(title, achievementBullets(a, clean));
      stories.push({ kind: 'story', title, lines: tidy.kept.slice(0, a.parts ? 3 : 8), sources: [{ evidenceId: a.evidenceId, version: a.version, origin: a.origin === 'talk' ? 'talk' : 'map' }] });
    }
    const own = new Set(skills.map((f) => clean(f.value.name, 60).toLowerCase()));
    for (const k of backing.skills || []) {
      const label = clean(k.labels && k.labels[lang], 60);
      if (!label || own.has(label.toLowerCase())) continue;
      keywords.push({ label, skillKey: k.skillKey, territories: Array.isArray(k.territories) ? k.territories : [], backers: Array.isArray(k.backers) ? k.backers : [] });
    }
    if (stories.length) { const section = sections.find((s) => s.key === 'achievement'); if (section) section.blocks.push(...stories); else add('achievement', stories); }
    if (keywords.length) {
      // ES-491: competencias por categoría = territorios del Mapa (nombres ES/EN del archivo compartido). Sin territorio conocido, un solo bloque sin encabezado (como en ES-489);
      // si algunas sí lo tienen, las demás van en «Otras habilidades». Regla (ES-491): una habilidad sale UNA sola vez, en su territorio principal = el primero según el orden fijo de shared/skill-territories.json (no el orden en que la habilidad lista sus territorios).
      const names = backing.territoryLabels || {};
      const groups = new Map();
      for (const k of keywords) {
        const id = Object.keys(names).find((t) => k.territories.includes(t)) ?? null;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(k);
      }
      const known = Object.keys(names).filter((id) => groups.has(id));
      const order = known.length ? [...known, ...(groups.has(null) ? [null] : [])] : [null];
      const blocks = order.map((id) => {
        const list = groups.get(id);
        const block = { kind: 'inline', text: list.map((k) => k.label).join(' · '), sources: list.map((k) => ({ skillKey: k.skillKey, origin: 'map' })) };
        if (known.length) block.heading = id === null ? l.otherSkills : clean(names[id][lang], 60);
        return block;
      });
      const section = sections.find((s) => s.key === 'skill'); if (section) section.blocks.push(...blocks); else add('skill', blocks);
    }
  }

  // ES-544 · «Términos del cargo»: solo lo que la persona marcó (ya validado y resuelto en el servidor por utils/deliveryTerms). Una sola vez: no repite lo que ya sale como habilidad o palabra clave.
  let objective = null; const allowedTerms = new Set();
  if (terms) {
    if (terms.objective && clean(terms.objective.text, 120)) { objective = { label: l.objective, text: clean(terms.objective.text, 120), sources: [{ term: 'role', origin: terms.objective.source }] }; allowedTerms.add('role'); }
    const have = new Set([...skills.map((f) => clean(f.value.name, 60).toLowerCase()), ...keywords.map((k) => k.label.toLowerCase())]);
    const picked = (terms.items || []).filter((t) => t && t.ref && clean(t.label, 60) && !have.has(clean(t.label, 60).toLowerCase()));
    if (picked.length) {
      const block = { kind: 'inline', heading: l.roleTerms, text: picked.map((t) => clean(t.label, 60)).join(' · '), sources: picked.map((t) => ({ term: String(t.ref), origin: t.source === 'catalog' ? 'catalog' : 'person' })) };
      for (const t of picked) allowedTerms.add(String(t.ref));
      const section = sections.find((s) => s.key === 'skill');
      if (section) section.blocks.push(block);
      else { const at = sections.findIndex((s) => ['language', 'achievement'].includes(s.key)); sections.splice(at < 0 ? sections.length : at, 0, { key: 'skill', heading: l.sections.skill, blocks: [block] }); }
    }
  }

  // ES-491 · «Qué puedo aportar» (hasta 6 tarjetas): una capacidad con respaldo y una frase de la persona (el título de la evidencia que la respalda). Sin nivel.
  const cards = [];
  const allowedBackers = new Set();
  const wantContributions = Boolean(backing) && !(options.contributions && options.contributions.include === false);
  if (wantContributions) {
    // ES-520: una frase de respaldo sale UNA sola vez. Si varias capacidades se respaldan en el mismo logro (o en uno casi igual), comparten tarjeta («A · B») en vez de repetir la frase bajo cada una.
    // ES-537: el texto de la tarjeta NO repite lo que ya sale en «Logros»: es la responsabilidad de la persona en esa evidencia o, si no sirve, su primera acción que no esté ya en un logro;
    // si nada es distinto, la tarjeta lleva solo la capacidad (texto vacío). Nada se reescribe ni se inventa: es su propio texto.
    const shownTitles = stories.map((s) => s.title);
    const shown = stories.flatMap((s) => s.lines);
    const titleOf = new Map(); // tarjeta -> título de su evidencia (solo para juntar tarjetas de una frase casi igual)
    const cardText = (backer, others) => {
      for (const raw of [backer.responsibility, ...(Array.isArray(backer.actions) ? backer.actions : [])]) {
        const line = wholeSentences(clean(raw, 1000));
        if (!line || isThirdPerson(line)) continue;
        if (shownTitles.some((t) => repeatsTitle(t, line)) || shown.some((s) => nearlySame(s, line)) || others.some((o) => o && nearlySame(o, line))) continue;
        return line;
      }
      return '';
    };
    for (const k of keywords) {
      const backer = k.backers.find((x) => clean(x.title, 160));
      if (!backer) continue;
      const backerTitle = clean(backer.title, 160);
      const same = cards.find((c) => c.sources[1].evidenceId === backer.evidenceId || nearlySame(titleOf.get(c), backerTitle));
      if (same) { same.title = `${same.title} · ${k.label}`; same.sources.push({ skillKey: k.skillKey, origin: 'map' }); continue; }
      if (cards.length >= MAX_CONTRIBUTIONS) continue;
      const text = cardText(backer, cards.map((c) => c.text));
      const card = { kind: 'card', title: k.label, text, sources: [{ skillKey: k.skillKey, origin: 'map' }, { evidenceId: backer.evidenceId, version: backer.version, origin: backer.origin === 'talk' ? 'talk' : 'map' }] };
      cards.push(card); titleOf.set(card, backerTitle);
      allowedBackers.add(backer.evidenceId);
    }
    if (cards.length) sections.push({ key: 'contribution', heading: l.sections.contribution, blocks: cards });
  }

  // ES-491 · «Perfil profesional»: frase fija con el cargo más reciente y las primeras capacidades con respaldo; si la persona la edita, el texto es suyo.
  let profile = null;
  const wantProfile = Boolean(backing) && !(options.profile && options.profile.include === false);
  const latest = experiences.find((f) => clean(f.value.role, 120));
  // ES-554: el resumen de la hoja subida, confirmado o corregido por la persona (el más reciente), se usa en lugar de la frase fija.
  const summaryFact = of('summary').sort(byId).filter((f) => clean(f.value.text, PROFILE_TEXT_MAX)).pop() ?? null;
  if (wantProfile && (latest || summaryFact)) {
    const parts = latest ? { role: clean(latest.value.role, 120), organization: clean(latest.value.organization, 120), years: yearsLabel(lang, latest.value), skills: keywords.slice(0, MAX_PROFILE_SKILLS).map((k) => k.label) } : null;
    const summaryText = summaryFact ? clean(summaryFact.value.text, PROFILE_TEXT_MAX) : '';
    const proposed = summaryText || profileSentence(lang, parts);
    const mine = options.profile && typeof options.profile.text === 'string' ? clean(options.profile.text, PROFILE_TEXT_MAX) : '';
    const text = mine || proposed;
    const usedSkills = mine || summaryText ? [] : keywords.slice(0, MAX_PROFILE_SKILLS);
    profile = { proposed, edited: Boolean(mine) };
    const fromSummary = !mine && Boolean(summaryText);
    const block = { kind: 'inline', text, generated: !mine && !fromSummary, ...(fromSummary ? { fromSummary: true } : {}), ...(parts ? { parts } : {}), sources: [...(fromSummary ? [source(summaryFact)] : []), ...(latest ? [source(latest)] : []), ...usedSkills.map((k) => ({ skillKey: k.skillKey, origin: 'map' }))] };
    sections.unshift({ key: 'profile', heading: l.sections.profile, blocks: [block] });
  }

  // Trazabilidad por construcción: ningún bloque sin origen confirmado, ni con un origen que no esté en el conjunto usable.
  const allowed = new Set(usable.map((f) => f.id));
  const allowedEvidence = new Set([...stories.map((b) => b.sources[0].evidenceId), ...allowedBackers]);
  const allowedSkills = new Set(keywords.map((k) => k.skillKey));
  const traced = (s) => (s.term !== undefined ? allowedTerms.has(s.term) : s.factId !== undefined ? allowed.has(s.factId) : s.evidenceId !== undefined ? allowedEvidence.has(s.evidenceId) : allowedSkills.has(s.skillKey));
  for (const section of sections) {
    for (const block of section.blocks) {
      const textOf = block.kind === 'entry' ? `${block.title}${block.detail}` : block.kind === 'story' || block.kind === 'card' ? block.title : block.text;
      if (!textOf) { block.empty = true; continue; }
      if (!Array.isArray(block.sources) || block.sources.length === 0 || !block.sources.every(traced)) {
        throw new Error('El documento tiene un texto sin origen confirmado.');
      }
    }
    section.blocks = section.blocks.filter((block) => !block.empty);
  }
  const kept = sections.filter((s) => s.blocks.length > 0);

  const current = experiences.find((f) => clean(f.value.role, 120));
  const headline = current ? { text: clean(current.value.role, 120), sources: [source(current)] } : null;
  return { lang, header: { name: clean(name, 120), headline, ...(objective ? { objective } : {}) }, sections: kept, counts: backing ? { confirmed: usable.length, achievements: stories.length, achievementsOmitted: Math.max(0, Number(backing.achievementsDropped) || 0), skills: keywords.length, contributions: cards.length } : { confirmed: usable.length }, omitted, profile };
}

// ── Contacto (lo escribe la persona al generar; entrada NO confiable; no se guarda) ────────────────────────────────
const CONTACT_KEYS = ['city', 'email', 'phone', 'link'];
const bad = () => new DeliveryError(422, 'invalid_contact', 'Revisa los datos de contacto.', 'Check the contact details.');
const CITY = /^[\p{L}\p{M}][\p{L}\p{M} .,'’()-]{0,79}$/u;
const EMAIL = /^[^\s@<>"'`\\]{1,64}@[^\s@<>"'`\\]{1,120}\.[^\s@<>"'`\\]{2,24}$/;
const PHONE = /^\+?[0-9 ()\-.]{6,30}$/;

function normalizeContact(input) {
  if (input === undefined || input === null) return null;
  if (typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some((k) => !CONTACT_KEYS.includes(k))) throw bad();
  const out = {};
  for (const key of CONTACT_KEYS) {
    const raw = input[key];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== 'string' || raw.length > 400) throw bad();
    const text = clean(raw, 400);
    if (stripUnsupported(text).omitted > 0) throw bad();
    if (!text) continue;
    if (key === 'city') { if (!CITY.test(text)) throw bad(); out.city = text; }
    else if (key === 'email') { if (text.length > 160 || !EMAIL.test(text)) throw bad(); out.email = text; }
    else if (key === 'phone') { if (!PHONE.test(text) || text.replace(/\D/g, '').length < 6 || text.replace(/\D/g, '').length > 15) throw bad(); out.phone = text; }
    else {
      let url; try { url = new URL(text.includes('://') ? text : `https://${text}`); } catch { throw bad(); }
      if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.') || text.length > 200 || /\s/.test(text)) throw bad();
      out.link = `${url.hostname}${url.pathname === '/' ? '' : url.pathname}${url.search}`.slice(0, 200);
    }
  }
  return Object.keys(out).length ? out : null;
}
const contactLine = (contact) => (contact ? [contact.city, contact.email, contact.phone, contact.link].filter(Boolean).join(' · ') : '');

module.exports = { overlap, nearlySame, wholeSentences, achievementBullets, DeliveryError, LANGS, LABELS, SECTION_ORDER, profileSentence, isLang, yearsLabel, buildDocument, normalizeContact, contactLine, clean };
