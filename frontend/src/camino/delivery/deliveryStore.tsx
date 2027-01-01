// ES-493: estado de «Entrega v2» en MEMORIA (no se guarda nada en el navegador: ni la traducción ni el contacto): sobrevive al cambiar de parte dentro de Entrega
// y se pierde al recargar o salir, como dice la maqueta («no guardamos la traducción»). Excepción (ES-534): la selección de qué entra (`exclude`) se guarda en el servidor, solo para su dueña o dueño, y se recupera al volver. Todo el contenido lo arma el servidor; aquí solo se elige qué entra y se revisa.
import { defaultAchievementExclusions } from './deliveryDefaults.ts'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SpaceError } from '../../space/api'
import { DirectionContext, isDirectionReviewError } from './directionContext'
import { entering, entryKey } from './origins'
import { downloadResume, EMPTY_CONTACT, NO_TERMS, readDelivery, readSelection, saveSelection, type SavedTerms, type Contact, type Delivery, type DeliveryLang, type PdfExtras } from './deliveryApi'
import { failureOf, fingerprint, proposeTranslation, reviewedItems, type Proposal, type TranslationFailure } from './deliveryTranslation'

export type Read = { status: 'loading' } | { status: 'error' } | { status: 'off' } | { status: 'ready'; delivery: Delivery }
export type TrState = 'none' | 'busy' | 'failed' | 'pending' | 'approved' | 'stale'
type Tr = { proposal: Proposal | null; edits: Record<string, string>; reviewed: boolean; fp: string; busy: boolean; failure: TranslationFailure | null; resetsAt: string }
export type SelectionLoad = 'loading' | 'ready' | 'failed'
export type SaveState = 'idle' | 'saving' | 'saved' | 'error' // ES-534
export type Download = { status: 'idle' } | { status: 'busy' } | { status: 'done' } | { status: 'error'; code: string }
const NO_TR: Tr = { proposal: null, edits: {}, reviewed: false, fp: '', busy: false, failure: null, resetsAt: '' }

export type DeliveryStore = ReturnType<typeof useDeliveryState>
const Ctx = createContext<DeliveryStore | null>(null)
// eslint-disable-next-line react-refresh/only-export-components -- gancho y proveedor del mismo almacén
export const useDelivery = () => { const v = useContext(Ctx); if (!v) throw new Error('DeliveryProvider'); return v }
export const DeliveryProvider = ({ children }: { children: ReactNode }) => { const v = useDeliveryState(); return <Ctx.Provider value={v}>{children}</Ctx.Provider> }

function useDeliveryState() {
  const [outLang, setOutLangState] = useState<DeliveryLang>('es')
  const [exclude, setExclude] = useState<string[]>([])
  // ES-534: la selección guardada llega del servidor ANTES de leer la vista previa y antes de guardar nada; si no llega, no se escribe encima de lo guardado.
  const [selLoad, setSelLoad] = useState<SelectionLoad>('loading')
  const [selAttempt, setSelAttempt] = useState(0)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [terms, setTermsState] = useState<SavedTerms>(NO_TERMS) // ES-544: cargo que busca y términos que marcó; se guardan junto a la selección
  const [termsVersion, setTermsVersion] = useState(0) // sube cuando lo guardado cambió: la vista previa se vuelve a leer (el servidor arma la hoja con lo guardado)
  const termsRef = useRef<SavedTerms>(NO_TERMS); const termsDirty = useRef(false)
  const dirty = useRef(false); const excludeRef = useRef<string[]>([]); const seenRef = useRef<string[]>([]); // seenRef: los logros que la pantalla mostró (ES-534)
  const selLoadRef = useRef<SelectionLoad>('loading')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null); const saveChain = useRef<Promise<void>>(Promise.resolve())
  const touched = useRef(false) // ES-530: la persona ya eligió qué entra; el valor por defecto de 6 logros no vuelve a tocar su selección
  const [profileOn, setProfileOn] = useState(true)
  const [contribOn, setContribOn] = useState(true)
  const [profileText, setProfileText] = useState<string | null>(null) // null = la frase fija del servidor
  const refreshDirection = useContext(DirectionContext)?.refresh ?? (() => undefined) // ES-558: si el servidor dice «dirección por revisar», se vuelve a leer la dirección y el bloqueo aparece
  const refreshRef = useRef(refreshDirection); refreshRef.current = refreshDirection
  const [read, setRead] = useState<Read>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [approveAi, setApproveAi] = useState(false)
  const [tr, setTr] = useState<Tr>(NO_TR)
  const [contact, setContact] = useState<Contact>(EMPTY_CONTACT)
  const [both, setBoth] = useState(false) // «Los dos»: dos PDF separados, cada uno con su botón y su estado
  const [downloads, setDownloads] = useState<Record<DeliveryLang, Download>>({ es: { status: 'idle' }, en: { status: 'idle' } })
  const setDownload = useCallback((d: Download) => setDownloads({ es: d, en: d }), []) // reinicia los dos
  const lock = useRef(false); const trAbort = useRef<AbortController | null>(null)
  const excludeKey = [...exclude].sort().join(',')
  useEffect(() => { excludeRef.current = exclude }, [exclude])
  useEffect(() => { selLoadRef.current = selLoad }, [selLoad])
  useEffect(() => { if (read.status === 'ready' && read.delivery.state === 'ready' && read.delivery.selection) seenRef.current = read.delivery.selection.stories.map(x => x.key) }, [read])

  useEffect(() => {
    const controller = new AbortController()
    readSelection(controller.signal).then(
      saved => { if (controller.signal.aborted) return; if (!dirty.current) setExclude(saved.exclude); if (!termsDirty.current) { setTermsState(saved.terms ?? NO_TERMS); termsRef.current = saved.terms ?? NO_TERMS }; setSelLoad('ready'); if (dirty.current) setSaveState('saving') }, // con cambios locales sin guardar (tras un fallo), manda lo que la persona acaba de elegir
      () => { if (!controller.signal.aborted) { setSelLoad('failed'); setSaveState('error') } },
    )
    return () => controller.abort()
  }, [selAttempt])

  const doSave = useCallback((keepalive = false) => {
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null }
    if (selLoadRef.current !== 'ready' || !dirty.current) return Promise.resolve()
    saveChain.current = saveChain.current.then(async () => {
      if (!dirty.current) return
      const sent = excludeRef.current; const shown = seenRef.current; const sentTerms = termsRef.current; const withTerms = termsDirty.current; dirty.current = false; termsDirty.current = false
      try { await saveSelection(sent, shown, undefined, keepalive, withTerms ? sentTerms : undefined); if (withTerms) setTermsVersion(n => n + 1); setSaveState(dirty.current ? 'saving' : 'saved') } catch { dirty.current = true; if (withTerms) termsDirty.current = true; setSaveState('error') }
    })
    return saveChain.current
  }, [])
  useEffect(() => {
    if (!dirty.current || selLoad !== 'ready') return
    setSaveState('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => { void doSave() }, 600)
  }, [exclude, selLoad, doSave])
  // El último cambio no se pierde al salir: se envía de inmediato (keepalive) al desmontar la pantalla y al cerrar o ocultar la página.
  useEffect(() => {
    const flush = () => { if (dirty.current && selLoadRef.current === 'ready') void doSave(true) }
    window.addEventListener('pagehide', flush)
    return () => { window.removeEventListener('pagehide', flush); flush() }
  }, [doSave])
  const retrySave = useCallback(() => { if (selLoadRef.current === 'ready') { setSaveState('saving'); void doSave() } else { setSelLoad('loading'); setSelAttempt(n => n + 1) } }, [doSave])

  useEffect(() => {
    if (selLoad === 'loading') return // primero la selección guardada: así no hay un destello con otra selección
    const controller = new AbortController()
    readDelivery(outLang, controller.signal, { enriched: true, profile: profileOn, contributions: contribOn, exclude }).then(
      delivery => { if (!controller.signal.aborted) setRead({ status: 'ready', delivery }) },
      error => { if (!controller.signal.aborted && isDirectionReviewError(error)) refreshRef.current() /* ES-558 */; if (!controller.signal.aborted) setRead(error instanceof SpaceError && (error.status === 404 || error.status === 403) ? { status: 'off' } : prev => (prev.status === 'ready' ? prev : { status: 'error' })) },
    )
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- exclude entra por su clave ordenada
  }, [outLang, profileOn, contribOn, excludeKey, attempt, selLoad, termsVersion])
  // ES-530: 1–2 páginas por defecto. La primera vez que llega la lista de logros, si hay más de 6 y la persona aún no eligió nada, entran los 6 más recientes (por creación: id mayor) y el resto queda fuera de la hoja pero en la lista para agregarlo. Se decide una sola vez.
  const defaultsDone = useRef(false)
  useEffect(() => {
    if (selLoad !== 'failed') return // con la selección guardada, el servidor ya resolvió el valor por defecto
    if (defaultsDone.current || read.status !== 'ready' || read.delivery.state !== 'ready' || !read.delivery.selection) return
    defaultsDone.current = true
    if (touched.current) return
    const older = defaultAchievementExclusions(read.delivery.selection.stories.map(x => x.key))
    if (older.length > 0) setExclude(older)
  }, [read, selLoad])
  useEffect(() => () => trAbort.current?.abort(), [])
  // ES-498: «Tu hoja se descargó» describe la elección anterior: al cambiar qué entra, el perfil o las tarjetas, deja de mostrarse.
  useEffect(() => { const clear = (d: Download): Download => (d.status === 'done' ? { status: 'idle' } : d); setDownloads(p => ({ es: clear(p.es), en: clear(p.en) })) }, [exclude, profileOn, contribOn, profileText])

  const fp = fingerprint({ enriched: true, excluded: exclude, sourceLang: 'es', targetLang: 'en' })
  const trState: TrState = tr.busy ? 'busy' : tr.proposal ? (tr.fp !== fp ? 'stale' : tr.reviewed ? 'approved' : 'pending') : tr.failure ? 'failed' : 'none'

  const reload = useCallback(() => { setRead(prev => (prev.status === 'ready' ? prev : { status: 'loading' })); setAttempt(n => n + 1) }, [])
  const setOutLang = useCallback((l: DeliveryLang) => { setOutLangState(l); setDownload({ status: 'idle' }) }, [setDownload])
  const chooseTarget = useCallback((t: DeliveryLang | 'both') => { if (t === 'both') setBoth(true); else { setBoth(false); setOutLangState(t) } setDownload({ status: 'idle' }) }, [setDownload])
  // ES-544: cambiar el cargo o los términos se guarda enseguida (no espera 600 ms): el servidor arma la vista previa y el PDF con lo guardado.
  const setTerms = useCallback((next: SavedTerms) => { termsRef.current = next; setTermsState(next); dirty.current = true; termsDirty.current = true; if (selLoadRef.current !== 'ready') { setSaveState('error'); return } setSaveState('saving'); void doSave() }, [doSave])
  const setKeys = useCallback((keys: string[], out: boolean) => { touched.current = true; dirty.current = true; setExclude(prev => { const s = new Set(prev); keys.forEach(k => (out ? s.add(k) : s.delete(k))); return [...s] }) }, [])

  const translate = useCallback(async () => {
    if (!approveAi || tr.busy) return
    trAbort.current?.abort(); const controller = new AbortController(); trAbort.current = controller
    setTr(t => ({ ...t, busy: true, failure: null })); const at = fp
    try {
      const proposal = await proposeTranslation('es', 'en', { enriched: true, exclude }, controller.signal)
      if (!controller.signal.aborted) setTr({ proposal, edits: {}, reviewed: false, fp: at, busy: false, failure: null, resetsAt: '' })
    } catch (error) {
      if (controller.signal.aborted) return
      if (isDirectionReviewError(error)) refreshRef.current() // ES-558
      const e = error instanceof SpaceError ? error : new SpaceError(0)
      setTr(t => ({ ...t, busy: false, failure: failureOf(e.status, e.code), resetsAt: e.resetsAt }))
    }
  }, [approveAi, tr.busy, fp, exclude])

  const setEdit = (id: string, text: string) => setTr(t => ({ ...t, edits: { ...t.edits, [id]: text }, reviewed: false }))
  const restore = (id: string) => setTr(t => { const edits = { ...t.edits }; delete edits[id]; return { ...t, edits, reviewed: false } })
  const approve = (on: boolean) => setTr(t => ({ ...t, reviewed: on && Boolean(t.proposal) }))

  const extrasFor = useCallback((lang: DeliveryLang): PdfExtras => {
    const out: PdfExtras = { enriched: true, exclude, contributions: { include: contribOn } }
    out.profile = profileOn ? (profileText !== null && profileText.trim() ? { include: true, text: profileText.trim() } : { include: true }) : { include: false }
    if (lang === 'en' && tr.proposal) out.translation = { sourceHash: tr.proposal.sourceHash, sourceLang: 'es', reviewed: true, items: reviewedItems(tr.proposal, tr.edits) }
    return out
  }, [exclude, contribOn, profileOn, profileText, tr.proposal, tr.edits])

  const needsEn = both || outLang === 'en'
  // ES-553: antes de descargar la persona ve «X de Y elementos entran» y lo confirma; si cambia la selección o el contenido, se pide de nuevo. Nada se guarda: es solo de esta pantalla.
  const [confirmedKey, setConfirmedKey] = useState('')
  const entry = useMemo(() => (read.status === 'ready' && read.delivery.state === 'ready' ? entering(read.delivery.document, read.delivery.selection) : null), [read])
  const currentKey = read.status === 'ready' && read.delivery.state === 'ready' && entry ? entryKey({ doc: read.delivery.document, exclude, profileOn, contribOn, profileText, lang: outLang }) : ''
  const entryConfirmed = entry === null || (currentKey !== '' && confirmedKey === currentKey && saveState !== 'saving')
  const entryChanged = entry !== null && confirmedKey !== '' && confirmedKey !== currentKey // estaba confirmado y lo que entra cambió
  const confirmEntry = useCallback((on: boolean) => setConfirmedKey(on ? currentKey : ''), [currentKey])
  const canDownloadLang = useCallback((lang: DeliveryLang) => entryConfirmed && (lang === 'es' || trState === 'approved'), [trState, entryConfirmed])
  const canDownload = canDownloadLang(both ? 'es' : outLang) // «Los dos»: el español nunca espera a la traducción
  const run = useCallback(async (lang: DeliveryLang = outLang) => {
    if (lock.current || !canDownloadLang(lang)) return
    lock.current = true; setDownloads(p => ({ ...p, [lang]: { status: 'busy' } }))
    try { await doSave(); if (termsDirty.current) throw new SpaceError(0, 'save_failed'); await downloadResume(lang, contact, extrasFor(lang)); setDownloads(p => ({ ...p, [lang]: { status: 'done' } })) }
    catch (error) {
      const e = error instanceof SpaceError ? error : null
      if (isDirectionReviewError(error)) refreshRef.current() // ES-558
      if (e && e.code === 'source_changed') setTr(t => ({ ...t, fp: 'stale' })) // el servidor ve datos distintos a los de la traducción
      setDownloads(p => ({ ...p, [lang]: { status: 'error', code: e ? e.code || String(e.status) : '' } }))
    } finally { lock.current = false }
  }, [outLang, canDownloadLang, contact, extrasFor, doSave])

  const download = downloads[both ? 'es' : outLang]
  return useMemo(() => ({
    outLang, setOutLang, exclude, setKeys, terms, setTerms, saveState, retrySave, profileOn, setProfileOn, contribOn, setContribOn, profileText, setProfileText, read, reload,
    entry, entryConfirmed, entryChanged, confirmEntry, approveAi, setApproveAi, tr, trState, translate, setEdit, restore, approve, contact, setContact, download, downloads, setDownload, run, canDownload, canDownloadLang, both, needsEn, chooseTarget,
  }), [entry, entryConfirmed, entryChanged, confirmEntry, outLang, setOutLang, exclude, setKeys, terms, setTerms, saveState, retrySave, profileOn, contribOn, profileText, read, reload, approveAi, tr, trState, translate, contact, downloads, download, run, canDownload, canDownloadLang, both, needsEn, chooseTarget, setDownload])
}
