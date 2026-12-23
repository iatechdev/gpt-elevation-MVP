// Texto de una respuesta de Claude: toma solo los bloques con texto y descarta los demás
// (p. ej. los bloques de razonamiento de los modelos 5.x, que no traen `text`).
const textOf = (msg) => (msg.content || [])
  .filter((b) => typeof b.text === 'string')
  .map((b) => b.text)
  .join('');

// ES-524 · Por qué una salida no se pudo leer, SIN contenido: vacía (solo razonamiento), cortada por el tope de tokens o JSON roto. Solo códigos y conteos.
function diagnoseOutput(message, raw, maxTokens = null) {
  const stop = message && typeof message.stop_reason === 'string' && /^[a-z_]{1,24}$/.test(message.stop_reason) ? message.stop_reason : null;
  const reason = String(raw).trim().length === 0 ? 'empty' : stop === 'max_tokens' ? 'truncated' : 'bad_json';
  const n = (v) => (Number.isFinite(Number(v)) && v !== null && v !== undefined ? Number(v) : null);
  return { reason, stopReason: stop, inputTokens: n(message?.usage?.input_tokens), outputTokens: n(message?.usage?.output_tokens), maxTokens };
}

module.exports = { textOf, diagnoseOutput };
