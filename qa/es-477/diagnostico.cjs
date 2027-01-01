// ES-477 · diagnóstico de UNA llamada mínima. Imprime solo código HTTP y tipo de error; nunca la clave ni cabeceras.
const fs = require('node:fs'); const path = require('node:path'); const BE = path.resolve(__dirname, '../../backend');
const parsed = require(path.join(BE, 'node_modules/dotenv')).parse(fs.readFileSync(process.env.QA_ENV_FILE || 'C:/Users/Usuario/Documents/gpt-elevation-MVP/backend/.env'));
if (!parsed.ANTHROPIC_API_KEY) { console.log('ANTHROPIC_API_KEY ausente'); process.exit(1); }
const base = process.env.ANTHROPIC_BASE_URL; let host = null; try { host = base ? new URL(base).host : null; } catch { host = '(inválida)'; }
console.log('ANTHROPIC_BASE_URL en el shell:', base ? `existe, host=${host}` : 'no existe', '| ANTHROPIC_AUTH_TOKEN:', process.env.ANTHROPIC_AUTH_TOKEN ? 'existe' : 'no existe');
const Anthropic = require(path.join(BE, 'node_modules/@anthropic-ai/sdk'));
(async () => {
  const model = process.argv[2]; const c = new Anthropic({ apiKey: parsed.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 30000 });
  try { const m = await c.messages.create({ model, max_tokens: 16, messages: [{ role: 'user', content: 'Di "ok".' }] });
    console.log(JSON.stringify({ model, ok: true, input_tokens: m.usage.input_tokens, output_tokens: m.usage.output_tokens })); }
  catch (e) { console.log(JSON.stringify({ model, ok: false, status: e.status ?? null, tipo: e.error?.error?.type ?? e.name, mensaje: String(e.error?.error?.message ?? e.message).replace(/sk-[A-Za-z0-9_-]+/g, '[clave]').slice(0, 200) })); }
})();
