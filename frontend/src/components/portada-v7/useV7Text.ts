// ES-424: textos de las secciones de la v7. Las claves nuevas viven en su propio JSON (ES-422) y `landingText` no las conoce: se resuelven con `landingV7Text`,
// que delega las claves compartidas. `values` son los textos editados en el CMS que ya pidió la portada (no se vuelve a pedir).
import { useLanguage } from '../../i18n/useLanguage'
import type { LandingValues } from '../../content/landingContent'
import { landingV7Text } from '../../content/landingV7Content'

export function useV7Text(values?: LandingValues | null): (key: string) => string {
  const { lang } = useLanguage()
  return (key: string) => landingV7Text(key, lang, values)
}
