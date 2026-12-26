import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { LanguageContext, type Lang } from './context'
import { resolveInitialLang } from './resolveLang'
import { es } from './es'
import { en } from './en'
import { getCatalog, loadCatalog, subscribeCatalog } from './catalog'
import { interpolate, type Params } from './format'
import { lazyText } from './lazyCopy'
import { markLanguageChosen } from '../context/resume/languageChosen'

const translations: Record<string, Record<string, string>> = { es, en }

// El almacenamiento puede estar bloqueado (modo privado, datos del sitio bloqueados): la página debe seguir funcionando.
const readSavedLang = () => {
  try { return localStorage.getItem('elv_lang') } catch { return null }
}
const saveLang = (l: Lang) => {
  try { localStorage.setItem('elv_lang', l) } catch { /* sin persistencia */ }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => resolveInitialLang(readSavedLang(), navigator.language))

  // Semántica correcta para lectores de pantalla y traductores: <html lang> sigue al idioma elegido.
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const setLang = (l: Lang, source?: 'auto') => {
    if (source !== 'auto') markLanguageChosen() // el selector del encabezado, el de la hoja y «Idioma preferido» cuentan igual como elección de la persona
    setLangState(l)
    saveLang(l)
  }

  // ES-154: el catálogo completo (textos.json) se descarga para el idioma activo; mientras tanto valen los diccionarios actuales.
  useEffect(() => { void loadCatalog(lang) }, [lang])
  const catalog = useSyncExternalStore(subscribeCatalog, () => getCatalog(lang))

  const t = (key: string, params?: Params): string => interpolate(translations[lang][key] ?? lazyText(lang, key) ?? catalog?.[key] ?? key, params)

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}