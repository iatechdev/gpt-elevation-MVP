// ES-468 — «Lo que entendimos»: los datos leídos de la hoja de vida con su estado, confirmados o corregidos por la persona.
// Reglas:
//  - Estados: suggested (leído, sin revisar) · confirmed · corrected (la persona cambió el valor; se guarda también lo que decía la hoja) · removed (descartado).
//    Origen: 'resume' (de tu hoja) o 'person' (lo dijo la persona; nace confirmado).
//  - SOLO `confirmed` y `corrected` pasan adelante. La ÚNICA lectura para chat, mapa y hoja final es getConfirmedFacts: ningún otro código lee lo sugerido.
//  - El propietario sale siempre de la sesión y se verifica en la consulta (UserId): un id ajeno es indistinguible de uno inexistente.
//  - Todo texto de la persona se normaliza (sin invisibles ni controles), se acota y se rechaza si lleva datos de contacto. Nunca se registra el contenido.
//  - Cambios con versión por fila (expectedVersion): si cambió en otro lugar, 409 y no se guarda nada.
const { createHash } = require('crypto');
const { Transaction, Op } = require('sequelize');
const { sequelize } = require('../database');
const User = require('../User');
const ResumeFact = require('../ResumeFact');
const ParticipantContext = require('../ParticipantContext');
const { encriptarV2, desencriptar } = require('./crypto');
const { normalizeText } = require('./promptSafety');
const { containsContact } = require('./resumeSanitizer');

class ResumeFactsError extends Error {
  constructor(status, code, es, en) { super(`${es} / ${en}`); this.status = status; this.code = code; }
}
const bad = (code = 'invalid_request') => new ResumeFactsError(400, code, 'Solicitud inválida.', 'Invalid request.');

const KINDS = ['experience', 'education', 'skill', 'language', 'achievement', 'summary'];
const MAX_FACTS = 300;
const REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;
const yearNow = () => new Date().getUTCFullYear();

// ── Validación de valores (mismos límites que el contexto v2) ──────────────────────────────────────────────
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function str(value, max, { required = false } = {}) {
  if (value === null || value === undefined) { if (required) throw bad('invalid_value'); return null; }
  if (typeof value !== 'string') throw bad('invalid_value');
  const clean = normalizeText(value).replace(/[ \t]+/g, ' ').trim();
  if (clean.length === 0) { if (required) throw bad('invalid_value'); return null; }
  if (clean.length > max) throw bad('invalid_value');
  if (containsContact(clean)) throw new ResumeFactsError(422, 'contact_not_allowed', 'No incluyas datos de contacto (correo, teléfono, enlaces).', 'Do not include contact details (email, phone, links).');
  return clean;
}
const year = (v) => { if (v === null || v === undefined) return null; if (!Number.isInteger(v) || v < 1950 || v > yearNow()) throw bad('invalid_value'); return v; };
const only = (value, keys) => { if (!object(value) || Object.keys(value).some((k) => !keys.includes(k))) throw bad('invalid_value'); return value; };

const VALIDATE = {
  experience(v) {
    only(v, ['role', 'organization', 'startYear', 'endYear', 'isCurrent']);
    const out = { role: str(v.role, 120, { required: true }), organization: str(v.organization, 120), startYear: year(v.startYear), endYear: year(v.endYear), isCurrent: v.isCurrent === true };
    if (out.isCurrent && out.endYear !== null) throw bad('invalid_value');
    if (out.startYear !== null && out.endYear !== null && out.startYear > out.endYear) throw bad('invalid_value');
    return out;
  },
  education(v) {
    only(v, ['kind', 'title', 'institution', 'year']);
    if (v.kind !== 'education' && v.kind !== 'certification') throw bad('invalid_value');
    return { kind: v.kind, title: str(v.title, 160, { required: true }), institution: str(v.institution, 120), year: year(v.year) };
  },
  skill(v) { only(v, ['name', 'support']); return { name: str(v.name, 60, { required: true }), support: str(v.support, 200) }; },
  language(v) { only(v, ['name', 'level']); return { name: str(v.name, 40, { required: true }), level: str(v.level, 40) }; },
  // ES-554: un logro con `experienceId` es una LÍNEA de esa experiencia (lo que decía la hoja bajo su cargo); sin él, un logro suelto de la persona. El vínculo no se cambia al corregir el texto.
  achievement(v) {
    only(v, ['text', 'experienceId']);
    if (v.experienceId !== undefined && v.experienceId !== null && !(Number.isSafeInteger(v.experienceId) && v.experienceId >= 1)) throw bad('invalid_value');
    return { text: str(v.text, v.experienceId ? 300 : 500, { required: true }), ...(v.experienceId ? { experienceId: v.experienceId } : {}) };
  },
  summary(v) { only(v, ['text']); return { text: str(v.text, 600, { required: true }) }; }, // ES-554: el resumen de la hoja subida
};
const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const IDENTITY = {
  experience: (v) => [v.role, v.organization, v.startYear, v.endYear],
  education: (v) => [v.kind, v.title, v.institution, v.year],
  skill: (v) => [v.name],
  language: (v) => [v.name],
  achievement: (v) => (v.experienceId ? [v.text, `exp${v.experienceId}`] : [v.text]), // sin vínculo, la huella de siempre
  summary: (v) => [v.text],
};
const fingerprint = (kind, value) => createHash('sha256').update(`${kind}|${IDENTITY[kind](value).map(fold).join('|')}`).digest('hex');

const encode = (value) => encriptarV2(JSON.stringify(value));
const decode = (text) => JSON.parse(desencriptar(text));
const present = (row) => ({
  id: row.id, kind: row.kind, origin: row.origin, status: row.status, value: decode(row.payload),
  original: row.original ? decode(row.original) : null, resumeVersion: row.resumeVersion,
  needsReview: row.sourceRevokedAt !== null && row.sourceRevokedAt !== undefined, version: row.version, updatedAt: row.updatedAt,
});
const PASSES = ['confirmed', 'corrected'];

// ── Lectura ────────────────────────────────────────────────────────────────────────────────────────────────
// Lo que ve la persona en la pantalla: todo menos nada ajeno. Los `removed` no se listan (solo sirven para no volver a sugerirlos).
async function listFacts(userId) {
  const rows = await ResumeFact.findAll({ where: { UserId: userId }, order: [['id', 'ASC']] });
  const facts = rows.filter((r) => r.status !== 'removed').map(present);
  const count = (s) => facts.filter((f) => f.status === s).length;
  return { facts, summary: { suggested: count('suggested'), confirmed: count('confirmed'), corrected: count('corrected'), total: facts.length } };
}

// LA ÚNICA puerta hacia adelante (ES-469 chat, ES-470 mapa, ES-471 hoja final): solo lo que la persona confirmó o corrigió.
async function getConfirmedFacts(userId, { transaction } = {}) {
  const rows = await ResumeFact.findAll({ where: { UserId: userId, status: PASSES }, order: [['id', 'ASC']], transaction });
  // Sin `support` (la línea completa de la hoja): puede nombrar datos que la persona quitó o no confirmó. La cita es solo para su pantalla de revisión (listFacts);
  // la trazabilidad hacia adelante (ES-471) usa el id del dato.
  return rows.map((row) => {
    const f = present(row); const { support, ...value } = f.value; void support;
    return { id: f.id, kind: f.kind, origin: f.origin, status: f.status, value, needsReview: f.needsReview };
  });
}

// ES-471 (Entrega): SOLO números, nunca contenido, para avisar «hay N datos que no entran». `suggested` = por revisar; `needsReview` = confirmados o corregidos cuya hoja de origen
// se borró o cuyo permiso de lectura se retiró (esperan a que la persona los revise).
async function getFactCounts(userId, { transaction } = {}) {
  const [suggested, needsReview] = await Promise.all([
    ResumeFact.count({ where: { UserId: userId, status: 'suggested' }, transaction }),
    ResumeFact.count({ where: { UserId: userId, status: PASSES, sourceRevokedAt: { [Op.ne]: null } }, transaction }),
  ]);
  return { suggested, needsReview };
}

// ── Escritura ──────────────────────────────────────────────────────────────────────────────────────────────
const lockOwner = (userId, transaction) => User.findOne({ where: { id: userId, active: true, role: 'user' }, attributes: ['id'], transaction, lock: Transaction.LOCK.UPDATE });

// Tras el análisis: lo leído entra como `suggested`. Lo repetido se reconoce (no se duplica ni se resucita lo descartado); un dato ya confirmado
// que reaparece en una hoja nueva queda respaldado por ella. Devuelve { added, skipped }: `skipped` = datos nuevos que no cupieron en el tope (MAX_FACTS).
async function recordSuggestions(userId, suggestions, resumeVersion, details = null) {
  const items = [];
  const push = (kind, list, map) => { for (const raw of Array.isArray(list) ? list : []) { try { const value = VALIDATE[kind](map(raw)); items.push({ kind, value, fp: fingerprint(kind, value) }); } catch { /* lo que no valida no se guarda */ } } };
  push('experience', suggestions?.experience, (e) => e);
  push('education', suggestions?.education, (e) => e);
  push('skill', suggestions?.declaredSkills, (s) => ({ name: s.name, support: s.support ?? null }));
  push('language', suggestions?.languages, (l) => l);
  // ES-554: el resumen de la hoja y, por experiencia, las líneas tal como estaban escritas (ya verificadas por resumeAnalysis). Entran como «por revisar»; se identifican con la huella de su experiencia.
  const linesByExperience = new Map();
  for (const e of Array.isArray(details?.experience) ? details.experience : []) {
    try { linesByExperience.set(fingerprint('experience', VALIDATE.experience({ role: e.role, organization: e.organization ?? null, startYear: e.startYear ?? null, endYear: e.endYear ?? null, isCurrent: e.isCurrent === true })), Array.isArray(e.lines) ? e.lines : []); } catch { /* no valida: sin líneas */ }
  }
  let summaryItem = null;
  try { if (typeof details?.summary === 'string' && details.summary.trim()) { const value = VALIDATE.summary({ text: details.summary }); summaryItem = { kind: 'summary', value, fp: fingerprint('summary', value) }; } } catch { summaryItem = null; }
  return sequelize.transaction(async (transaction) => {
    if (!(await lockOwner(userId, transaction))) throw new ResumeFactsError(403, 'resume_forbidden', 'Acceso no permitido.', 'Access not allowed.');
    const existing = new Map((await ResumeFact.findAll({ where: { UserId: userId }, attributes: ['id', 'fingerprint', 'status', 'origin', 'sourceRevokedAt'], transaction })).map((r) => [r.fingerprint, r]));
    let added = 0; let skipped = 0; let room = MAX_FACTS - existing.size;
    const addSuggested = async (kind, value, fp) => {
      if (existing.has(fp)) return null;
      if (room <= 0) { skipped += 1; return null; }
      const created = await ResumeFact.create({ UserId: userId, kind, origin: 'resume', status: 'suggested', fingerprint: fp, payload: encode(value), original: null, resumeVersion }, { transaction });
      existing.set(fp, { id: created.id, fingerprint: fp, status: 'suggested' }); room -= 1; added += 1;
      return created.id;
    };
    for (const { kind, value, fp } of items) {
      const row = existing.get(fp);
      if (row) {
        if (row.origin === 'resume' && row.sourceRevokedAt) { await row.update({ resumeVersion, sourceRevokedAt: null }, { transaction }); }
      } else {
        const id = await addSuggested(kind, value, fp);
        if (id === null) continue;
      }
      // ES-554: las líneas de esta experiencia. Una experiencia que la persona quitó no las recupera; una ya confirmada o corregida las recibe igual como «por revisar» sin cambiarse a sí misma.
      const owner = existing.get(fp);
      if (kind !== 'experience' || !owner || !owner.id || owner.status === 'removed') continue;
      for (const text of linesByExperience.get(fp) ?? []) {
        let line; try { line = VALIDATE.achievement({ text, experienceId: owner.id }); } catch { continue; }
        await addSuggested('achievement', line, fingerprint('achievement', line));
      }
    }
    if (summaryItem) await addSuggested('summary', summaryItem.value, summaryItem.fp);
    return { added, skipped };
  });
}

// La persona agrega un dato propio («Lo dijiste tú»): nace confirmado. Idempotente por requestId.
async function addFact(userId, body) {
  if (!object(body) || !KINDS.includes(body.kind) || typeof body.requestId !== 'string' || !REQUEST_ID.test(body.requestId)) throw bad();
  const value = VALIDATE[body.kind](body.value);
  const fp = fingerprint(body.kind, value);
  return sequelize.transaction(async (transaction) => {
    if (!(await lockOwner(userId, transaction))) throw new ResumeFactsError(403, 'resume_forbidden', 'Acceso no permitido.', 'Access not allowed.');
    const same = await ResumeFact.findOne({ where: { UserId: userId, requestId: body.requestId }, transaction });
    if (same) return { fact: present(same), created: false };
    // ES-554: una línea solo se liga a una experiencia vigente de la misma persona.
    if (body.kind === 'achievement' && value.experienceId) {
      const owner = await ResumeFact.findOne({ where: { id: value.experienceId, UserId: userId, kind: 'experience', status: { [Op.ne]: 'removed' } }, attributes: ['id'], transaction });
      if (!owner) throw bad('invalid_value');
    }
    const dup = await ResumeFact.findOne({ where: { UserId: userId, fingerprint: fp }, transaction });
    if (dup) {
      if (dup.status !== 'removed') throw new ResumeFactsError(409, 'duplicate', 'Ese dato ya está en tu lista.', 'That item is already on your list.');
      // Lo que quitó y ahora vuelve a decir ella misma: se reactiva como suyo.
      await dup.update({ status: 'confirmed', origin: 'person', payload: encode(value), original: null, resumeVersion: null, sourceRevokedAt: null, version: dup.version + 1, requestId: body.requestId }, { transaction });
      return { fact: present(dup), created: true };
    }
    if ((await ResumeFact.count({ where: { UserId: userId }, transaction })) >= MAX_FACTS) throw new ResumeFactsError(409, 'facts_limit', 'Llegaste al máximo de datos. Quita alguno antes de agregar otro.', 'You reached the maximum number of items. Remove one before adding another.');
    const row = await ResumeFact.create({ UserId: userId, kind: body.kind, origin: 'person', status: 'confirmed', fingerprint: fp, payload: encode(value), original: null, resumeVersion: null, requestId: body.requestId }, { transaction });
    return { fact: present(row), created: true };
  });
}

// ES-525: lo que la persona ESCRIBE y GUARDA en su perfil («Tu punto de partida», «Llenar a mano») es suyo: entra como dato confirmado «Lo dijiste tú», igual que addFact.
// Sin esto el perfil escrito a mano nunca llegaba a ResumeFacts y el camino decía «sin datos confirmados». Reglas:
//  - Solo lo guardado con «continuar» (nunca un borrador) y nunca habilidades que aún llevan la marca de una hoja (resumeVersion): lo sugerido sigue necesitando confirmación.
//  - Marca de origen: requestId = 'ctx-' + huella (56 car.). Sirve para que editar o quitar el dato EN EL PERFIL se refleje aquí (prune): lo que ya no está en el perfil y sigue tal cual se escribió
//    pasa a «quitado» (requestId 'ctxrm-…'); si la persona lo vuelve a escribir, se reactiva. Lo que la persona editó o quitó en «Lo que entendimos» manda ella: no se toca ni se resucita.
//  - No duplica (misma huella), omite lo que no valida o lleva datos de contacto y respeta MAX_FACTS. Idempotente; corre en la transacción de quien guarda (dueño ya bloqueado).

// Datos que el perfil guardado declara a mano (validados, con su huella). Lo usan la sincronización y la liberación de una hoja borrada.
function manualItems(context) {
  const items = [];
  const push = (kind, list, map) => { for (const raw of Array.isArray(list) ? list : []) { try { const value = VALIDATE[kind](map(raw)); items.push({ kind, value, fp: fingerprint(kind, value) }); } catch { /* lo que no valida no se guarda */ } } };
  push('experience', context.experience, (e) => e);
  push('education', context.education, (e) => e);
  push('skill', (Array.isArray(context.declaredSkills) ? context.declaredSkills : []).filter((s) => object(s) && (s.resumeVersion === null || s.resumeVersion === undefined)), (s) => ({ name: s.name, support: s.support ?? null }));
  push('language', context.languages, (l) => l);
  return items;
}

const CTX = 'ctx-'; const CTX_REMOVED = 'ctxrm-';
const mark = (prefix, fp) => prefix + fp.slice(0, 56);
async function syncManualFromContext(userId, context, { transaction, prune = false } = {}) {
  if (!object(context)) return { added: 0, removed: 0 };
  const items = manualItems(context);
  const run = async (tx) => {
    const rows = await ResumeFact.findAll({ where: { UserId: userId }, attributes: ['id', 'fingerprint', 'status', 'requestId', 'version', 'payload'], transaction: tx });
    const byFp = new Map(rows.map((r) => [r.fingerprint, r]));
    const wanted = new Set(items.map((i) => i.fp));
    let room = MAX_FACTS - rows.length; let added = 0; let removed = 0;
    for (const { kind, value, fp } of items) {
      const row = byFp.get(fp);
      if (row) { // lo quitado AL EDITAR EL PERFIL vuelve si la persona lo escribe otra vez; lo quitado en «Lo que entendimos» no
        if (row.status === 'removed' && typeof row.requestId === 'string' && row.requestId.startsWith(CTX_REMOVED)) { await row.update({ status: 'confirmed', requestId: mark(CTX, fp), version: row.version + 1 }, { transaction: tx }); added += 1; }
        // mismo dato (misma identidad) con otro detalle (p. ej. el nivel de un idioma) y todavía tal cual lo escribió: se actualiza al valor que guardó ahora
        if (row.status === 'confirmed' && row.requestId === mark(CTX, fp) && JSON.stringify(decode(row.payload)) !== JSON.stringify(value)) await row.update({ payload: encode(value), version: row.version + 1 }, { transaction: tx });
        continue;
      }
      if (room <= 0) continue;
      await ResumeFact.create({ UserId: userId, kind, origin: 'person', status: 'confirmed', fingerprint: fp, payload: encode(value), original: null, resumeVersion: null, requestId: mark(CTX, fp) }, { transaction: tx });
      byFp.set(fp, { fingerprint: fp }); room -= 1; added += 1;
    }
    if (prune) {
      for (const row of rows) {
        if (typeof row.requestId !== 'string' || !row.requestId.startsWith(CTX) || !PASSES.includes(row.status) || wanted.has(row.fingerprint)) continue;
        if (row.requestId !== mark(CTX, row.fingerprint)) continue; // la persona lo editó después en «Lo que entendimos»: ya es otro dato, no se toca
        await row.update({ status: 'removed', requestId: mark(CTX_REMOVED, row.fingerprint), version: row.version + 1 }, { transaction: tx }); removed += 1;
      }
    }
    return { added, removed };
  };
  return transaction ? run(transaction) : sequelize.transaction(async (tx) => { if (!(await lockOwner(userId, tx))) throw new ResumeFactsError(403, 'resume_forbidden', 'Acceso no permitido.', 'Access not allowed.'); return run(tx); });
}

// ES-525: cuentas que guardaron su perfil con «continuar» ANTES de este arreglo: la primera vez que se consulta el camino se confirma lo que escribieron. Solo suma (no quita), lee el perfil
// DENTRO de la transacción con el dueño bloqueado (serializa con un guardado simultáneo), exige dueño activo y perfil guardado (completedAt), y no resucita lo quitado (misma huella = no se toca).
async function adoptSavedProfile(userId) {
  try {
    return await sequelize.transaction(async (transaction) => {
      if (!(await lockOwner(userId, transaction))) return false;
      const row = await ParticipantContext.findOne({ where: { UserId: userId }, attributes: ['content', 'completedAt'], transaction });
      if (!row || !row.completedAt) return false;
      await syncManualFromContext(userId, JSON.parse(desencriptar(row.content)), { transaction });
      return (await getConfirmedFacts(userId, { transaction })).length > 0;
    });
  } catch { return false; }
}

const ACTIONS = ['confirm', 'correct', 'remove', 'reset'];
// action: confirm | correct (con value) | remove | reset (vuelve a «por revisar», con lo que decía la hoja). expectedVersion es obligatorio.
const validChange = (id, body) => Number.isSafeInteger(id) && id >= 1 && object(body) && ACTIONS.includes(body.action) && Number.isSafeInteger(body.expectedVersion) && body.expectedVersion >= 1;
async function changeFact(userId, id, body) {
  if (!validChange(id, body)) throw bad();
  return sequelize.transaction((transaction) => applyChange(userId, id, body, transaction));
}

// Lo que la persona decidió en la pantalla, TODO O NADA: si un cambio falla (versión vieja, dato ajeno, texto inválido), no queda guardado ninguno.
// Se aplican en orden de id para que dos revisiones simultáneas tomen los bloqueos en el mismo orden.
async function reviewFacts(userId, body) {
  const changes = object(body) && Array.isArray(body.changes) ? body.changes : null;
  if (!changes || changes.length < 1 || changes.length > MAX_FACTS || !changes.every((c) => object(c) && validChange(c.id, c)) || new Set(changes.map((c) => c.id)).size !== changes.length) throw bad();
  await sequelize.transaction(async (transaction) => {
    if (!(await lockOwner(userId, transaction))) throw new ResumeFactsError(403, 'resume_forbidden', 'Acceso no permitido.', 'Access not allowed.');
    for (const change of [...changes].sort((a, b) => a.id - b.id)) await applyChange(userId, change.id, change, transaction);
  });
  return listFacts(userId);
}

async function applyChange(userId, id, body, transaction) {
  const row = await ResumeFact.findOne({ where: { id, UserId: userId }, transaction, lock: Transaction.LOCK.UPDATE });
  if (!row) throw new ResumeFactsError(404, 'fact_not_found', 'Dato no encontrado.', 'Item not found.');
  if (!(await User.findOne({ where: { id: userId, active: true, role: 'user' }, attributes: ['id'], transaction }))) throw new ResumeFactsError(403, 'resume_forbidden', 'Acceso no permitido.', 'Access not allowed.');
  if (row.version !== body.expectedVersion) throw new ResumeFactsError(409, 'changed_elsewhere', 'Este dato cambió en otro lugar. Vuelve a cargarlo.', 'This item changed elsewhere. Reload it.');
  if (row.status === 'removed') { if (body.action !== 'confirm' || row.origin !== 'person') throw new ResumeFactsError(404, 'fact_not_found', 'Dato no encontrado.', 'Item not found.'); }
  const next = { version: row.version + 1 };
  if (body.action === 'confirm' || body.action === 'correct') next.sourceRevokedAt = null; // ES-469: confirmar o corregir es la revisión de un dato marcado «para revisión»
  if (body.action === 'confirm') { next.status = row.origin === 'resume' && row.original ? 'corrected' : 'confirmed'; }
  else if (body.action === 'remove') { next.status = 'removed'; }
  else if (body.action === 'correct') {
    // ES-554: el vínculo de una línea con su experiencia lo fija el servidor: corregir el texto no lo cambia ni lo quita, y el cliente no puede apuntarla a otra.
    const prev = row.kind === 'achievement' ? decode(row.payload) : null;
    const value = VALIDATE[row.kind](prev && prev.experienceId && object(body.value) ? { ...body.value, experienceId: prev.experienceId } : body.value);
    if (fingerprint(row.kind, value) !== row.fingerprint && row.origin === 'person') {
      if (await ResumeFact.findOne({ where: { UserId: userId, fingerprint: fingerprint(row.kind, value) }, attributes: ['id'], transaction })) throw new ResumeFactsError(409, 'duplicate', 'Ese dato ya está en tu lista.', 'That item is already on your list.');
      next.fingerprint = fingerprint(row.kind, value);
    }
    next.payload = encode(value);
    if (row.origin === 'resume') { next.original = row.original ?? row.payload; next.status = JSON.stringify(value) === JSON.stringify(decode(next.original)) ? 'confirmed' : 'corrected'; if (next.status === 'confirmed') next.original = null; }
    else next.status = 'confirmed';
  } else { // reset
    if (row.origin !== 'resume') throw bad('invalid_action');
    next.status = 'suggested'; if (row.original) { next.payload = row.original; next.original = null; }
  }
  await row.update(next, { transaction });
  return { fact: present(row) };
}

// ── Cuando la hoja de origen desaparece (borrado de la versión o retiro de la autorización de lectura con IA) ─────────────────────────
// Lo sugerido o descartado de esa versión es solo derivado del documento: se borra. Lo que la persona confirmó o corrigió se conserva, marcado «para revisión»
// (mismo criterio que ES-110: nada de lo que ella respaldó desaparece sin que ella lo decida). Dentro de la transacción que borra la hoja.
async function releaseForResume(userId, resumeVersion, transaction) {
  await ResumeFact.destroy({ where: { UserId: userId, origin: 'resume', resumeVersion, status: 'suggested' }, transaction });
  // ES-525 (Q2): lo «quitado» de esa hoja se borra, SALVO el dato que la persona también declaró en su perfil: esa decisión de quitar se conserva para que no reaparezca como «Lo dijiste tú».
  let keep = [];
  try { const row = await ParticipantContext.findOne({ where: { UserId: userId }, attributes: ['content'], transaction }); if (row) keep = manualItems(JSON.parse(desencriptar(row.content))).map((item) => item.fp); } catch { keep = []; }
  await ResumeFact.destroy({ where: { UserId: userId, origin: 'resume', resumeVersion, status: 'removed', ...(keep.length ? { fingerprint: { [Op.notIn]: keep } } : {}) }, transaction });
  const [marked] = await ResumeFact.update({ sourceRevokedAt: new Date() }, { where: { UserId: userId, origin: 'resume', resumeVersion, status: PASSES, sourceRevokedAt: null }, transaction });
  return marked;
}

module.exports = { ResumeFactsError, KINDS, MAX_FACTS, listFacts, getConfirmedFacts, getFactCounts, recordSuggestions, addFact, syncManualFromContext, adoptSavedProfile, changeFact, reviewFacts, releaseForResume };
