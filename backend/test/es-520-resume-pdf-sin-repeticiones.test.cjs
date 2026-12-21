// ES-520 · El PDF de la hoja de vida no repite ideas ni mezcla personas gramaticales. Modelo puro + PDF real releído. Sin base de datos ni IA.
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildDocument } = require('../utils/resumeDocument');
const { renderResumePdf } = require('../utils/resumeDeliveryPdf');
const { extractResumeText } = require('../utils/resumePdf');

const F = (id, kind, value) => ({ id, kind, origin: 'resume', status: 'confirmed', value });
const exp = F(1, 'experience', { role: 'Auxiliar administrativa', organization: 'Logística Andina S.A.S.', startYear: 2022, endYear: null, isCurrent: true });
const story = (evidenceId, title, lines) => ({ evidenceId, version: 1, origin: 'talk', title, lines });
const backer = (evidenceId, title) => ({ evidenceId, version: 1, origin: 'talk', title });
const key = (skillKey, es, en, backers) => ({ skillKey, labels: { es, en }, evidenceIds: backers.map((b) => b.evidenceId), territories: [], backers });
const NAMES = {};
const build = (lang, achievements, skills) => buildDocument({ lang, name: 'Ana', facts: [exp], backing: { achievements, achievementsDropped: 0, skills, territoryLabels: NAMES } });
const sec = (m, k) => (m.sections.find((s) => s.key === k) || { blocks: [] }).blocks;

test('líneas de un logro: se omite la que repite el título o a otra línea (casi igual); lo distinto se conserva y nada se reescribe', () => {
  const lines = ['Renegocié los plazos de pago con los proveedores', 'Renegocié los plazos de pagos con proveedores', 'Ordené los contratos por vencimiento', 'Entregué el calendario de pagos al equipo'];
  const m = build('es', [story(1, 'Renegociación de plazos de pago con proveedores', lines)], []);
  const [s] = sec(m, 'achievement');
  assert.deepEqual(s.lines, ['Ordené los contratos por vencimiento', 'Entregué el calendario de pagos al equipo']);
  for (const l of s.lines) assert.ok(lines.includes(l)); // solo subconjunto: no se inventa ni se reescribe
});

test('una sola persona: primera. Las líneas con marca cierta de tercera persona se omiten (ES y EN); «Renegocié»/«I renegotiated» se quedan', () => {
  const es = build('es', [story(1, 'Cierre contable', ['Se aseguraba de que los reportes salieran a tiempo', 'Renegocié los plazos con tres proveedores', 'Ella coordinó al equipo', 'Organizó la entrega semanal', 'La persona revisó los soportes', 'Reviso cada factura antes de pagar'])], []);
  assert.deepEqual(sec(es, 'achievement')[0].lines, ['Renegocié los plazos con tres proveedores', 'Reviso cada factura antes de pagar']);
  const en = build('en', [story(1, 'Month-end close', ['She made sure the reports went out on time', 'I renegotiated the terms with three suppliers', 'The person reviewed the support files', 'They coordinated the team', 'I check every invoice before paying'])], []);
  assert.deepEqual(sec(en, 'achievement')[0].lines, ['I renegotiated the terms with three suppliers', 'I check every invoice before paying']);
});

test('«Qué puedo aportar»: la misma frase de respaldo sale una sola vez; las capacidades que la comparten van juntas en una tarjeta', () => {
  const a = backer(7, 'Renegociación de plazos de pago');
  const skills = [key('k1', 'Negociación', 'Negotiation', [a]), key('k2', 'Gestión de proveedores', 'Supplier management', [a]), key('k3', 'Orden documental', 'Documentation', [backer(8, 'Archivo de contratos por vencimiento')])];
  const m = build('es', [], skills);
  const cards = sec(m, 'contribution');
  assert.equal(cards.length, 2);
  assert.deepEqual([cards[0].title, cards[0].text], ['Negociación · Gestión de proveedores', 'Renegociación de plazos de pago']);
  assert.deepEqual([cards[1].title, cards[1].text], ['Orden documental', 'Archivo de contratos por vencimiento']);
  assert.equal(new Set(cards.map((c) => c.text)).size, cards.length);
  assert.equal(m.counts.contributions, 2);
  assert.equal(JSON.stringify(m).includes('level'), false);
});

test('PDF real ES y EN: cada idea aparece una sola vez como texto y no queda ninguna marca de tercera persona', async () => {
  for (const lang of ['es', 'en']) {
    const es = lang === 'es';
    const title = es ? 'Cierre mensual de pagos' : 'Monthly payment close';
    const lines = es ? ['Se aseguraba de cumplir las fechas', 'Renegocié los plazos de pago con proveedores', 'Renegocié los plazos de pagos con los proveedores', 'Ordené los contratos por vencimiento'] : ['She made sure the dates were met', 'I renegotiated payment terms with suppliers', 'I renegotiated the payment terms with the suppliers', 'I sorted contracts by due date'];
    const a = backer(7, title);
    const skills = es ? [key('k1', 'Negociación', 'x', [a]), key('k2', 'Proveedores', 'x', [a])] : [key('k1', 'x', 'Negotiation', [a]), key('k2', 'x', 'Suppliers', [a])];
    const model = build(lang, [story(7, title, lines)], skills);
    const text = (await extractResumeText(await renderResumePdf(model, ''))).text;
    const count = (re) => (text.match(re) || []).length;
    assert.equal(count(es ? /Renegocié los plazos/g : /I renegotiated/g), 1, text);
    assert.equal(count(es ? /Cierre mensual de pagos/g : /Monthly payment close/g), 2, 'una vez en Logros y una en Qué puedo aportar (tarjeta única)');
    assert.equal(/Se aseguraba|She made sure/.test(text), false);
  }
});
