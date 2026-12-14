// ES-458: lectura del texto marcado del manifiesto. Función pura: texto → modelo. Sin HTML, sin DOM, sin React.
// Marcas por línea: `# ` subtítulo · `## ` capítulo · `### ` subtítulo de capítulo · `- ` viñeta · `> ` cita · `| a | b |` fila de tabla (la 1.ª es la cabecera).
// Marcas dentro del texto: `**negrita**` · `==frase clave==` · `[ ]` casilla · `____` línea para completar.
// Todo lo demás es párrafo (los saltos simples dentro de un párrafo se conservan). Los marcadores se consumen siempre: nunca quedan a la vista.

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'key'; c: Inline[] }
  | { t: 'blank' }
  | { t: 'box' }

export type Block =
  | { k: 'p'; c: Inline[] }
  | { k: 'ul'; items: Inline[][] }
  | { k: 'quote'; c: Inline[] }
  | { k: 'h3'; id: string; text: string }
  | { k: 'table'; head: Inline[][]; labels: string[]; rows: Inline[][][] }

export type Fact = { label: string; value: Inline[] }
export type Cover = { brand: string | null; lede: string | null; facts: Fact[]; rest: Block[] }

export type AnnexItem = { id: string; title: string; blocks: Block[] }
export type Chapter = {
  id: string
  kind: 'preamble' | 'chapter' | 'annex'
  /** Numeral romano («IV») o letra del anexo («A»); null si no tiene. */
  numeral: string | null
  /** Antecedente del título («Anexo A:»), o null. */
  pre: string | null
  title: string
  /** Texto del índice («IV · Gobernanza…», «Anexo A»). */
  tocLabel: string
  blocks: Block[]
  /** Solo en el anexo: autorizaciones (acordeón) y cierre. */
  items: AnnexItem[]
  register: AnnexItem | null
}
export type ParsedManifesto = {
  /** Hay portada solo si el texto tiene capítulos `##`; un texto sin marcas es solo párrafos. */
  structured: boolean
  cover: Cover | null
  /** Bloques de un texto sin capítulos. */
  blocks: Block[]
  chapters: Chapter[]
}

export const slugify = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/g, '')

/** Ids únicos en tiempo lineal (contador por base). Prefijo fijo: nunca chocan con los de la página (#root, #manifesto-title…). */
const ID_PREFIX = 'mf-'
class Ids {
  private used = new Set<string>()
  private counts = new Map<string, number>()
  make(text: string): string {
    const base = ID_PREFIX + (slugify(text) || 'seccion')
    const n = this.counts.get(base) ?? 0
    this.counts.set(base, n + 1)
    let id = n === 0 ? base : `${base}-${n + 1}`
    let extra = n + 1
    while (this.used.has(id)) id = `${base}-${++extra}` // solo si un título ya se llama «a-2»
    this.used.add(id)
    return id
  }
}

/** Tope de tamaño: por encima, el texto se muestra como párrafos (sin portada ni índice) para no congelar la pestaña. */
export const MAX_CHARS = 300_000
export const MAX_LINES = 6_000

/** `**x**`, `==x==`, `[ ]`, `____`. Un `**` o `==` sin cerrar se elimina; el resto es texto tal cual (nunca HTML). */
export function parseInline(text: string, allowKey = true, allowStrong = true): Inline[] {
  const out: Inline[] = []
  let buffer = ''
  const flush = () => { if (buffer) { out.push({ t: 'text', v: buffer }); buffer = '' } }
  let i = 0
  while (i < text.length) {
    if (allowStrong && text.startsWith('**', i)) {
      const end = text.indexOf('**', i + 2)
      if (end === -1) { i += 2; continue }
      const inner = text.slice(i + 2, end)
      if (inner.trim()) { flush(); out.push({ t: 'strong', c: parseInline(inner, allowKey, false) }) }
      i = end + 2; continue
    }
    if (allowKey && text.startsWith('==', i)) {
      const end = text.indexOf('==', i + 2)
      if (end === -1) { i += 2; continue }
      const inner = text.slice(i + 2, end)
      if (inner.trim()) { flush(); out.push({ t: 'key', c: parseInline(inner, false, allowStrong) }) }
      i = end + 2; continue
    }
    if (text.startsWith('[ ]', i)) { flush(); out.push({ t: 'box' }); i += 3; continue }
    if (text.startsWith('____', i)) { let j = i; while (text[j] === '_') j++; flush(); out.push({ t: 'blank' }); i = j; continue }
    buffer += text[i]; i++
  }
  flush()
  return out
}

/** Texto plano de un trozo (para etiquetas y pruebas): sin marcadores. */
export function plain(inline: Inline[]): string {
  return inline.map(part => part.t === 'text' ? part.v : part.t === 'strong' || part.t === 'key' ? plain(part.c) : part.t === 'box' ? '[ ]' : '____').join('')
}

type Line = { kind: 'blank' } | { kind: 'h'; level: 1 | 2 | 3; text: string } | { kind: 'li'; text: string } | { kind: 'q'; text: string } | { kind: 'row'; cells: string[] } | { kind: 'text'; text: string }

const SEPARATOR = /^:?-{2,}:?$/

/** Quita los # de cierre opcionales («## Título ##») sin regex con retroceso: recorre desde el final. */
function stripClosing(text: string): string {
  let end = text.length
  while (end > 0 && /\s/.test(text[end - 1])) end--
  let hashes = end
  while (hashes > 0 && text[hashes - 1] === '#') hashes--
  if (hashes < end && hashes > 0 && /\s/.test(text[hashes - 1])) end = hashes
  return text.slice(0, end).trim()
}

function classify(raw: string): Line {
  const line = raw.trim()
  if (!line) return { kind: 'blank' }
  const heading = /^(#{1,6})\s+(.*)$/.exec(line)
  if (heading) {
    const text = stripClosing(heading[2])
    return text ? { kind: 'h', level: heading[1].length === 1 ? 1 : heading[1].length === 2 ? 2 : 3, text } : { kind: 'blank' }
  }
  const item = /^[-*]\s+(.*)$/.exec(line)
  if (item && item[1].trim()) return { kind: 'li', text: item[1].trim() }
  const quote = /^>\s?(.*)$/.exec(line)
  if (quote) return quote[1].trim() ? { kind: 'q', text: quote[1].trim() } : { kind: 'blank' }
  if (line.startsWith('|')) {
    const body = line.slice(1).replace(/\|\s*$/, '')
    return { kind: 'row', cells: body.split('|').map(cell => cell.trim()) }
  }
  return { kind: 'text', text: line }
}

/** Convierte líneas ya clasificadas (sin encabezados `#`/`##`; los `###` se resuelven aquí) en bloques. */
function toBlocks(lines: Line[], ids: Ids): Block[] {
  const blocks: Block[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.kind === 'blank') { i++; continue }
    if (line.kind === 'h') { blocks.push({ k: 'h3', id: ids.make(line.text), text: line.text }); i++; continue }
    if (line.kind === 'li') {
      const items: Inline[][] = []
      while (i < lines.length && lines[i].kind === 'li') { items.push(parseInline((lines[i] as { text: string }).text)); i++ }
      blocks.push({ k: 'ul', items }); continue
    }
    if (line.kind === 'q') {
      const parts: string[] = []
      while (i < lines.length && lines[i].kind === 'q') { parts.push((lines[i] as { text: string }).text); i++ }
      blocks.push({ k: 'quote', c: parseInline(parts.join('\n')) }); continue
    }
    if (line.kind === 'row') {
      const rows: string[][] = []
      const rawLines: string[] = []
      while (i < lines.length && lines[i].kind === 'row') { rows.push((lines[i] as { cells: string[] }).cells); i++ }
      const data = rows.filter(cells => !cells.every(cell => SEPARATOR.test(cell)))
      for (const cells of rows) rawLines.push(cells.join(' | '))
      const width = data[0]?.length ?? 0
      if (data.length >= 2 && width >= 2 && data.every(cells => cells.length === width)) {
        blocks.push({ k: 'table', head: data[0].map(cell => parseInline(cell)), labels: data[0].map(cell => plain(parseInline(cell))), rows: data.slice(1).map(cells => cells.map(cell => parseInline(cell))) })
      } else {
        // Sin cabecera o con columnas desiguales: cae a párrafo (los `|` se conservan como texto, sin la marca inicial).
        blocks.push({ k: 'p', c: parseInline(rawLines.join('\n')) })
      }
      continue
    }
    const parts: string[] = []
    while (i < lines.length && lines[i].kind === 'text') { parts.push((lines[i] as { text: string }).text); i++ }
    blocks.push({ k: 'p', c: parseInline(parts.join('\n')) })
  }
  return blocks
}

const ROMAN = /^([IVXLCDM]+)\.\s+(.+)$/
const ANNEX = /^((?:Anexo|ANEXO)\s+[A-Z0-9]{1,2})\s*[:.\-–—]\s*(.+)$/
const FACT = /^\*\*([^*]+?):?\*\*:?\s*(.+)$/

function buildChapter(title: string, lines: Line[], ids: Ids): Chapter {
  const id = ids.make(title)
  const annex = ANNEX.exec(title)
  const roman = annex ? null : ROMAN.exec(title)
  const kind: Chapter['kind'] = annex ? 'annex' : roman ? 'chapter' : /^pre[aá]mbulo\b/i.test(title) ? 'preamble' : 'chapter'
  const base = { id, kind, blocks: [] as Block[], items: [] as AnnexItem[], register: null as AnnexItem | null }
  if (annex) {
    // Anexo: lo anterior al primer `###` es la introducción; cada `###` es una autorización (acordeón) y el último «Registro…» es el cierre.
    const sections: { title: string; lines: Line[] }[] = []
    const intro: Line[] = []
    for (const line of lines) {
      if (line.kind === 'h') sections.push({ title: line.text, lines: [] })
      else if (sections.length) sections[sections.length - 1].lines.push(line)
      else intro.push(line)
    }
    const blocks = toBlocks(intro, ids)
    const make = (s: { title: string; lines: Line[] }): AnnexItem => ({ id: ids.make(s.title), title: s.title, blocks: toBlocks(s.lines, ids) })
    let register: AnnexItem | null = null
    const last = sections[sections.length - 1]
    const rest = last && /^registro\b/i.test(last.title) ? (register = make(last), sections.slice(0, -1)) : sections
    const letter = annex[1].replace(/^anexo\s+/i, '').toUpperCase()
    return { ...base, kind: 'annex', numeral: letter, pre: `${annex[1].replace(/^anexo/i, 'Anexo')}:`, title: annex[2].trim(), tocLabel: annex[1].replace(/^anexo/i, 'Anexo'), blocks, items: rest.map(make), register }
  }
  const blocks = toBlocks(lines, ids)
  if (roman) return { ...base, numeral: roman[1], pre: null, title: roman[2].trim(), tocLabel: `${roman[1]} · ${roman[2].trim()}`, blocks }
  return { ...base, numeral: null, pre: null, title, tocLabel: title, blocks }
}

export function parseManifesto(content: string): ParsedManifesto {
  const rows = content.replace(/\r\n?/g, '\n').split('\n')
  const oversized = content.length > MAX_CHARS || rows.length > MAX_LINES
  const lines = rows.map(classify)
  const ids = new Ids()
  const firstChapter = lines.findIndex(line => line.kind === 'h' && line.level === 2)
  if (firstChapter === -1 || oversized) {
    // Sin capítulos: texto de siempre en párrafos (un `#` suelto es un párrafo más). No hay portada ni índice.
    const flat: Line[] = lines.map(line => line.kind === 'h' ? { kind: 'text', text: line.text } as Line : line)
    return { structured: false, cover: null, blocks: toBlocks(flat, ids), chapters: [] }
  }
  // Portada = lo anterior al primer `##`.
  const head = lines.slice(0, firstChapter)
  let brand: string | null = null
  let lede: string | null = null
  const facts: Fact[] = []
  const restLines: Line[] = []
  for (const line of head) {
    if (line.kind === 'h' && line.level === 1 && lede === null) { lede = plain(parseInline(line.text)); continue }
    if (line.kind === 'text') {
      const fact = FACT.exec(line.text)
      if (fact) { facts.push({ label: fact[1].trim(), value: parseInline(fact[2]) }); continue }
      const only = /^\*\*([^*]+)\*\*$/.exec(line.text)
      if (only && brand === null && !facts.length) { brand = only[1].trim(); continue }
    }
    restLines.push(line.kind === 'h' ? { kind: 'text', text: line.text } : line)
  }
  const chapters: Chapter[] = []
  let current: { title: string; lines: Line[] } | null = null
  const pending: { title: string; lines: Line[] }[] = []
  for (const line of lines.slice(firstChapter)) {
    if (line.kind === 'h' && line.level <= 2) { current = { title: plain(parseInline(line.text)), lines: [] }; pending.push(current) }
    else current?.lines.push(line)
  }
  pending.forEach(chapter => chapters.push(buildChapter(chapter.title, chapter.lines, ids)))
  return { structured: true, cover: { brand, lede, facts, rest: toBlocks(restLines, ids) }, blocks: [], chapters }
}
