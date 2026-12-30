// ES-543 · De dónde sale cada línea de la hoja y qué revisar antes de descargar. Reglas PURAS sobre el documento que ya armó el servidor: no piden nada, no inventan nada.
import type { Block, Contact, DeliveryDocument, Selection } from './deliveryApi.ts'

export type Origin = 'resume' | 'you' | 'summary'

/** Origen que se le muestra a la persona: dato de su hoja de origen, texto confirmado por ella, o el resumen editable (perfil generado que ella no cambió). */
export function originOf(sectionKey: string, block: Block, edited = false): Origin {
  if (sectionKey === 'profile' && block.kind === 'inline') return block.generated && !edited ? 'summary' : 'you'
  const fromResume = block.sources.length > 0 && block.sources.every(s => 'factId' in s && s.origin === 'resume')
  return fromResume ? 'resume' : 'you'
}

export type MissingCode = 'contact' | 'experience' | 'education' | 'pages' | 'profileOff' | 'contribOff'
export type ReviewFacts = {
  target: 'es' | 'en' | 'both'; omitted: number; undated: number; missing: MissingCode[]; leftOut: number; pages: number | null; clean: boolean
}

/** Qué avisar antes de descargar. Informa, nunca bloquea: solo cuenta lo que ya está en el documento y en la selección. */
export function reviewFacts(p: { doc: DeliveryDocument; contact: Contact; selection: Selection | null; pages?: number | null; target: 'es' | 'en' | 'both'; profileOn: boolean; contribOn: boolean }): ReviewFacts {
  const keys = new Set(p.doc.sections.map(s => s.key))
  const undated = p.doc.sections.filter(s => s.key === 'experience').flatMap(s => s.blocks).filter(b => b.kind === 'entry' && !b.dates.trim()).length
  const missing: MissingCode[] = []
  if (!p.contact.email.trim() && !p.contact.phone.trim()) missing.push('contact')
  if (!keys.has('experience')) missing.push('experience')
  if (!keys.has('education') && !keys.has('certification')) missing.push('education')
  const pages = typeof p.pages === 'number' ? p.pages : null
  if (pages !== null && pages > 2) missing.push('pages')
  if (!p.profileOn) missing.push('profileOff')
  if (!p.contribOn) missing.push('contribOff')
  const leftOut = p.selection ? p.selection.stories.filter(s => s.excluded).length : 0
  const omitted = Math.max(0, p.doc.omitted || 0)
  return { target: p.target, omitted, undated, missing, leftOut, pages, clean: omitted === 0 && undated === 0 && missing.length === 0 && leftOut === 0 }
}

/** ES-553 · «X de Y elementos entran». X sale de lo que de verdad lleva el DOCUMENTO que se descarga (las fuentes de sus bloques: datos de la hoja, logros y palabras clave, sin repetir); Y suma todo lo elegible de la selección. Puro. */
export function entering(doc: DeliveryDocument, selection: Selection | null): { x: number; y: number } | null {
  if (!selection) return null
  const inDoc = new Set<string>()
  const add = (sources: Block['sources']) => { for (const s of sources) { if ('factId' in s) inDoc.add(`f${s.factId}`); else if ('evidenceId' in s) inDoc.add(`e${s.evidenceId}`); else if ('skillKey' in s) inDoc.add(`k${s.skillKey}`) } }
  if (doc.header.headline) add(doc.header.headline.sources)
  for (const section of doc.sections) for (const block of section.blocks) add(block.sources)
  const all = new Set<string>([...selection.facts, ...selection.stories, ...selection.keywords].map(item => item.key))
  for (const key of inDoc) all.add(key) // nunca «5 de 4»: si el documento lleva algo que la lista no trae, también cuenta en el total
  return { x: inDoc.size, y: all.size }
}

/** ES-553 · Huella de lo que se va a descargar: documento, selección, bloques opcionales y texto del perfil. Si cambia, hay que volver a confirmar. */
export function entryKey(parts: { doc: DeliveryDocument; exclude: string[]; profileOn: boolean; contribOn: boolean; profileText: string | null; lang: string }): string {
  const text = JSON.stringify([parts.doc, [...parts.exclude].sort(), parts.profileOn, parts.contribOn, parts.profileText, parts.lang])
  let h = 5381; for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0
  return `${text.length}:${h}`
}
