// ES-474: textos de la base visual del camino en el idioma activo.
import { useLanguage } from '../i18n/useLanguage'
import { caminoCopy, type CaminoCopy } from './copy'

export const useCaminoCopy = (): { c: CaminoCopy; lang: 'es' | 'en' } => {
  const { lang } = useLanguage()
  const code = lang === 'en' ? 'en' : 'es'
  return { c: caminoCopy[code], lang: code }
}
