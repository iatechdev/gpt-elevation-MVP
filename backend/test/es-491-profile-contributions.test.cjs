// ES-491 · Entrega v2 (servidor, sin IA): Perfil profesional (frase fija), «Qué puedo aportar» (tarjetas) y competencias por categoría (territorios del Mapa).
// Modelo puro + PDF real releído con pdfjs. La prueba con Postgres y HTTP reales está en integration/es-489-postgres.cjs (casos ES-491).
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildDocument, profileSentence } = require('../utils/resumeDocument');
const { territoryLabels } = require('../utils/skillTerritories');
const { renderResumePdf } = require('../utils/resumeDeliveryPdf');
const { extractResumeText } = require('../utils/resumePdf');
const T = require('../utils/resumeTranslation');

const F = (id, kind, value) => ({ id, kind, origin: 'resume', status: 'confirmed', value });
const exp = F(1, 'experience', { role: 'Auxiliar administrativa', organization: 'Logística Andina S.A.S.', startYear: 2022, endYear: null, isCurrent: true });
const backer = (evidenceId, title, origin = 'map') => ({ evidenceId, version: 1, origin, title, responsibility: `Responsabilidad propia ${evidenceId}` }); // ES-537: el texto de la tarjeta sale de la responsabilidad, no del título
const key = (skillKey, es, en, territories = [], backers = []) => ({ skillKey, labels: { es, en }, evidenceIds: backers.map((b) => b.evidenceId), territories, backers });
const NAMES = { dir: { es: 'Dirección & Liderazgo', en: 'Leadership & Management' }, com: { es: 'Comunicación Ejecutiva', en: 'Executive Communication' } };
const backing = (skills) => ({ achievements: [], achievementsDropped: 0, skills, territoryLabels: NAMES });
const sec = (m, k) => (m.sections.find((s) => s.key === k) || { blocks: [] }).blocks;

test('los nombres de los territorios salen del archivo compartido, ES y EN, en su orden', () => {
  const labels = territoryLabels();
  assert.deepEqual([...labels.keys()], ['dir', 'con', 'com', 'ing', 'inn']);
  for (const v of labels.values()) assert.ok(v.es && v.en);
});

test('perfil: frase fija en ES y EN con el cargo más reciente, su organización, los años y hasta 3 capacidades con respaldo; sin nivel ni cifras inventadas', () => {
  const skills = ['a', 'b', 'c', 'd'].map((k, i) => key(k, `Cap ${i + 1}`, `Skill ${i + 1}`, [], [backer(i + 1, `Logro ${i + 1}`)]));
  const es = buildDocument({ lang: 'es', name: 'Ana', facts: [exp], backing: backing(skills) });
  assert.equal(sec(es, 'profile')[0].text, 'Auxiliar administrativa con experiencia en Logística Andina S.A.S. (2022 – Actual). Capacidades: Cap 1, Cap 2, Cap 3.');
  assert.equal(es.sections[0].key, 'profile');
  assert.equal(es.sections[0].heading, 'Perfil profesional');
  assert.deepEqual(es.profile, { proposed: sec(es, 'profile')[0].text, edited: false });
  const en = buildDocument({ lang: 'en', name: 'Ana', facts: [exp], backing: backing(skills) });
  assert.equal(sec(en, 'profile')[0].text, 'Auxiliar administrativa with experience at Logística Andina S.A.S. (2022 – Present). Skills: Skill 1, Skill 2, Skill 3.');
  assert.equal(profileSentence('es', { role: 'Cargo', organization: '', years: '', skills: [] }), 'Cargo.');
});

test('perfil: lo que la persona edita es suyo (se limpia y reemplaza la frase), y se puede dejar fuera; sin experiencia no hay perfil', () => {
  const b = backing([key('a', 'Cap', 'Skill', [], [backer(1, 'Logro')])]);
  const edited = buildDocument({ lang: 'es', name: 'Ana', facts: [exp], backing: b, options: { profile: { text: '  Mi perfil ‮ con​ mis palabras.  ' } } });
  assert.equal(sec(edited, 'profile')[0].text, 'Mi perfil con mis palabras.');
  assert.deepEqual(sec(edited, 'profile')[0].sources.map((s) => s.skillKey), [undefined]); // solo la experiencia
  assert.equal(edited.profile.edited, true);
  assert.equal(buildDocument({ lang: 'es', name: 'Ana', facts: [exp], backing: b, options: { profile: { include: false } } }).sections.some((s) => s.key === 'profile'), false);
  assert.equal(buildDocument({ lang: 'es', name: 'Ana', facts: [F(2, 'skill', { name: 'Excel' })], backing: b }).sections.some((s) => s.key === 'profile'), false);
  assert.equal(buildDocument({ lang: 'es', name: 'Ana', facts: [exp] }).sections.some((s) => s.key === 'profile'), false); // sin modo enriquecido nada cambia
});

test('«Qué puedo aportar»: hasta 6 tarjetas, cada una con su capacidad y una frase de la persona (título de su evidencia); sin nivel; se puede dejar fuera', () => {
  const skills = Array.from({ length: 8 }, (_, i) => key(`k${i}`, `Cap ${i}`, `Skill ${i}`, [], [backer(10 + i, `Frase ${i}`, i === 0 ? 'talk' : 'map')]));
  skills.push(key('sin_frase', 'Sin frase', 'No phrase', [], []));
  const m = buildDocument({ lang: 'es', name: 'Ana', facts: [exp], backing: backing(skills) });
  const cards = sec(m, 'contribution');
  assert.equal(cards.length, 6);
  assert.deepEqual([cards[0].kind, cards[0].title, cards[0].text], ['card', 'Cap 0', 'Responsabilidad propia 10']);
  assert.deepEqual(cards[0].sources, [{ skillKey: 'k0', origin: 'map' }, { evidenceId: 10, version: 1, origin: 'talk' }]);
  assert.equal(m.counts.contributions, 6);
  assert.equal(m.sections.at(-1).key, 'contribution');
  assert.equal(JSON.stringify(cards).includes('level'), false);
  const off = buildDocument({ lang: 'es', name: 'Ana', facts: [exp], backing: backing(skills), options: { contributions: { include: false } } });
  assert.deepEqual([off.sections.some((s) => s.key === 'contribution'), off.counts.contributions], [false, 0]);
});

test('competencias por categoría: un bloque por territorio con su nombre en el idioma pedido; las sin territorio van en «Otras»; sin territorios, un solo bloque como antes', () => {
  const skills = [key('a', 'Comunicación', 'Communication', ['com']), key('b', 'Liderazgo', 'Leadership', ['com', 'dir']), key('c', 'Orden', 'Order', [])];
  const m = buildDocument({ lang: 'es', name: 'Ana', facts: [F(2, 'skill', { name: 'Excel' })], backing: backing(skills) });
  const blocks = sec(m, 'skill');
  assert.deepEqual(blocks.map((b) => [b.heading, b.text]), [[undefined, 'Excel'], ['Dirección & Liderazgo', 'Liderazgo'], ['Comunicación Ejecutiva', 'Comunicación'], ['Otras competencias', 'Orden']]);
  assert.deepEqual(sec(buildDocument({ lang: 'en', name: 'Ana', facts: [F(2, 'skill', { name: 'Excel' })], backing: backing(skills) }), 'skill').map((b) => b.heading), [undefined, 'Leadership & Management', 'Executive Communication', 'Other skills']);
  const flat = buildDocument({ lang: 'es', name: 'Ana', facts: [F(2, 'skill', { name: 'Excel' })], backing: { ...backing(skills), territoryLabels: {} } });
  assert.deepEqual(sec(flat, 'skill').map((b) => [b.heading, b.text]), [[undefined, 'Excel'], [undefined, 'Comunicación · Liderazgo · Orden']]);
});

test('la traducción revisada actualiza el perfil generado y las frases de las tarjetas, pero no el perfil que la persona escribió', () => {
  const skills = [key('a', 'Comunicación', 'Communication', [], [backer(7, 'Armé un calendario')])];
  const withStory = { ...backing(skills), achievements: [{ evidenceId: 7, version: 1, origin: 'map', title: 'Armé un calendario', lines: ['Nadie olvidaba'] }] };
  const gen = buildDocument({ lang: 'en', name: 'Ana', facts: [exp], backing: withStory });
  const items = T.collectItems(gen);
  const id = (needle) => items.find((i) => i.text.includes(needle)).id;
  const out = T.applyTexts(gen, new Map([[id('Auxiliar'), 'Administrative assistant'], [id('calendario'), 'I built a calendar'], [T.cardId(sec(gen, 'contribution')[0]), 'I built a calendar']]));
  assert.equal(sec(out, 'profile')[0].text, 'Administrative assistant with experience at Logística Andina S.A.S. (2022 – Present). Skills: Communication.');
  assert.equal(sec(out, 'contribution')[0].text, 'I built a calendar');
  const mine = buildDocument({ lang: 'en', name: 'Ana', facts: [exp], backing: withStory, options: { profile: { text: 'Texto mío' } } });
  assert.equal(sec(T.applyTexts(mine, new Map([[id('Auxiliar'), 'Administrative assistant']])), 'profile')[0].text, 'Texto mío');
});

test('PDF real: perfil primero, competencias con su categoría y «Qué puedo aportar» al final, todo como texto', async () => {
  const skills = [key('a', 'Comunicación', 'Communication', ['com'], [backer(7, 'Armé un calendario')]), key('b', 'Orden', 'Order', [], [backer(8, 'Ordené el archivo')])];
  const m = buildDocument({ lang: 'es', name: 'Ana', facts: [exp, F(2, 'skill', { name: 'Excel' })], backing: backing(skills) });
  const text = (await extractResumeText(await renderResumePdf(m, ''))).text;
  const at = (needle) => { const i = text.indexOf(needle); assert.ok(i >= 0, needle); return i; };
  assert.ok(at('Perfil profesional') < at('Experiencia profesional') && at('Experiencia profesional') < at('Competencias clave') && at('Competencias clave') < at('Qué puedo aportar'));
  assert.ok(at('Comunicación Ejecutiva: Comunicación') > at('Competencias clave') && at('Otras competencias: Orden') > at('Comunicación Ejecutiva: Comunicación'));
  assert.ok(at('Responsabilidad propia 7') > at('Qué puedo aportar') && at('Responsabilidad propia 8') > at('Responsabilidad propia 7'));
  assert.equal(/[\u0000□�]/.test(text), false);
});
