// ES-544 · cargo que busca la persona y términos del cargo que ella marcó (reglas puras + PDF real; sin IA, sin base de datos).
const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { buildDocument } = require('../utils/resumeDocument');
const T = require('../utils/deliveryTerms');
const { renderResumePdf } = require('../utils/resumeDeliveryPdf');
const { extractResumeText } = require('../utils/resumePdf');

const F = (id, kind, value) => ({ id, kind, origin: 'resume', status: 'confirmed', value });
const exp = F(1, 'experience', { role: 'Auxiliar administrativa', organization: 'Logística Andina', startYear: 2022, isCurrent: true });
const catalog = {
  getOccupation: async (id) => (id === 'occ-1' ? { occupation: { title: { es: 'Analista de datos', en: 'Data analyst' } }, competencies: [
    { id: 'c-1', label: { es: 'Análisis de datos', en: 'Data analysis' } }, { id: 'c-2', label: { es: 'Pensamiento crítico', en: null } }] } : null),
};
const directions = (title) => ({ readDirections: async () => ({ chosen: title ? { id: 'd1', title } : null }) });
const deps = (title) => ({ catalog, directions: directions(title) });
const errCode = (fn) => { try { fn(); } catch (e) { return e.code || e.status; } return null; };

test('parseTerms: forma estricta, sin recortar en silencio, sin repetidos, sin nada = null', () => {
  assert.equal(T.parseTerms(null), null); assert.equal(T.parseTerms({ role: null, items: [] }), null);
  const ok = T.parseTerms({ role: { kind: 'own', text: '  Analista   de datos ‮ ' }, items: [{ kind: 'own', text: 'Power BI' }, { kind: 'own', text: 'power bi' }, { kind: 'catalog', occupationId: 'occ-1', competencyId: 'c-1' }] });
  assert.deepEqual(ok, { role: { kind: 'own', text: 'Analista de datos' }, items: [{ kind: 'own', text: 'Power BI' }, { kind: 'catalog', occupationId: 'occ-1', competencyId: 'c-1' }] });
  for (const bad of [[], 'x', { role: null }, { role: null, items: [], extra: 1 }, { role: { kind: 'direction', title: 'x' }, items: [] }, { role: { kind: 'catalog', occupationId: '../x' }, items: [] },
    { role: null, items: [{ kind: 'own' }] }, { role: null, items: [{ kind: 'catalog', occupationId: 'o', competencyId: 'c', label: 'Hack' }] }, { role: { kind: 'own', text: '   ' }, items: [] }, { role: null, items: [{ kind: 'other' }] }]) {
    assert.equal(errCode(() => T.parseTerms(bad)), 'invalid_request', JSON.stringify(bad));
  }
  assert.equal(errCode(() => T.parseTerms({ role: { kind: 'own', text: 'x'.repeat(81) }, items: [] })), 'term_too_long');
  assert.equal(errCode(() => T.parseTerms({ role: null, items: [{ kind: 'own', text: 'x'.repeat(61) }] })), 'term_too_long');
  assert.equal(errCode(() => T.parseTerms({ role: null, items: Array.from({ length: 11 }, (_, i) => ({ kind: 'own', text: `t${i}` })) })), 'invalid_request'); // máx. 10 propios
});

test('cifrado: lo guardado no es texto legible y vuelve igual; lo ilegible no se arrastra', () => {
  const terms = { role: { kind: 'own', text: 'Analista' }, items: [{ kind: 'own', text: 'Power BI' }] };
  const sealed = T.seal(terms);
  assert.equal(sealed.includes('Power BI'), false); assert.deepEqual(T.unseal(sealed), terms);
  assert.equal(T.unseal('basura'), null); assert.equal(T.unseal(null), null); assert.equal(T.seal(null), null);
});

test('resolveTerms: el servidor pone las etiquetas (idioma del PDF); lo inexistente o sin etiqueta en ese idioma no entra; la dirección sale de la sesión', async () => {
  const saved = { role: { kind: 'catalog', occupationId: 'occ-1' }, items: [{ kind: 'catalog', occupationId: 'occ-1', competencyId: 'c-1' }, { kind: 'catalog', occupationId: 'occ-1', competencyId: 'c-2' }, { kind: 'catalog', occupationId: 'occ-1', competencyId: 'c-9' }, { kind: 'catalog', occupationId: 'otro', competencyId: 'c-1' }, { kind: 'own', text: 'Power BI' }] };
  const es = await T.resolveTerms(7, 'es', saved, deps(null));
  assert.deepEqual([es.objective.text, es.objective.source, es.items.map((i) => i.label)], ['Analista de datos', 'catalog', ['Análisis de datos', 'Pensamiento crítico', 'Power BI']]);
  const en = await T.resolveTerms(7, 'en', saved, deps(null));
  assert.deepEqual([en.objective.text, en.items.map((i) => i.label)], ['Data analyst', ['Data analysis', 'Power BI']]); // c-2 no tiene etiqueta en inglés
  const dir = await T.resolveTerms(7, 'es', { role: { kind: 'direction' }, items: [] }, deps('Gestión de proyectos'));
  assert.deepEqual([dir.objective.text, dir.objective.source], ['Gestión de proyectos', 'direction']);
  assert.equal((await T.resolveTerms(7, 'es', { role: { kind: 'direction' }, items: [] }, deps(null))).objective, null); // ya no hay dirección elegida
  assert.deepEqual(await T.resolveTerms(7, 'es', null, deps(null)), { objective: null, items: [] });
  const boom = { catalog: { getOccupation: async () => { throw new Error('sin tabla'); } }, directions: directions(null) };
  assert.deepEqual((await T.resolveTerms(7, 'es', saved, boom)).items.map((i) => i.label), ['Power BI']); // catálogo no disponible: lo propio sigue
});

test('documento: objetivo bajo el nombre y un bloque «Términos del cargo» dentro de la sección de competencias; sin términos = igual que antes', async () => {
  const base = buildDocument({ lang: 'es', name: 'Ana', facts: [exp, F(2, 'skill', { name: 'Excel' })] });
  assert.equal(base.header.objective, undefined);
  const terms = await T.resolveTerms(7, 'es', { role: { kind: 'own', text: 'Analista de datos' }, items: [{ kind: 'own', text: 'Power BI' }, { kind: 'own', text: 'excel' }, { kind: 'catalog', occupationId: 'occ-1', competencyId: 'c-1' }] }, deps(null));
  const m = buildDocument({ lang: 'es', name: 'Ana', facts: [exp, F(2, 'skill', { name: 'Excel' })], terms });
  assert.deepEqual([m.header.objective.label, m.header.objective.text], ['Objetivo profesional', 'Analista de datos']);
  const skill = m.sections.find((s) => s.key === 'skill');
  const block = skill.blocks.at(-1);
  assert.deepEqual([block.heading, block.text], ['Términos del cargo', 'Power BI · Análisis de datos']); // «excel» ya está en la hoja
  assert.deepEqual(block.sources.map((s) => s.origin), ['person', 'catalog']);
  assert.deepEqual(m.sections.map((s) => s.key), base.sections.map((s) => s.key)); // mismas secciones
  const only = buildDocument({ lang: 'en', name: 'Ana', facts: [exp, F(3, 'language', { name: 'English', level: 'B2' })], terms: await T.resolveTerms(7, 'en', { role: null, items: [{ kind: 'own', text: 'SQL' }] }, deps(null)) });
  assert.deepEqual(only.sections.map((s) => s.key), ['experience', 'skill', 'language']); // la sección nace en su lugar
  assert.equal(only.header.objective, undefined);
});

test('PDF real: «Objetivo profesional» bajo el nombre y los términos como texto seleccionable, ES y EN', async () => {
  for (const lang of ['es', 'en']) {
    const terms = await T.resolveTerms(7, lang, { role: { kind: 'catalog', occupationId: 'occ-1' }, items: [{ kind: 'catalog', occupationId: 'occ-1', competencyId: 'c-1' }, { kind: 'own', text: 'Power BI' }] }, deps(null));
    const m = buildDocument({ lang, name: 'Ana', facts: [exp], terms });
    const text = (await extractResumeText(await renderResumePdf(m, ''))).text;
    const objective = lang === 'es' ? 'Objetivo profesional: Analista de datos' : 'Professional objective: Data analyst';
    assert.ok(text.includes(objective), text);
    assert.ok(text.includes(lang === 'es' ? 'Términos del cargo: Análisis de datos · Power BI' : 'Target-role keywords: Data analysis · Power BI'), text);
    assert.ok(text.indexOf('Ana') < text.indexOf(objective) && text.indexOf(objective) < text.indexOf(lang === 'es' ? 'Experiencia profesional' : 'Professional experience'));
  }
});
