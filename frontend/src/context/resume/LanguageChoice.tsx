// ES-531 (HU-05): idioma de la hoja y de la conversación. Selector ES | EN siempre visible en el paso 1 y aviso cuando se detectó otro idioma.
// El idioma activo de la plataforma es el que ya usan «Hablar» y la descarga: fijarlo aquí es fijarlos a ellos. Sin IA: la detección la hace el servidor.
import './register.ts' // ES-232: catálogo de textos de esta pantalla
type Lang = 'es' | 'en'
type Props = { t: (key: string) => string; lang: Lang; disabled: boolean; onChoose: (lang: Lang) => void; notice: { from: Lang; to: Lang; kept?: boolean } | null }


export function LanguageChoice({ t, lang, disabled, onChoose, notice }: Props) {
  return (
    <div className="rs-lang">
      <p className="rs-lang-title" id="rs-lang-title">{t('resume_lang_title')}</p>
      <div className="rs-lang-seg" role="group" aria-labelledby="rs-lang-title" aria-busy={disabled}>
        <button type="button" lang="es" className="elv-btn" aria-pressed={lang === 'es'} disabled={disabled} onClick={() => onChoose('es')}>{t('resume_lang_name_es')}</button>
        <button type="button" lang="en" className="elv-btn" aria-pressed={lang === 'en'} disabled={disabled} onClick={() => onChoose('en')}>{t('resume_lang_name_en')}</button>
      </div>
      <p className="rs-help">{t('resume_lang_hint')}</p>
      {notice && <div className="rs-lang-notice" role="status">
        {notice.kept
          ? <><span>{t(`resume_lang_kept_${notice.to}`)}</span>{' '}<button type="button" className="elv-btn elv-btn-ghost" onClick={() => onChoose(notice.to)}>{t(`resume_lang_switch_${notice.to}`)}</button></>
          : <><span>{t(`resume_lang_notice_${notice.to}`)}</span>{' '}<button type="button" className="elv-btn elv-btn-ghost" onClick={() => onChoose(notice.from)}>{t(`resume_lang_back_${notice.from}`)}</button></>}
      </div>}
    </div>
  )
}
