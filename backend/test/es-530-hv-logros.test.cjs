// ES-530 (PRD v2 HU-08): la hoja de vida final convierte cada logro en 1–3 viñetas concisas con lo que la persona confirmó; nunca inventa un resultado ni presenta la meta como logro.
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildDocument, wholeSentences, achievementBullets } = require('../utils/resumeDocument');
const { storyOf } = require('../utils/resumeBacking');
const { GUIDED_PROMPT } = require('../utils/guidedTalk');

const fact = { id: 1, kind: 'experience', origin: 'person', status: 'confirmed', value: { role: 'Analista', organization: 'Acme', startYear: 2020, endYear: 2022, isCurrent: false } };
const evidenceOf = (payload, id = 5) => ({ evidenceId: id, version: 1, origin: 'talk', ...storyOf(payload) });
const docWith = (...achievements) => buildDocument({ lang: 'es', name: 'Ana', facts: [fact], backing: { achievements, skills: [] } });
const storiesOf = (doc) => doc.sections.find((s) => s.key === 'achievement').blocks.filter((b) => b.kind === 'story');

test('storyOf separa acciones, responsabilidad y resultado; la meta no es parte del logro', () => {
  const { parts } = storyOf({ title: 'Cierre', goal: 'Cerrar en 3 días', responsibility: { text: 'Coordiné el cierre' }, actions: [{ text: 'Armé el calendario' }], delivered: { text: 'Cerramos en 4 días' } });
  assert.deepEqual(parts, { actions: ['Armé el calendario'], responsibility: 'Coordiné el cierre', results: ['Cerramos en 4 días'] });
  assert.ok(!JSON.stringify(parts).includes('3 días'));
});

test('un logro = título + 1–3 viñetas: máximo 2 acciones y el resultado solo si la persona lo dijo', () => {
  const full = evidenceOf({ title: 'Cierre mensual', actions: [{ text: 'Armé el calendario.' }, { text: 'Revisé las conciliaciones.' }, { text: 'Una tercera acción.' }], delivered: { text: 'Cerramos un día antes.' } });
  const [story] = storiesOf(docWith(full));
  assert.deepEqual(story.lines, ['Armé el calendario.', 'Revisé las conciliaciones.', 'Cerramos un día antes.']);
  const noResult = evidenceOf({ title: 'Cierre mensual', goal: 'Mejorar el cierre', actions: [{ text: 'Armé el calendario.' }] }, 6);
  const [q] = storiesOf(docWith(noResult));
  assert.deepEqual(q.lines, ['Armé el calendario.']); // cualitativo: no se inventa un resultado ni se usa la meta
  assert.ok(!JSON.stringify(q).includes('Mejorar el cierre'));
});

test('sin acciones usa lo que le tocaba; el efecto observado entra solo si está declarado', () => {
  const a = evidenceOf({ title: 'Capacitación', responsibility: { text: 'Me tocó capacitar al equipo.' }, observedEffect: { known: true, claim: { text: 'El equipo usó la herramienta.' } } });
  assert.deepEqual(storiesOf(docWith(a))[0].lines, ['Me tocó capacitar al equipo.', 'El equipo usó la herramienta.']);
  const unknown = evidenceOf({ title: 'Capacitación', responsibility: { text: 'Me tocó capacitar al equipo.' }, observedEffect: { known: false } }, 7);
  assert.deepEqual(storiesOf(docWith(unknown))[0].lines, ['Me tocó capacitar al equipo.']);
});

test('las viñetas nunca cortan una frase a la mitad', () => {
  const long = `${'Primera frase completa del logro. '.repeat(6)}Última frase que ya no cabe porque el texto es muy largo y sigue y sigue y sigue.`;
  const out = wholeSentences(long);
  assert.ok(out.length <= 320 && out.endsWith('.'));
  assert.ok(long.startsWith(out));
  const single = `Una sola frase larguísima ${'sin punto intermedio '.repeat(30)}que termina aquí.`;
  assert.equal(wholeSentences(single), single); // no se corta: se deja entera
  const bullets = achievementBullets({ parts: { actions: [long], responsibility: '', results: [] } }, (v) => v);
  assert.ok(bullets[0].endsWith('.'));
});

test('el documento no transcribe el chat: sin evidencias solo hay datos confirmados', () => {
  const doc = buildDocument({ lang: 'es', name: 'Ana', facts: [fact], backing: { achievements: [], skills: [] } });
  assert.ok(!doc.sections.some((s) => s.key === 'achievement'));
});

test('«Hablar» guía situación, tarea, acciones y resultado sin sugerir resultados ni nombrar el método', () => {
  assert.match(GUIDED_PROMPT, /the task/);
  assert.match(GUIDED_PROMPT, /ask about the result only if they have not said it/);
  assert.match(GUIDED_PROMPT, /do not insist, do not suggest one/);
  assert.match(GUIDED_PROMPT, /ONE QUESTION RULE/); // sigue una sola pregunta por turno
  assert.match(GUIDED_PROMPT, /NO EXAMPLES AND NO OPTIONS/);
});

test('countPages cuenta las páginas del PDF: pocas viñetas = 1; muchos logros = más de 2; con 6 logros por defecto cabe', async () => {
  const { countPages } = require('../utils/resumeDeliveryPdf');
  const mk = (n) => Array.from({ length: n }, (_, i) => evidenceOf({ title: `Logro ${i + 1}`, actions: [{ text: 'Coordiné el trabajo del área durante todo el trimestre con revisiones semanales y seguimiento de pendientes con cada persona del equipo.' }, { text: 'Documenté el proceso paso a paso para que otra persona pudiera repetirlo sin mi ayuda y sin perder tiempo en dudas.' }], delivered: { text: 'El equipo adoptó el proceso y lo siguió usando después.' } }, 100 + i));
  assert.equal(await countPages(docWith(...mk(1))), 1);
  assert.ok((await countPages(docWith(...mk(6)))) <= 2, 'con los 6 logros por defecto la hoja cabe en 2 páginas');
  assert.ok((await countPages(docWith(...mk(20)))) > 2);
  assert.equal(await countPages(null), null); // un modelo inválido no rompe: no se avisa
});

test('QA M1: el efecto observado conocido entra y va primero; si el elegido se descarta por la limpieza se prueba el otro; sin ninguno válido, cualitativo', () => {
  const mk = (payload, id) => evidenceOf({ title: 'Archivo del área', actions: [{ text: 'Ordené cada carpeta' }], ...payload }, id);
  // efecto conocido + entregado válidos: el efecto va como resultado
  assert.deepEqual(storiesOf(docWith(mk({ delivered: { text: 'Quedé con todo clasificado.' }, observedEffect: { known: true, claim: { text: 'Buscar un papel pasó de una hora a minutos' } } }, 20)))[0].lines,
    ['Ordené cada carpeta', 'Buscar un papel pasó de una hora a minutos']);
  // entregado en 3.ª persona (se descartaría) y efecto válido: entra el efecto
  assert.deepEqual(storiesOf(docWith(mk({ delivered: { text: 'Quedó todo clasificado.' }, observedEffect: { known: true, claim: { text: 'Los clientes dejaron de esperar en fila' } } }, 21)))[0].lines,
    ['Ordené cada carpeta', 'Los clientes dejaron de esperar en fila']);
  // efecto en 3.ª persona y entregado válido: se prueba el otro
  assert.deepEqual(storiesOf(docWith(mk({ delivered: { text: 'Clasifiqué todo el archivo.' }, observedEffect: { known: true, claim: { text: 'Ella quedó satisfecha.' } } }, 22)))[0].lines,
    ['Ordené cada carpeta', 'Clasifiqué todo el archivo.']);
  // ninguno válido: cualitativo, sin resultado inventado; efecto desconocido no entra
  assert.deepEqual(storiesOf(docWith(mk({ delivered: { text: 'Quedó ordenado.' }, observedEffect: { known: false, claim: { text: 'NO-DEBE-SALIR' } } }, 23)))[0].lines, ['Ordené cada carpeta']);
});
