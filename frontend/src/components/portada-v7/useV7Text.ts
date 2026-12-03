// ES-425: textos de la portada v7 (claves `landing.portada.*` nuevas y compartidas) con lo que edite superadministración.
// Una sola petición por idioma para todas las secciones que usen este hook. Solo lo importan componentes de la v7 (carga diferida).
import { useEffect, useState } from 'react'
import { loadLandingContent, type LandingLanguage, type LandingValues } from '../../content/landingContent'
import { landingV7Text } from '../../content/landingV7Content'
import { useLanguage } from '../../i18n/useLanguage'

const requests = new Map<LandingLanguage, Promise<LandingValues>>()
const load = (lang: LandingLanguage) => {
  let request = requests.get(lang)
  if (!request) {
    request = loadLandingContent(lang).then(values => { if (!Object.keys(values).length) requests.delete(lang); return values }) // un fallo no se guarda
    requests.set(lang, request)
  }
  return request
}

export function useV7Text() {
  const { lang } = useLanguage()
  const [loaded, setLoaded] = useState<{ lang: LandingLanguage; values: LandingValues } | null>(null)
  useEffect(() => {
    let current = true
    void load(lang).then(values => { if (current) setLoaded({ lang, values }) })
    return () => { current = false }
  }, [lang])
  const values = loaded?.lang === lang ? loaded.values : null // nunca el idioma anterior
  return (key: string) => landingV7Text(key, lang, values)
}
