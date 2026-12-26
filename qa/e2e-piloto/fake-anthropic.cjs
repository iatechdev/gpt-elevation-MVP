// IA SIMULADA para QA local (ES-513): imita POST /v1/messages del proveedor. 0 tokens reales, 0 costo.
// Se usa con ANTHROPIC_BASE_URL=http://127.0.0.1:8599 y ANTHROPIC_API_KEY=falsa. Control: POST /__ctl {mode, delayMs}; GET /__stats.
// Modos de «dirección»: good | empty | market | fakequote | foreignturn | number | proper | badjson | extra | many | echo (devuelve el texto de las respuestas como título, para inyección).
const http = require('http')
const S = { mode: 'good', delayMs: 0, calls: { direction: 0, backing: 0, chat: 0, other: 0 }, last: {} }
const turnsOf = (p) => [...p.matchAll(/\[turn (\d+)\]\n([\s\S]*?)(?=\n\n\[turn \d+\]|\n*<<<|\n*$)/g)].map((m) => ({ id: +m[1], text: m[2].trim() }))
const allowedOf = (p) => { const m = p.match(/Allowed abilities[^\n]*\n(\[[\s\S]*?\])\n/); try { return JSON.parse(m[1]) } catch { return [] } }
const cut = (t, n = 55) => { const s = t.slice(0, n); const i = s.lastIndexOf(' '); return (i > 20 ? s.slice(0, i) : s).replace(/[.,;:]+$/, '') }
function direction(p) {
  const turns = turnsOf(p), ab = allowedOf(p); S.last.direction = { turns: turns.length, ab: ab.length }
  const t0 = turns[0] || { id: 1, text: 'x' }, t1 = turns[1] || t0; const mk = (i, extra = {}) => ({ title: `Área de trabajo ${['uno', 'dos', 'tres'][i]} de lo que cuentas`.replace(/^Área de trabajo (uno|dos|tres) de lo que cuentas$/, ['Coordinar equipos y plazos', 'Comunicar con clientes y proveedores', 'Organizar procesos de trabajo'][i]), why: 'En tus palabras aparece este tipo de trabajo y se apoya en capacidades que confirmaste.', quotes: [{ turnId: [t0, t1, t0][i].id, quote: cut([t0, t1, t0][i].text) }], skillKeys: [ab[i % Math.max(ab.length, 1)]?.skillKey], ...extra })
  switch (S.mode) {
    case 'empty': return { directions: [] }
    case 'market': return { directions: [mk(0, { why: 'Es un área con alta demanda y buen salario en el mercado.' })] }
    case 'fakequote': return { directions: [mk(0, { quotes: [{ turnId: t0.id, quote: 'esta frase nunca la dijo la persona' }] })] }
    case 'foreignturn': return { directions: [mk(0, { quotes: [{ turnId: 999999, quote: cut(t0.text) }] })] }
    case 'number': return { directions: [mk(0, { why: 'Subiste las ventas un 73 por ciento y eso apunta aquí.' })] }
    case 'proper': return { directions: [mk(0, { why: 'Trabajarías muy bien en Rappi o en una empresa parecida.' })] }
    case 'badjson': return 'esto no es JSON {'
    case 'extra': return { directions: [mk(0)], extra: 1 }
    case 'many': return { directions: [mk(0), mk(1), mk(2), mk(0, { title: 'Otra área distinta' }), mk(1, { title: 'Una cuarta área' })] }
    case 'echo': return { directions: [mk(0, { title: cut(t0.text, 70) })] }
    default: return { directions: [mk(0), ...(ab.length > 1 ? [mk(1)] : [])] }
  }
}
function backing(p) {
  const turns = turnsOf(p), ab = allowedOf(p); S.last.backing = { turns: turns.length, ab: ab.length }; if (S.backingMode === 'none') return []
  const pick = (S.backingKeys && S.backingKeys.length ? S.backingKeys : ab.slice(0, 2).map((a) => a.skillKey)); return pick.map((k, i) => { const t = turns[i % turns.length]; const q = cut(t.text, 60)
    return { skillKey: k, title: 'Lo que contaste en la conversación', situation: 'Lo describiste en tus respuestas', responsibility: 'Estaba a tu cargo', actions: ['Lo hiciste tú'], goal: 'Lo que buscabas', delivered: 'Lo que entregaste', observedEffect: { known: false }, quotes: [{ turnId: t.id, quote: q }] } })
}
http.createServer((req, res) => { let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', async () => {
  const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)) }
  if (req.url === '/__ctl') { Object.assign(S, JSON.parse(raw || '{}')); return send(200, { ok: true, mode: S.mode, delayMs: S.delayMs }) }
  if (req.url === '/__stats') return send(200, { ...S })
  if (!/\/v1\/messages/.test(req.url)) return send(404, { error: 'x' })
  let body; try { body = JSON.parse(raw) } catch { return send(400, {}) }
  const text = (typeof body.system === 'string' ? body.system : JSON.stringify(body.system || '')) + '\n' + body.messages.map((m) => (typeof m.content === 'string' ? m.content : (m.content || []).map((c) => c.text || '').join('\n'))).join('\n')
  S.last.prompt = text.slice(0, 20000)
  if (S.delayMs) await new Promise((r) => setTimeout(r, S.delayMs))
  let out, kind
  if (/DIRECTION of work/.test(text)) { kind = 'direction'; out = direction(text) } else if (/DRAFT evidence card/.test(text)) { kind = 'backing'; out = backing(text) } else if (/ONE QUESTION RULE|guided|first question/i.test(text)) { kind = 'chat'; out = 'Soy un asistente de IA. Gracias por contármelo, ¿qué hiciste después?' } else { kind = 'other'; out = 'Gracias por contármelo, ¿qué hiciste después?' }
  S.calls[kind]++; const t = typeof out === 'string' ? out : JSON.stringify(out)
  send(200, { id: 'msg_fake', type: 'message', role: 'assistant', model: body.model || 'fake', content: [{ type: 'text', text: t }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 50, output_tokens: 30 } })
}) }).listen(8599, '127.0.0.1', () => console.log('IA simulada en 8599'))
