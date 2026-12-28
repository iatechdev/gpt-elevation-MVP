// ES-542: bajo un mensaje de la IA que contiene un resumen, la persona puede confirmarlo o corregirlo. Es opcional y nunca bloquea la conversación.
// El texto de la corrección es suyo: se guarda en el servidor (privado, con filtro de riesgo) y no se muestra en ningún otro sitio.
import { useEffect, useRef, useState } from 'react'
import { CaminoButton, StateMessage } from '../components'
import type { SummaryState, SummaryResult } from './talkApi'
import type { TalkSummaryCopy } from './talkSummaryCopy'

export const SUMMARY_MAX = 300
export type SaveSummary = { (messageId: number, input: { status: 'confirmed' } | { status: 'corrected'; text: string }): Promise<SummaryResult> }
type Status = { s: 'idle' } | { s: 'saving' } | { s: 'error' } | { s: 'risk'; reply: string }

export function TalkSummaryActions({ c, summary, describedBy, save, onSaved, disabled }: {
  c: TalkSummaryCopy; summary: SummaryState; describedBy: string; save: SaveSummary; onSaved: (next: SummaryState) => void; disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState<Status>({ s: 'idle' })
  const title = useRef<HTMLHeadingElement>(null); const correctButton = useRef<HTMLButtonElement>(null); const confirmButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false); const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => { if (open) title.current?.focus() }, [open])
  useEffect(() => { if (!open && returnFocus.current) { returnFocus.current = false; (correctButton.current ?? confirmButton.current)?.focus() } }, [open])
  const saving = status.s === 'saving'
  const run = async (input: Parameters<SaveSummary>[1]) => {
    setStatus({ s: 'saving' })
    try {
      const result = await save(summary.messageId, input)
      if (!mounted.current) return
      if (!result.saved) { setStatus({ s: 'risk', reply: result.reply }); return }
      setStatus({ s: 'idle' }); onSaved({ messageId: summary.messageId, status: result.status, text: result.text })
      if (input.status === 'corrected') { returnFocus.current = true; setOpen(false) }
    } catch { if (mounted.current) setStatus({ s: 'error' }) }
  }
  const openPanel = () => { setDraft(summary.text ?? ''); setStatus({ s: 'idle' }); setOpen(true) }
  const close = () => { setStatus({ s: 'idle' }); returnFocus.current = true; setOpen(false) }
  const canSave = draft.trim().length > 0 && !saving
  return (
    <div className="ts-box" role="group" aria-label={c.group}>
      {summary.status === 'corrected' && summary.text && <p className="ts-note" role="status">{c.corrected.replace('{text}', summary.text)}</p>}
      {summary.status === 'confirmed' && <p className="ts-note" role="status">{c.confirmed}</p>}
      {!open && (
        <div className="ts-actions">
          {summary.status !== 'corrected' && <CaminoButton ref={confirmButton} variant="quiet" aria-describedby={describedBy} disabled={disabled || saving || summary.status === 'confirmed'} onClick={() => void run({ status: 'confirmed' })}>{c.confirm}</CaminoButton>}
          <CaminoButton ref={correctButton} variant="quiet" aria-describedby={describedBy} disabled={disabled || saving} onClick={openPanel}>{summary.status === 'corrected' ? c.editCorrection : c.correct}</CaminoButton>
        </div>
      )}
      {!open && status.s === 'error' && <StateMessage kind="error" actions={<CaminoButton variant="secondary" onClick={() => void run({ status: 'confirmed' })}>{c.retry}</CaminoButton>}>{c.saveError}</StateMessage>}
      {open && (
        <form className="ts-panel" onSubmit={event => { event.preventDefault(); if (canSave) void run({ status: 'corrected', text: draft.trim() }) }}>
          <h2 className="ts-h" ref={title} tabIndex={-1}>{c.panelTitle}</h2>
          <div className="cm-field">
            <label htmlFor={`ts-text-${summary.messageId}`}>{c.label}</label>
            <textarea id={`ts-text-${summary.messageId}`} className="cm-input" rows={3} maxLength={SUMMARY_MAX} value={draft} disabled={saving} aria-describedby={`ts-help-${summary.messageId}`} onChange={event => setDraft(event.target.value)} />
            <p className="cm-field__hint" id={`ts-help-${summary.messageId}`}>{c.help}</p>
          </div>
          {status.s === 'risk' && <StateMessage kind="info" title={c.riskTitle}>{status.reply}</StateMessage>}
          {status.s === 'error' && <StateMessage kind="error">{c.saveError}</StateMessage>}
          <div className="cm-actions">
            <CaminoButton type="submit" busy={saving} disabled={!canSave}>{saving ? c.saving : status.s === 'error' ? c.retry : c.save}</CaminoButton>
            <CaminoButton variant="secondary" disabled={saving} onClick={close}>{c.cancel}</CaminoButton>
          </div>
        </form>
      )}
    </div>
  )
}
