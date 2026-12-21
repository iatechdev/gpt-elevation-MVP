// ES-510: «Tus permisos» (/app/permisos). Un solo lugar para ver y cambiar lo que la IA puede leer: «Hablar» (insights_chat) y la hoja de vida (resume_ai_reading).
// Reutiliza los clientes de permisos del puente (ES-121) y de la hoja de vida (ES-109/248). El titular sale del token en el servidor: aquí nunca se envía un id de persona.
import '../context/resume/register.ts' // textos de la hoja de vida (catálogo perezoso, ES-232)
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '../i18n/useLanguage'
import { Actions, Button, ButtonLink, Card, Chip, Dialog, Notice, PersonV7Screen } from '../space/personV7'
import { useSpaceToken } from '../space/hooks'
import { readPermissions, setPermission, SourcesError } from '../bridge/insightsApi'
import { checkResumeConsent, setResumeConsent } from '../context/resume/resumeApi'
import { STEP_ROUTES } from '../camino/caminoApi'
import { permisosCopy } from './permisosCopy'
import './permisos.css'

const backend = import.meta.env?.VITE_BACKEND_URL || ''
type Phase = 'loading' | 'ready' | 'error'
type Which = 'talk' | 'resume'
type Perms = { talk: boolean; resume: boolean }
type Msg = { text: string; error: boolean; title?: string } | null

export function PermisosPage() {
  const { lang: appLang, t } = useLanguage(); const lang = appLang === 'en' ? 'en' : 'es'; const c = permisosCopy(lang); const token = useSpaceToken()
  const [phase, setPhase] = useState<Phase>('loading'); const [perms, setPerms] = useState<Perms>({ talk: false, resume: false })
  const [busy, setBusy] = useState<Which | null>(null); const [msg, setMsg] = useState<Msg>(null)
  const [unsure, setUnsure] = useState<{ which: Which; want: boolean } | null>(null)
  const [confirmResume, setConfirmResume] = useState(false)
  const alive = useRef(true); const busyRef = useRef<Which | null>(null); const noticeBox = useRef<HTMLDivElement>(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const opts = useCallback(() => ({ baseUrl: backend, token }), [token])

  /** Lee el estado real. `silent`: sin pasar por «Cargando» (al volver a la pestaña o al comprobar). Devuelve null si no se pudo leer. */
  const read = useCallback(async (silent: boolean): Promise<Perms | null> => {
    if (!silent) setPhase('loading')
    try {
      const [talkMap, resume] = await Promise.all([readPermissions(opts()), checkResumeConsent()])
      if (resume === 'unknown') throw new Error('unknown')
      const next = { talk: talkMap.chat, resume: resume === 'granted' }
      if (alive.current) { setPerms(next); setPhase('ready') }
      return next
    } catch { if (alive.current && !silent) setPhase('error'); return null }
  }, [opts])
  useEffect(() => { void read(false) }, [read])
  // ES-168: al volver a la pestaña se relee el estado real (otra pestaña pudo cambiarlo). No pisa una decisión en curso.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible' && !busyRef.current) void read(true) }
    document.addEventListener('visibilitychange', onVisible); return () => document.removeEventListener('visibilitychange', onVisible)
  }, [read])
  // Foco: al aviso (éxito o error) cuando aparece.
  useEffect(() => { if (msg) noticeBox.current?.focus() }, [msg])

  const begin = (which: Which) => { busyRef.current = which; setBusy(which); setMsg(null); setUnsure(null) }
  const end = () => { busyRef.current = null; if (alive.current) setBusy(null) }
  const done = (text: string) => setMsg({ text, error: false })
  const failed = (error: unknown) => setMsg({ text: error instanceof SourcesError && error.kind === 'network' ? c.network : c.saveError, error: true })

  /** «Hablar»: autorizar o retirar. Si la respuesta se pierde (corte o 5xx) el servidor pudo aplicarlo: se relee antes de decir nada. */
  const changeTalk = async (want: boolean) => {
    if (busyRef.current) return
    begin('talk')
    try {
      await setPermission(opts(), 'chat', want)
      if (!alive.current) return
      setPerms(p => ({ ...p, talk: want })); done(want ? c.talkGranted : c.talkWithdrawn)
    } catch (error) {
      if (!alive.current) return
      const uncertain = error instanceof SourcesError && (error.kind === 'network' || error.kind === 'unavailable')
      if (!uncertain) { failed(error); return }
      const real = await read(true)
      if (!alive.current) return
      if (real && real.talk === want) done(want ? c.talkGranted : c.talkWithdrawn)
      else if (real) failed(error)
      else markUnsure({ which: 'talk', want })
    } finally { end() }
  }

  /** Hoja de vida: retirar BORRA las hojas de vida (servidor, ES-109). Mismo flujo y mismos textos que «Mis hojas de vida». */
  const withdrawResume = async () => {
    if (busyRef.current) return
    begin('resume')
    const result = await setResumeConsent(false)
    if (!alive.current) return
    if (result === 'rejected') { setMsg({ text: t('resume_withdraw_error'), error: true }); setConfirmResume(false); end(); return }
    if (result === 'ok') { setConfirmResume(false); setPerms(p => ({ ...p, resume: false })); done(t('resume_withdrawn_live')); end(); return }
    setConfirmResume(false)
    const real = await read(true)
    if (!alive.current) return
    if (real && !real.resume) done(t('resume_withdrawn_live'))
    else if (real) setMsg({ text: t('resume_withdraw_not_seen'), error: true })
    else markUnsure({ which: 'resume', want: false })
    end()
  }

  const verify = async () => {
    if (!unsure || busyRef.current) return
    const pending = unsure; begin(pending.which); setUnsure(pending)
    const real = await read(true)
    if (!alive.current) return
    const now = real ? (pending.which === 'talk' ? real.talk : real.resume) : null
    if (now === pending.want) { setUnsure(null); done(pending.which === 'talk' ? (pending.want ? c.talkGranted : c.talkWithdrawn) : t('resume_withdrawn_live')) }
    else if (now === null) setMsg({ text: unsureText(pending), error: true, title: c.unsure })
    else { setUnsure(null); setMsg({ text: pending.which === 'talk' ? c.saveError : t('resume_withdraw_not_seen'), error: true }) }
    end()
  }
  const markUnsure = (u: { which: Which; want: boolean }) => { setUnsure(u); setMsg({ text: unsureText(u), error: true, title: c.unsure }) }
  const unsureText = (u: { which: Which; want: boolean }) => u.which === 'resume' ? t('resume_withdraw_unsure') : u.want ? c.talkUnsureOn : c.talkUnsure

  const chip = (on: boolean) => on ? <Chip ok symbol="✓">{c.on}</Chip> : <Chip>{c.off}</Chip>
  return <PersonV7Screen eyebrow={c.eyebrow} title={c.title} lead={c.lead}>
    <div ref={noticeBox} tabIndex={-1} className="pm-notice">
      {msg ? <Notice error={msg.error} text={msg.title ? `${msg.title}. ${msg.text}` : msg.text} /> : <Notice text="" />}
      {unsure && <Actions><Button variant="ghost" disabled={busy !== null} onClick={() => void verify()}>{c.check}</Button></Actions>}
    </div>
    {phase === 'loading' && <div role="status" className="pm-loading"><p className="pv-hint">{c.loading}</p><div className="pm-skel" aria-hidden="true" /><div className="pm-skel" aria-hidden="true" /></div>}
    {phase === 'error' && <><Notice error text={c.loadError} /><Actions><Button variant="ghost" onClick={() => void read(false)}>{c.retry}</Button></Actions></>}
    {phase === 'ready' && <>
      <Card title={c.talkTitle} titleId="pm-talk" aside={chip(perms.talk)}>
        <p>{c.talkRead}</p><p>{c.talkAlso}</p><p className="pv-hint">{c.talkNotRead}</p>
        <Actions>{perms.talk
          ? <Button variant="ghost" aria-busy={busy === 'talk' || undefined} disabled={busy !== null} onClick={() => void changeTalk(false)}>{busy === 'talk' ? c.saving : c.withdraw}</Button>
          : <Button aria-busy={busy === 'talk' || undefined} disabled={busy !== null} onClick={() => void changeTalk(true)}>{busy === 'talk' ? c.saving : c.allow}</Button>}</Actions>
      </Card>
      <Card title={c.resumeTitle} titleId="pm-resume" aside={chip(perms.resume)}>
        <p>{t('resume_consent_label')}</p>
        {perms.resume
          ? <><p className="pv-hint">{t('resume_withdraw_body')}</p><Actions><Button variant="danger" aria-busy={busy === 'resume' || undefined} disabled={busy !== null} onClick={() => { setMsg(null); setUnsure(null); setConfirmResume(true) }}>{busy === 'resume' ? c.saving : t('resume_withdraw')}</Button></Actions></>
          : <Actions><ButtonLink to={STEP_ROUTES.resume}>{c.uploadResume}</ButtonLink></Actions>}
      </Card>
    </>}
    <Dialog open={confirmResume} onClose={() => { if (busyRef.current !== 'resume') setConfirmResume(false) }} title={t('resume_withdraw_confirm_title')}
      actions={<>
        <Button variant="ghost" disabled={busy === 'resume'} onClick={() => setConfirmResume(false)}>{t('resume_cancel_btn')}</Button>
        <Button variant="danger" disabled={busy === 'resume'} onClick={() => void withdrawResume()}>{busy === 'resume' ? c.saving : t('resume_withdraw_yes')}</Button>
      </>}><p>{t('resume_withdraw_confirm_body')}</p></Dialog>
  </PersonV7Screen>
}
