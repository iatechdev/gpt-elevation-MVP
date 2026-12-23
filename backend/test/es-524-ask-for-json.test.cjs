// ES-524 · Las llamadas JSON de propuestas (evidencia, evaluación, insights, mapa, direcciones) piden esfuerzo bajo y distinguen en el log una salida vacía, cortada o rota, SIN contenido.
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const aiClientPath = require.resolve('../utils/aiClient');
let seen = null; let reply = null;
require.cache[aiClientPath] = { id: aiClientPath, filename: aiClientPath, loaded: true, exports: { callClaude: async (args) => { seen = args; return reply; }, AiBudgetNotConfiguredError: class extends Error {}, AiBudgetExhaustedError: class extends Error {} } };
const { askForJson } = require('../utils/aiProposals');
const { diagnoseOutput } = require('../utils/claudeText');

const msg = (text, stop = 'end_turn', usage = { input_tokens: 1200, output_tokens: 1500 }) => ({ content: [{ type: 'thinking' }, { type: 'text', text }], stop_reason: stop, usage });

test('askForJson envía esfuerzo bajo y devuelve el JSON', async () => {
  reply = msg('{"ok": true}');
  assert.deepEqual(await askForJson({ userId: 1, kind: 'evidence_proposal', prompt: 'p', maxTokens: 3000 }), { ok: true });
  assert.deepEqual(seen.body.output_config, { effort: 'low' }); assert.equal(seen.body.max_tokens, 3000);
});

test('salida inválida: 502 reintentable y log empty / truncated / bad_json con stop_reason y tokens, sin contenido', async () => {
  const logs = []; const original = console.error; console.error = (...a) => logs.push(a.join(' '));
  try {
    for (const [text, stop] of [['', 'max_tokens'], ['{"title": "Dato privado', 'max_tokens'], ['basura secreta', 'end_turn']]) {
      reply = msg(text, stop);
      await assert.rejects(askForJson({ userId: 1, kind: 'evidence_proposal', prompt: 'p', maxTokens: 3000 }), (e) => e.status === 502 && e.code === 'invalid_model_output');
    }
  } finally { console.error = original; }
  assert.equal(logs.length, 3);
  assert.match(logs[0], /"kind":"evidence_proposal".*"reason":"empty".*"stopReason":"max_tokens".*"outputTokens":1500.*"maxTokens":3000/);
  assert.match(logs[1], /"reason":"truncated"/); assert.match(logs[2], /"reason":"bad_json"/);
  for (const secret of ['Dato privado', 'basura secreta']) assert.equal(logs.join('\n').includes(secret), false);
  assert.deepEqual(diagnoseOutput({}, ''), { reason: 'empty', stopReason: null, inputTokens: null, outputTokens: null, maxTokens: null });
});

test('topes de salida: evidencia, evaluación e insights en 3000 (el razonamiento deja poco margen con 1500/2000)', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'utils', f), 'utf8');
  assert.match(read('evidenceProposal.js'), /kind: 'evidence_proposal'.*maxTokens: 3000/);
  assert.match(read('skillProposal.js'), /kind: 'assessment_proposal'.*maxTokens: 3000/);
  assert.match(read('insightProposal.js'), /kind: 'insight_proposal'.*maxTokens: 3000/);
});
