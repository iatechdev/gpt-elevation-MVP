// ES-554 · «Entra vs. sale»: lo que la persona confirmó de su hoja (líneas por experiencia y resumen) sale en la hoja generada, ES y EN, con PDF real y traducción. Sin IA, sin base de datos.
const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { buildDocument } = require('../utils/resumeDocument');
const { buildSuggestions } = require('../utils/resumeAnalysis');
const T = require('../utils/resumeTranslation');
const { renderResumePdf } = require('../utils/resumeDeliveryPdf');
const { extractResumeText } = require('../utils/resumePdf');
const { applyExclusions, buildSelection } = require('../utils/resumeSelection');

const F = (id, kind, value, status = 'confirmed') => ({ id, kind, origin: 'resume', status, value });
const ES = {
  jobs: [F(1, 'experience', { role: 'Support Lead', organization: 'Acme', startYear: 2020, endYear: 2023, isCurrent: false }), F(2, 'experience', { role: 'Agente de soporte', organization: 'Beta', startYear: 2018, endYear: 2020, isCurrent: false })],
  lines: [F(3, 'achievement', { text: 'Lideré un equipo de 5 personas', experienceId: 1 }), F(4, 'achievement', { text: 'Reduje 30 % el tiempo de primera respuesta', experienceId: 1 }), F(5, 'achievement', { text: 'Atendí clientes por chat', experienceId: 2 })],
};
const EN = {
  jobs: [F(1, 'experience', { role: 'Support Lead', organization: 'Acme', startYear: 2020, endYear: 2023, isCurrent: false }), F(2, 'experience', { role: 'Support Agent', organization: 'Beta', startYear: 2018, endYear: 2020, isCurrent: false })],
  lines: [F(3, 'achievement', { text: 'Led a team of 5 people', experienceId: 1 }), F(4, 'achievement', { text: 'Cut first-response time by 30 %', experienceId: 1 }), F(5, 'achievement', { text: 'Handled customers over chat', experienceId: 2 })],
};
const pdfText = async (model) => (await extractResumeText(await renderResumePdf(model, ''))).text;
const entry = (model, role) => model.sections.find((s) => s.key === 'experience').blocks.find((b) => b.title === role);

for (const [lang, data] of [['es', ES], ['en', EN]]) {
  test(`entra vs. sale (${lang}): cada línea confirmada sale bajo su cargo, en la vista previa y en el PDF, y ninguna se pierde ni se cruza`, async () => {
    const model = buildDocument({ lang, name: 'Ana', facts: [...data.jobs, ...data.lines] });
    assert.deepEqual(entry(model, 'Support Lead').lines.map((l) => l.text), [data.lines[0].value.text, data.lines[1].value.text]);
    assert.deepEqual(entry(model, data.jobs[1].value.role).lines.map((l) => l.text), [data.lines[2].value.text]);
    assert.equal(model.sections.some((s) => s.key === 'achievement'), false, 'una línea ligada no aparece también en «Logros»');
    const text = await pdfText(model); const at = (needle) => { const i = text.indexOf(needle); assert.ok(i >= 0, needle); return i; };
    const [a, b, c] = data.lines.map((f) => at(f.value.text));
    assert.ok(at('Support Lead') < a && a < b && b < at(data.jobs[1].value.role) && at(data.jobs[1].value.role) < c, 'cada línea bajo su cargo y en orden');
    assert.equal(/[\u0000□�]/.test(text), false);
  });
}

test('lo no confirmado no entra: sugerida, quitada o con la experiencia sin confirmar o quitada; tampoco sale suelta en «Logros»', () => {
  const lines = [...ES.lines, F(6, 'achievement', { text: 'Línea por revisar', experienceId: 1 }, 'suggested'), F(7, 'achievement', { text: 'Línea quitada', experienceId: 1 }, 'removed')];
  let model = buildDocument({ lang: 'es', name: 'Ana', facts: [...ES.jobs, ...lines].filter((f) => f.status === 'confirmed') });
  assert.equal(JSON.stringify(model).includes('por revisar') || JSON.stringify(model).includes('quitada'), false);
  // la experiencia 1 se quita: sus líneas no salen en ninguna parte (ni sueltas en «Logros»)
  model = buildDocument({ lang: 'es', name: 'Ana', facts: [ES.jobs[1], ...ES.lines] });
  const all = JSON.stringify(model);
  assert.equal(all.includes('Lideré un equipo'), false); assert.equal(all.includes('Reduje 30'), false); assert.ok(all.includes('Atendí clientes por chat'));
  assert.equal(model.sections.some((s) => s.key === 'achievement'), false);
  // un logro suelto de la persona (sin experiencia) sigue en «Logros»
  model = buildDocument({ lang: 'es', name: 'Ana', facts: [...ES.jobs, ...ES.lines, F(9, 'achievement', { text: 'Premio interno de servicio' })] });
  assert.deepEqual(model.sections.find((s) => s.key === 'achievement').blocks.map((b) => b.text), ['Premio interno de servicio']);
  // excluir la experiencia en la pantalla de Entrega también retira sus líneas
  const { usable } = applyExclusions({ usable: [...ES.jobs, ...ES.lines], backing: null }, new Set(['f1']));
  assert.equal(JSON.stringify(buildDocument({ lang: 'es', name: 'Ana', facts: usable })).includes('Lideré un equipo'), false);
  const sel = buildSelection({ lang: 'es', usable: [...ES.jobs, ...ES.lines], backing: null, exclude: new Set() });
  assert.ok(sel.facts.filter((f) => f.section === 'achievement').length === 0 && sel.facts.filter((f) => f.section === 'experience').length === 5, 'las líneas se listan con su experiencia, no en Logros');
});

test('el resumen confirmado reemplaza la frase fija; sin resumen, la frase fija sigue; el perfil editado por la persona manda', () => {
  const backing = { achievements: [], achievementsDropped: 0, skills: [], territoryLabels: {} };
  const summary = F(8, 'summary', { text: 'Analista de soporte con 5 años liderando equipos pequeños.' });
  let model = buildDocument({ lang: 'es', name: 'Ana', facts: [...ES.jobs, summary], backing });
  const profile = model.sections.find((s) => s.key === 'profile').blocks[0];
  assert.equal(profile.text, 'Analista de soporte con 5 años liderando equipos pequeños.'); assert.equal(profile.fromSummary, true); assert.equal(profile.generated, false);
  assert.equal(profile.sources[0].factId, 8);
  model = buildDocument({ lang: 'es', name: 'Ana', facts: ES.jobs, backing });
  assert.equal(model.sections.find((s) => s.key === 'profile').blocks[0].generated, true);
  model = buildDocument({ lang: 'es', name: 'Ana', facts: [...ES.jobs, summary], backing, options: { profile: { include: true, text: 'Mi texto' } } });
  assert.equal(model.sections.find((s) => s.key === 'profile').blocks[0].text, 'Mi texto');
  model = buildDocument({ lang: 'es', name: 'Ana', facts: [...ES.jobs, F(8, 'summary', { text: 'Resumen sin confirmar' }, 'suggested')], backing }); // lo no confirmado ni se usa
  assert.equal(model.sections.find((s) => s.key === 'profile').blocks[0].generated, true);
});

test('traducción: las líneas y el resumen viajan con su id de dato y se aplican de vuelta; lo que no vuelve queda en su idioma', () => {
  const backing = { achievements: [], achievementsDropped: 0, skills: [], territoryLabels: {} };
  const summary = F(8, 'summary', { text: 'Analista de soporte con 5 años liderando equipos pequeños.' });
  const model = buildDocument({ lang: 'es', name: 'Ana', facts: [...ES.jobs, ...ES.lines, summary], backing });
  const items = T.collectItems(model); const ids = items.map((i) => i.id);
  for (const id of ['f3t', 'f4t', 'f5t', 'f8t']) assert.ok(ids.includes(id), id);
  const texts = new Map([['f3t', 'Led a team of 5 people'], ['f8t', 'Support analyst with 5 years leading small teams.']]);
  const out = T.applyTexts(model, texts);
  assert.equal(entry(out, 'Support Lead').lines[0].text, 'Led a team of 5 people');
  assert.equal(entry(out, 'Support Lead').lines[1].text, ES.lines[1].value.text, 'lo que no se tradujo queda como estaba');
  assert.equal(out.sections.find((s) => s.key === 'profile').blocks[0].text, 'Support analyst with 5 years leading small teams.');
  assert.equal(entry(model, 'Support Lead').lines[0].text, ES.lines[0].value.text, 'el original no se toca');
  const sample = T.validateTranslation({ items: items.map((i) => ({ id: i.id, text: i.id === 'f4t' ? 'Cut first-response time by 31 %' : i.text })) }, items);
  assert.equal(sample, null, 'una cifra cambiada descarta toda la respuesta');
});

test('el análisis: las líneas se verifican literales, dentro del tramo de su cargo, sin contacto, sin duplicar el cargo; viñeta partida en dos líneas se une; el resumen es literal', () => {
  const doc = ['Ana Pérez', 'ana@example.test', 'Perfil', 'Analista de soporte con 5 años liderando equipos pequeños.', 'Experiencia', 'Support Lead - Acme 2020 - 2023', '• Lideré un equipo de 5 personas', '• Reduje 30 % el tiempo de primera', 'respuesta', '• Escríbeme a ana@example.test para más', 'Agente de soporte - Beta 2018 - 2020', '• Atendí clientes por chat'].join('\n');
  const parsed = { summary: 'Analista de soporte con 5 años liderando equipos pequeños.', experience: [
    { role: 'Support Lead', organization: 'Acme', startYear: 2020, endYear: 2023, isCurrent: false, lines: ['• Lideré un equipo de 5 personas', 'Reduje 30 % el tiempo de primera respuesta', 'Duplicaba ventas (inventado)', 'Escríbeme a ana@example.test para más', 'Atendí clientes por chat', 'Support Lead', 'Lideré un equipo de 5 personas'] },
    { role: 'Agente de soporte', organization: 'Beta', startYear: 2018, endYear: 2020, isCurrent: false, lines: ['Atendí clientes por chat', 'Lideré un equipo de 5 personas'] }] };
  const { details, suggestions } = buildSuggestions(parsed, doc, 1);
  assert.deepEqual(details.experience.map((e) => e.lines), [['Lideré un equipo de 5 personas', 'Reduje 30 % el tiempo de primera respuesta'], ['Atendí clientes por chat']]);
  assert.equal(details.summary, 'Analista de soporte con 5 años liderando equipos pequeños.');
  assert.equal(JSON.stringify(suggestions).includes('Lideré'), false, 'la respuesta de siempre (contexto v2) no lleva las líneas');
  assert.equal(buildSuggestions({ ...parsed, summary: 'Un resumen que la hoja nunca dijo.' }, doc, 1).details.summary, null);
});

// ── ES-555 · competencias e idiomas se traducen (una entrada por lista), sin perder ni inventar entradas
test('ES-555: competencias e idiomas viajan como una lista cada una, se validan por número de entradas y se aplican de vuelta; el resto de la hoja no cambia', () => {
  const facts = [...ES.jobs, F(10, 'skill', { name: 'Excel avanzado' }), F(11, 'skill', { name: 'Planeación de rutas' }), F(12, 'language', { name: 'Español', level: 'nativo' }), F(13, 'language', { name: 'Inglés', level: 'B2' })];
  const model = buildDocument({ lang: 'en', name: 'Ana', facts });
  const items = T.collectItems(model);
  const skills = items.find((i) => i.id === 'f10L0'); const langs = items.find((i) => i.id === 'f12L0');
  assert.equal(skills.text, 'Excel avanzado · Planeación de rutas');
  assert.equal(langs.text, 'Español (nativo) · Inglés (B2)');
  const sent = T.prepare(items);
  const reply = (over) => ({ items: sent.map((i) => ({ id: i.id, text: over[i.id] ?? i.text })) });
  const ok = T.validateTranslation(reply({ f10L0: 'Advanced Excel · Route planning', f12L0: 'Spanish (native) · English (B2)' }), sent);
  assert.ok(ok, 'una traducción con el mismo número de entradas y las mismas cifras pasa');
  assert.equal(T.validateTranslation(reply({ f10L0: 'Advanced Excel' }), sent), null, 'una competencia perdida descarta la respuesta');
  assert.equal(T.validateTranslation(reply({ f10L0: 'Advanced Excel · Route planning · Leadership' }), sent), null, 'una competencia inventada descarta la respuesta');
  const out = T.applyTexts(model, ok);
  assert.equal(out.sections.find((s) => s.key === 'skill').blocks[0].text, 'Advanced Excel · Route planning');
  assert.equal(out.sections.find((s) => s.key === 'language').blocks[0].text, 'Spanish (native) · English (B2)');
  assert.deepEqual(out.sections.find((s) => s.key === 'experience'), model.sections.find((s) => s.key === 'experience'));
  const edited = new Map([['f10L0', 'Advanced Excel']]);
  assert.equal(T.applyTexts(model, edited).sections.find((s) => s.key === 'skill').blocks[0].text, 'Advanced Excel', 'QA2-555-A2: lo que la persona revisó se aplica tal cual, aunque cambie el número de entradas (sale en vista previa y PDF)');
  assert.equal(JSON.stringify(model).includes('Advanced'), false, 'la copia no muta el original');
});

test('QA2-555-A1: una lista larga (más de 1000 caracteres) se parte en tramos de entradas completas y la traducción no da error', () => {
  const names = Array.from({ length: 40 }, (_, k) => `Competencia número ${String(k).padStart(2, '0')} de planeación logística`);
  const facts = [...ES.jobs, ...names.map((name, k) => F(100 + k, 'skill', { name }))];
  const model = buildDocument({ lang: 'en', name: 'Ana', facts });
  const items = T.collectItems(model).filter((i) => T.isListId(i.id));
  assert.ok(items.length >= 2, 'varios tramos');
  assert.ok(items.every((i) => i.text.length <= 600), 'cada tramo cabe en el tope por ítem');
  assert.equal(items.map((i) => i.text).join(' · '), model.sections.find((s) => s.key === 'skill').blocks[0].text, 'los tramos son la lista completa, sin perder ni repetir entradas');
  const sent = T.prepare(items);
  const ok = T.validateTranslation({ items: sent.map((i) => ({ id: i.id, text: i.text.replace(/Competencia número/g, 'Skill number').replace(/de planeación logística/g, 'of logistics planning') })) }, sent);
  assert.ok(ok);
  const out = T.applyTexts(model, ok).sections.find((s) => s.key === 'skill').blocks[0].text;
  assert.equal(out.split(' · ').length, 40);
  assert.ok(out.startsWith('Skill number 00 of logistics planning') && !out.includes('Competencia'));
});
