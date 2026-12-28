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
