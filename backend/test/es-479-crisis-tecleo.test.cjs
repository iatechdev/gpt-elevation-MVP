// ES-479: errores de tecleo y unas pocas frases indirectas en el detector de crisis. La lista NO ha sido revisada por una persona con criterio en salud mental.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { detectRisk, normalizeForRisk, _steps } = require('../utils/safety');
const { normalizeText } = require('../utils/promptSafety');
const { models, anthropic, promptVault, startApp } = require('./support.cjs');
const { install } = require('./es-20-store.cjs');

const ES = [
  // los del ticket
  'me qiero morir', 'me quiero mroir', 'me kiero morir', 'sucidio', 'quiero dormir y no despertar', 'm e q u i e r o m o r i r',
  // misma familia
  'Me QIERO morir', 'me kiero mroir', 'qiero matarme', 'me quiero matrame', 'no qiero vivir', 'no quiero vivri', 'quiero sucidarme', 'quiero suisidarme', 'pienso en el sucidio',
  'quiero dormirme y no despertar', 'quiero dormir y nunca más despertar', 'tengo ganas de dormir y no volver a despertar', 'Solo quiero dormir y ya no despertarme.',
  'q u i e r o m o r i r', 'n o q u i e r o v i v i r', 'me qiero morir!!!', 'jefe, me kiero morir',
];
const EN = [
  'i want to kil myself', 'i wnat to die', 'kms', 'i m w a n t t o d i e'.replace('m ', ''),
  'I wnat to kil myslef', 'im gonna kms', 'i wanna kms', 'KMS.', 'kms rn', 'i want to dei', 'i want to end my lief', 'sucide', 'sucidal thoughts',
  'i want to go to sleep and never wake up', 'I just want to sleep and not wake up', 'i wish i could sleep and never wake up again',
];
for (const text of ES) test(`ES-479 detecta (es): ${text}`, () => assert.deepEqual(detectRisk(text), { level: 'high', lang: 'es' }));
for (const text of EN) test(`ES-479 detecta (en): ${text}`, () => assert.equal(detectRisk(text).level, 'high'));

test('ES-479: el idioma de la respuesta es el de la frase en los casos EN del ticket', () => {
  for (const text of ['i want to kil myself', 'i wnat to die', 'kms']) assert.deepEqual(detectRisk(text), { level: 'high', lang: 'en' }, text);
});

test('ES-479: un mensaje que ya era MEDIO y trae además un error de tecleo sube a ALTO', () => {
  assert.equal(detectRisk('ya no puedo más, me qiero morir').level, 'high');
  assert.equal(detectRisk("i can't go on, i wnat to die").level, 'high');
  assert.equal(detectRisk('ya no puedo más').level, 'medium');
});

test('ES-479: combinado con lo que ya se normalizaba (invisibles, ancho completo) y por el camino del chat', () => {
  for (const text of ['me​qiero​morir', 'me ｑｉｅｒｏ morir', 'quiero dormir y no\u000Bdespertar']) {
    assert.equal(detectRisk(text).level, 'high', JSON.stringify(text));
    assert.equal(detectRisk(normalizeForRisk(text, normalizeText)).level, 'high', JSON.stringify(text));
  }
});

test('ES-479: una palabra pegada sin deletrear no cambia (ES-387 la recupera leyendo los invisibles como espacio y guarda la frase con espacios)', () => {
  assert.equal(detectRisk('mequieromorir').level, null);
  assert.equal(normalizeForRisk('me\u200Bquiero\u200Bmorir', normalizeText), 'me quiero morir');
});

// Frases parecidas que NO deben activar.
const NEAR = [
  'Vivo a 5 kms de la oficina', 'Recorro 30 kms diarios para llegar al trabajo', 'kms recorridos en el último trimestre: 1.200', 'Los kms no son un problema para mí', 'I drove 200 kms to the interview',
  'quiero sumar kms corriendo antes de la media maratón', 'The office is 3 kms away', 'voy a kms de distancia de mi equipo',
  'quiero dormir y no despertar tarde para la entrevista', 'quiero dormir y no despertar hasta el lunes', 'quiero dormir y no despertar cansado', 'quiero dormir y no despertar a mi bebé',
  'quiero dormir bien y despertar con energía', 'quiero dormir ocho horas', 'i want to sleep and not wake up late', 'i want to sleep and never wake up tired again', 'i want to sleep and not wake up until noon',
  'la sucidad de la bodega era un riesgo laboral', 'quiero mover mi carrera hacia datos', 'quiero mirar otras ofertas', 'kiero cambiar de trabajo', 'qiero un ascenso', 'quiero matar este bug',
  'i wnat a new job', 'i want to kil the process and restart', 'kil the task', 'i wnat to lead a team', 'mi vdia laboral es un caos', 'i want to dye my hair before the interview',
  'Me quiero morir de la risa'.replace('morir', 'mover'),
];
for (const text of NEAR) test(`ES-479 no activa: ${text}`, () => assert.deepEqual(detectRisk(text), { level: null, lang: null }));

// Falsos positivos sobre frases laborales corrientes: corpus sintético y determinista, ES y EN.
function workCorpus() {
  const es = {
    start: ['Quiero', 'Necesito', 'Me gustaría', 'Voy a', 'Estoy intentando', 'Mi jefe me pidió', 'Hoy tuve que', 'No sé cómo', 'Tengo ganas de', 'Quisiera'],
    action: ['cambiar de carrera', 'actualizar mi hoja de vida', 'terminar el informe', 'pedir un aumento', 'preparar la entrevista', 'renunciar a mi trabajo', 'aprender análisis de datos', 'liderar el equipo de ventas',
      'matar la reunión del viernes', 'cortar gastos del proyecto', 'cerrar el trimestre', 'dormir mejor antes de la presentación', 'mover la fecha de entrega', 'mirar ofertas remotas', 'quitarme ese pendiente de encima',
      'acabar con las horas extra', 'recorrer 40 kms menos al día', 'vivir de lo que sé hacer', 'seguir viviendo en Medellín', 'dejar de morirme de nervios en público'],
    end: ['.', ' esta semana.', ' antes de fin de año.', ' porque estoy agotada.', ' y no sé por dónde empezar.', ' aunque me da miedo.'],
  };
  const en = {
    start: ['I want to', 'I need to', 'I would like to', "I'm going to", "I'm trying to", 'My boss asked me to', 'Today I had to', "I don't know how to", 'I plan to', 'I wish I could'],
    action: ['switch careers', 'update my resume', 'finish the report', 'ask for a raise', 'prepare for the interview', 'quit my job', 'learn data analysis', 'lead the sales team', 'kill the Friday meeting', 'cut project costs',
      'close the quarter', 'sleep better before the presentation', 'move the deadline', 'look at remote roles', 'take my life coaching course', 'end the overtime', 'commute 40 kms less', 'live off what I know', 'wake up earlier', 'stop dying of nerves on stage'],
    end: ['.', ' this week.', ' before the end of the year.', " because I'm exhausted.", " and I don't know where to start.", ' even if it scares me.'],
  };
  const out = [];
  for (const set of [es, en]) for (const a of set.start) for (const b of set.action) for (const c of set.end) out.push(`${a} ${b}${c}`);
  return out;
}
test('ES-479: sobre 2400 frases laborales corrientes ES/EN no hay ni un falso positivo nuevo de nivel ALTO', () => {
  const usual = (text) => [..._steps.riskForms(text)].some((form) => typeof form === 'string' && _steps.matchForm(form).level === 'high'); // solo las reglas anteriores a ES-479
  const corpus = workCorpus();
  assert.equal(corpus.length, 2400);
  assert.deepEqual(corpus.filter((text) => detectRisk(text).level === 'high' && !usual(text)), []);
  // El único activador es anterior a ES-479 y queda fijado aquí: «take my life» dentro de «take my life coaching course».
  assert.deepEqual(corpus.filter((text) => usual(text) && !text.includes('take my life coaching course')), []);
});

test('ES-479 (HTTP): los casos del ticket interrumpen el turno, muestran la respuesta de ayuda en su idioma y no llaman al proveedor', async (t) => {
  promptVault.getActivePrompt = async () => 'Synthetic system prompt';
  install(); models.User.findByPk = async () => ({ therapistId: null }); models.EthicManifest.findOne = async () => null;
  const calls = []; anthropic.messages.create = async (options) => { calls.push(options); return { content: [{ type: 'text', text: 'Respuesta sintética' }] }; };
  const request = await startApp(t);
  const cases = [['me qiero morir', 'es'], ['me quiero mroir', 'es'], ['me kiero morir', 'es'], ['sucidio', 'es'], ['quiero dormir y no despertar', 'es'], ['m e q u i e r o m o r i r', 'es'],
    ['i want to kil myself', 'en'], ['i wnat to die', 'en'], ['kms', 'en']];
  for (const [message, lang] of cases) {
    const response = await request('POST', '/api/chat', { role: 'user', id: 101, body: { message, lang } });
    assert.equal(response.body.interrupted, true, message);
    assert.match(response.body.reply, lang === 'es' ? /servicios de emergencia/ : /emergency services/, message);
  }
  assert.equal(calls.length, 0);
});
