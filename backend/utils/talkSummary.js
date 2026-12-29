// ES-542 · «Hablar»: confirmar o corregir los resúmenes de la IA. Solo su dueña o dueño (siempre req.user.id).
//  - La IA marca la frase que resume lo que la persona contó con ⟦…⟧ (sin llamadas extra). `extractSummary` quita TODA marca antes de guardar o enviar: nunca se ven, ni incompletas ni anidadas ni repetidas.
//  - La persona confirma («confirmed») o corrige («corrected», ≤300 caracteres). La corrección es DATO suyo: normalizada, sin secretos, cifrada v2, con el detector de riesgo ANTES de guardar.
//  - La corrección reemplaza al resumen en los prompts siguientes y se suma al texto de la respuesta que resume para los pasos siguientes (mapa, dirección): NO cuenta como ejemplo distinto ni suma a «k de n».
//  - El resumen de la IA nunca es evidencia, esté o no corregido.
const Message = require('../message');
const TalkCorrection = require('../TalkCorrection');
const { encriptarV2, desencriptar } = require('./crypto');
const { normalizeText, redactSecrets } = require('./promptSafety');
const { detectRisk, buildSafetyReply, buildSupportNote, normalizeCountry } = require('./safety');
const { loadSafetyRegistry } = require('./contactEntries');

const MAX_CORRECTION_CHARS = 300;
const MAX_SUMMARY_CHARS = 400; // un «resumen» más largo no es una frase: no se ofrece la acción (la marca se quita igual)
const STATUSES = ['confirmed', 'corrected'];
const MARK_PAIR = /⟦([^⟦⟧]*)⟧/;
const HAS_MARK = /[⟦⟧]/;
const ANY_MARK = /[⟦⟧]/g;

/** -> { text, summary }: `text` SIN ninguna marca (se conservan las palabras de dentro); `summary` la primera frase marcada completa y razonable, o null. */
function extractSummary(raw) {
  const original = typeof raw === 'string' ? raw : '';
  const opens = (original.match(/⟦/g) || []).length; const closes = (original.match(/⟧/g) || []).length;
  const match = opens === 1 && closes === 1 ? original.match(MARK_PAIR) : null; // una sola pareja y bien cerrada; con anidadas, repetidas o incompletas no se ofrece la acción
  const candidate = match ? normalizeText(match[1]).replace(/\s+/g, ' ').trim() : '';
  const text = HAS_MARK.test(original) ? original.replace(ANY_MARK, '').replace(/[ \t]{2,}/g, ' ').replace(/ +([.,;:!?])/g, '$1').trim() : original; // sin marcas, el texto queda tal cual
  const summary = candidate && candidate.length <= MAX_SUMMARY_CHARS && /\p{L}{3,}/u.test(candidate) ? candidate.replace(ANY_MARK, '') : null;
  return { text, summary };
}
const stripMarks = (raw) => extractSummary(raw).text;

class TalkSummaryError extends Error { constructor(status, code, es, en) { super(`${es} / ${en}`); this.status = status; this.code = code; } }
const invalid = (code = 'invalid_input') => new TalkSummaryError(400, code, 'Datos de entrada inválidos.', 'Invalid input data.');
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

/** Correcciones de la persona: Map(messageId -> { status, text|null }). Un texto ilegible se trata como sin texto. */
async function getCorrections(userId) {
  const rows = await TalkCorrection.findAll({ where: { UserId: userId }, attributes: ['MessageId', 'status', 'text'] });
  return new Map(rows.map((row) => {
    let text = null;
    if (row.text) { try { text = desencriptar(row.text); } catch { text = null; } }
    return [row.MessageId, { status: row.status, text }];
  }));
}

/** PUT: { status: 'confirmed' } | { status: 'corrected', text, lang?, country? } → { saved: true, status, text } | { saved: false, risk: true, reply } (con riesgo no se guarda nada). */
async function saveCorrection(userId, messageId, body) {
  if (!Number.isSafeInteger(messageId) || messageId <= 0) throw new TalkSummaryError(404, 'summary_not_found', 'No encontramos ese resumen.', 'We could not find that summary.');
  if (!isPlain(body) || !Object.keys(body).every((k) => ['status', 'text', 'lang', 'country'].includes(k)) || !STATUSES.includes(body.status)) throw invalid();
  if (body.lang !== undefined && body.lang !== 'es' && body.lang !== 'en') throw invalid();
  if (body.country !== undefined && typeof body.country !== 'string') throw invalid();
  if (body.status === 'confirmed' ? body.text !== undefined : typeof body.text !== 'string') throw invalid();
  // El dueño sale de la sesión: el mensaje debe ser una respuesta de la IA de la conversación guiada DE ESTA persona y con un resumen. Si no, 404 igual que si no existiera.
  const message = await Message.findOne({ where: { id: messageId, UserId: userId, mode: 'guided', role: 'assistant' }, attributes: ['id', 'summary'] });
  if (!message || !message.summary) throw new TalkSummaryError(404, 'summary_not_found', 'No encontramos ese resumen.', 'We could not find that summary.');
  let text = null;
  if (body.status === 'corrected') {
    if (body.text.length > MAX_CORRECTION_CHARS * 2) throw invalid('correction_too_long'); // tope bruto; lo que cuenta es el texto ya normalizado
    text = redactSecrets(normalizeText(body.text)).trim();
    if (!text) throw invalid('correction_empty');
    if (text.length > MAX_CORRECTION_CHARS) throw invalid('correction_too_long');
    const risk = detectRisk(text);
    if (risk.level) {
      const registry = await loadSafetyRegistry(); const lang = body.lang === 'en' ? 'en' : 'es'; const country = normalizeCountry(body.country);
      return { saved: false, risk: true, reply: risk.level === 'high' ? buildSafetyReply({ lang, country, registry }) : buildSupportNote({ lang, country, registry }) };
    }
  }
  const [row] = await TalkCorrection.findOrCreate({ where: { UserId: userId, MessageId: message.id }, defaults: { UserId: userId, MessageId: message.id, status: body.status } });
  await row.update({ status: body.status, text: text ? encriptarV2(text) : null });
  return { saved: true, status: body.status, text };
}

/** Lo que va al proveedor en lugar del resumen que la persona corrigió: el resumen anterior no se le vuelve a mostrar a la IA. Comparación sin importar espacios ni el espacio antes de la puntuación (M4). */
const SUPERSEDED = '[summary superseded by the person\'s own correction — see the SUMMARY CORRECTIONS block]';
function supersedeSummary(content, summary) {
  if (!summary) return content;
  const squash = (s) => s.replace(/\s+/g, ' ').replace(/ +([.,;:!?])/g, '$1'); // igual que extractSummary: el texto guardado ya perdió el espacio antes de la puntuación
  const flat = squash(content); const at = flat.indexOf(squash(summary));
  return at < 0 ? content : `${flat.slice(0, at)}${SUPERSEDED}${flat.slice(at + squash(summary).length)}`;
}

module.exports = { supersedeSummary, MAX_CORRECTION_CHARS, MAX_SUMMARY_CHARS, TalkSummaryError, extractSummary, stripMarks, getCorrections, saveCorrection, readSummary: (row) => (row.summary ? desencriptar(row.summary) : null), encryptSummary: (summary) => (summary ? encriptarV2(summary) : null) };
