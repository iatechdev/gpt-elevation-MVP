// ES-109: «Mis hojas de vida». Solo la persona dueña ve, descarga y borra sus versiones (el servidor lo verifica en cada acceso).
import { PrivacyDetailsLink } from '../../legal/PrivacyDetailsLink.tsx'
import '../register.ts' // ES-232: catálogo de textos de esta pantalla (ya no va en el arranque)
import './register.ts' // ES-232: catálogo de textos de esta pantalla (ya no va en el arranque)
import { useCallback, useEffect, useState } from 'react'
import { useLanguage } from '../../i18n/useLanguage'
import { Actions, Button, ButtonLink, Card, Chip, Dialog, Notice, PersonV7Screen, TextLink } from '../../space/personV7'
import { MAX_VERSIONS, checkResumeConsent, deleteResume, fetchResumeBlob, listResumes, readResumeConsent, setResumeConsent, type ResumeMeta } from './resumeApi'
import { fill } from './resumeCopy'
import { understoodCopy } from '../../camino/understood/understoodCopy'
import { REVIEW_ROUTE } from '../../camino/caminoApi'
import './resumeUpdate.css'

type Phase = 'loading' | 'ready' | 'error'
const CONTEXT_PATH = '/app/onboarding'
const UPDATE_PATH = '/app/context/resumes/update' // ES-110: «Actualizar mi hoja de vida»

export function ResumesPage() {
  const { t, lang } = useLanguage()
  const [phase, setPhase] = useState<Phase>('loading')
  const [items, setItems] = useState<ResumeMeta[]>([])
  const [max, setMax] = useState(MAX_VERSIONS)
  const [consent, setConsent] = useState(false)
  const [confirm, setConfirm] = useState<{ kind: 'delete'; item: ResumeMeta } | { kind: 'withdraw' } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [alert, setAlert] = useState('')
  const [unsure, setUnsure] = useState(false) // ES-248: el retiro de la autorización quedó incierto: «Comprobar» relee el estado real

  const apply = useCallback((data: Awaited<ReturnType<typeof listResumes>>, granted: boolean) => {
    if (!data) { setPhase('error'); return }
    setItems(data.resumes); setMax(data.maxVersions); setConsent(granted); setPhase('ready')
  }, [])
  // Recarga desde un manejador (reintentar, tras borrar): muestra «cargando» y vuelve a pedir.
  const load = useCallback(async () => { setPhase('loading'); apply(await listResumes(), await readResumeConsent()) }, [apply])
  // Carga inicial: el estado ya parte en «cargando»; solo se actualiza cuando llega la respuesta.
  useEffect(() => {
    let alive = true
    void Promise.all([listResumes(), readResumeConsent()]).then(([data, granted]) => { if (alive) apply(data, granted) })
    return () => { alive = false }
  }, [apply])
  const date = (iso: string) => new Date(iso).toLocaleDateString(lang === 'en' ? 'en' : 'es', { day: 'numeric', month: 'short', year: 'numeric' })
  const ask = (next: NonNullable<typeof confirm>) => { setConfirm(next); setAlert(''); setMessage('') }
  const close = () => setConfirm(null) // ES-308: el <Dialog> de Cartografía devuelve el foco a quien abrió la confirmación (y atrapa Tab, cierra con Esc)

  async function open(item: ResumeMeta, download: boolean) {
    setAlert('')
    const blob = await fetchResumeBlob(item.id)
    if (!blob) { setAlert(t('resume_open_error')); return }
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
    if (download) { const a = document.createElement('a'); a.href = url; a.download = `hoja-de-vida-v${item.version}.pdf`; a.click() } else window.open(url, '_blank', 'noopener')
    window.setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  async function confirmDelete(item: ResumeMeta) {
    setBusy(true)
    const result = await deleteResume(item.id)
    if (result === 'rejected') { setBusy(false); setAlert(t('resume_delete_error')); return } // respuesta definitiva: no se borró
    if (result === 'deleted') { setBusy(false); setConfirm(null); setMessage(t('resume_deleted_live')); await load(); return }
    // E304-1 / ES-327: respuesta perdida o dudosa. Se relee la lista y se dice lo que realmente hay (como al retirar la autorización).
    setPhase('loading'); const fresh = await listResumes(); setBusy(false); setConfirm(null)
    if (!fresh) { apply(null, consent); return } // no se pudo releer: pantalla de error con «Reintentar»; no se afirma nada
    apply(fresh, consent)
    if (fresh.resumes.some(row => row.id === item.id)) setAlert(t('resume_delete_error')); else setMessage(t('resume_deleted_live'))
  }
  // ES-248: retirar la autorización BORRA las hojas de vida (ES-109). Si la respuesta se pierde, el servidor pudo haberlo hecho: se relee el estado real antes de decir algo.
  async function verifyWithdraw() {
    setBusy(true); setAlert(''); setMessage('')
    const real = await checkResumeConsent()
    setBusy(false)
    if (real === 'unknown') { setUnsure(true); setAlert(t('resume_withdraw_unsure')); return }
    if (real === 'not_granted') { setUnsure(false); setConfirm(null); setMessage(t('resume_withdrawn_live')); await load(); return }
    setUnsure(true); setConfirm(null); setAlert(t('resume_withdraw_not_seen')); await load()
  }
  async function confirmWithdraw() {
    setBusy(true); setUnsure(false)
    const result = await setResumeConsent(false)
    setBusy(false)
    if (result === 'rejected') { setAlert(t('resume_withdraw_error')); return } // respuesta definitiva: no se retiró
    if (result === 'uncertain') { setConfirm(null); await verifyWithdraw(); return }
    setConfirm(null); setMessage(t('resume_withdrawn_live')); await load()
  }

  const who = (item: ResumeMeta) => fill(t('resume_version'), { n: item.version })
  const dialogOpen = confirm !== null
  const dialogTitle = confirm?.kind === 'delete' ? fill(t('resume_delete_title'), { n: confirm.item.version, date: date(confirm.item.createdAt) }) : t('resume_withdraw_confirm_title')
  const dialogBody = confirm?.kind === 'delete' ? t('resume_delete_body') : t('resume_withdraw_confirm_body')
  const dialogYes = confirm?.kind === 'delete' ? t('resume_delete_yes') : t('resume_withdraw_yes')
  const dialogGo = () => { if (confirm?.kind === 'delete') void confirmDelete(confirm.item); else void confirmWithdraw() }

  return (
    <PersonV7Screen title={t('resume_hist_title')} lead={t('resume_hist_private')}>
      <PrivacyDetailsLink />{/* ES-541: arriba, en la parte estable de la pantalla (CLS a 390 px) */}
      <Notice text={message} />
      <Notice error text={alert} />
      {unsure && <Actions><Button variant="ghost" disabled={busy} onClick={() => void verifyWithdraw()}>{t('resume_check')}</Button></Actions>}

      {phase === 'loading' && <p className="pv-hint" role="status">{t('resume_hist_loading')}</p>}
      {phase === 'error' && <><Notice error text={t('resume_hist_error')} /><Actions><Button variant="ghost" onClick={() => void load()}>{t('resume_hist_retry')}</Button></Actions></>}

      {phase === 'ready' && <>
        <div className="pv-prim"><ButtonLink to={UPDATE_PATH}>{t('resume_update')}</ButtonLink><p className="pv-hint">{t('resume_update_help')}</p>{items.length > 0 && <ButtonLink variant="ghost" to={REVIEW_ROUTE}>{understoodCopy[lang === 'en' ? 'en' : 'es'].openFromResumes}</ButtonLink>}</div>
        <Card title={t('resume_hist_versions')} titleId="rs-versions" aside={<Chip>{fill(t('resume_hist_count'), { n: items.length, max })}</Chip>}>
          {items.length === 0 ? <p>{t('resume_hist_empty')}</p> : <ul className="pv-vl" aria-label={t('resume_hist_versions')}>{items.map((item, index) => <li className="pv-vi" key={item.id}>
            <div className="pv-vi__t"><strong>{who(item)}</strong>{index === 0 && <Chip ok symbol="✓">{t('resume_current')}</Chip>}</div>
            <small className="pv-hint">{date(item.createdAt)} · PDF · {Math.max(1, Math.round(item.size / 1024))} KB</small>
            <Actions row>
              <Button variant="ghost" disabled={busy} aria-label={`${t('resume_view')}: ${who(item)}`} onClick={() => void open(item, false)}>{t('resume_view')}</Button>
              <Button variant="ghost" disabled={busy} aria-label={`${t('resume_download')}: ${who(item)}`} onClick={() => void open(item, true)}>{t('resume_download')}</Button>
              <Button variant="ghost" disabled={busy} aria-label={`${t('resume_delete')}: ${who(item)}`} onClick={() => ask({ kind: 'delete', item })}>{t('resume_delete')}</Button>
            </Actions></li>)}</ul>}
        </Card>

        {consent && <Card title={t('resume_withdraw_title')} titleId="rs-withdraw"><p>{t('resume_withdraw_body')}</p>
          <Actions><Button variant="danger" disabled={busy} onClick={() => ask({ kind: 'withdraw' })}>{t('resume_withdraw')}</Button></Actions></Card>}
      </>}
      {/* Fuera de «ready»: el diálogo sigue montado mientras se recarga la lista tras borrar o retirar. */}
      <Dialog open={dialogOpen} onClose={() => { if (!busy) close() }} title={dialogTitle}
        actions={<>
          <Button variant="ghost" disabled={busy} onClick={close}>{t('resume_cancel_btn')}</Button>
          <Button variant="danger" disabled={busy} onClick={dialogGo}>{dialogYes}</Button>
        </>}>
        <p>{dialogBody}</p>
      </Dialog>
      <p className="pv-back"><TextLink to={CONTEXT_PATH}>{t('resume_back_context')}</TextLink></p>
    </PersonV7Screen>
  )
}

