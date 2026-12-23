// ES-524 · El análisis de la hoja de vida no se queda sin tokens de salida por el razonamiento del modelo, y una salida inválida se distingue en el log SIN contenido.
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const aiClientPath = require.resolve('../utils/aiClient');
let seen = null; let reply = null;
require.cache[aiClientPath] = { id: aiClientPath, filename: aiClientPath, loaded: true, exports: { callClaude: async (args) => { seen = args; return reply; } } };
const { analyzeResume, diagnose, MAX_TOKENS, OUTPUT_CONFIG } = require('../utils/resumeAnalysis');
const { estimateTokens } = require('../utils/aiBudget');

const msg = (text, stop = 'end_turn', usage = { input_tokens: 5000, output_tokens: 2900 }) => ({ content: [{ type: 'thinking' }, { type: 'text', text }], stop_reason: stop, usage });
const CV = 'Auxiliar administrativo en Logística Andina (2020 – 2022). Excel. Español.';

test('la llamada pide esfuerzo de razonamiento bajo y 10000 tokens de salida; la reserva de una hoja de 3 páginas queda muy por debajo del tope por persona', async () => {
  reply = msg(JSON.stringify({ profession: null, interests: null, sector: null, totalYearsExperience: null, experience: [], education: [], declaredSkills: [{ name: 'Excel', support: null }], languages: [] }));
  const out = await analyzeResume({ userId: 1, requestId: 'r1r1r1r1', text: CV, resumeVersion: 1 });
  assert.equal(out.suggestions.declaredSkills[0].name, 'Excel');
  assert.equal(seen.body.max_tokens, 10000); assert.equal(MAX_TOKENS, 10000);
  assert.deepEqual(seen.body.output_config, { effort: 'low' }); assert.deepEqual(OUTPUT_CONFIG, { effort: 'low' });
  const reserve = estimateTokens({ system: 'x'.repeat(2500), messages: [{ content: 'y'.repeat(30000) }], max_tokens: MAX_TOKENS });
  assert.ok(reserve > 10000 && reserve < 25000, 'reserva por llamada: ' + reserve); // tope por persona observado: 300.000
});

test('salida inválida: se distingue vacía / cortada / JSON roto en el log, con stop_reason y tokens y SIN ningún contenido', async () => {
  assert.equal(diagnose(msg(''), '').reason, 'empty');
  assert.equal(diagnose(msg('{"profession": "Au', 'max_tokens'), '{"profession": "Au').reason, 'truncated');
  assert.equal(diagnose(msg('no es json {', 'end_turn'), 'no es json {').reason, 'bad_json');
  assert.deepEqual(diagnose(msg('', 'max_tokens', { input_tokens: 9300, output_tokens: 10000 }), ''), { reason: 'empty', stopReason: 'max_tokens', inputTokens: 9300, outputTokens: 10000, maxTokens: 10000 });
  const logs = []; const original = console.error; console.error = (...a) => logs.push(a.join(' '));
  try {
    for (const [text, stop] of [['', 'max_tokens'], ['{"profession": "Auxiliar secreto', 'max_tokens'], ['basura', 'end_turn']]) {
      reply = msg(text, stop);
      await assert.rejects(analyzeResume({ userId: 1, requestId: 'r2r2r2r2', text: CV, resumeVersion: 1 }), (e) => e.code === 'invalid_output');
    }
  } finally { console.error = original; }
  assert.equal(logs.length, 3);
  assert.match(logs[0], /"reason":"empty".*"stopReason":"max_tokens"/); assert.match(logs[1], /"reason":"truncated"/); assert.match(logs[2], /"reason":"bad_json"/);
  const all = logs.join('\n');
  for (const secret of ['Auxiliar secreto', 'basura', 'Logística', 'Excel']) assert.equal(all.includes(secret), false, secret);
});

test('latencia: el tope de salida completo cabe en el tiempo de espera por llamada (≈300 tok/s medidos)', () => {
  const { readConfig } = require('../utils/aiBudget');
  const worstSeconds = MAX_TOKENS / 300;
  assert.ok(worstSeconds * 1000 < readConfig({ AI_BUDGET_TOKENS_PER_USER: '300000' }).timeoutMs, 'salida completa ≈' + worstSeconds.toFixed(0) + ' s');
});
