import { lazy, Suspense } from 'react'
import { useLanguage } from '../i18n/useLanguage'
import { useLandingContent } from '../content/useLandingContent'

// ES-484: «/» es la landing del piloto (los cuatro pasos y cómo entrar). Reemplaza la portada de siempre y la v7 (ES-419, antes tras VITE_ENABLE_LANDING_V7),
// cuyos componentes quedan en el repositorio sin ruta; el marco público, la escena y los tokens --v7-* se reutilizan.
const LandingPilot = lazy(() => import('../components/landing-pilot/LandingPilot'))

export function LandingPage() {
  const { lang } = useLanguage()
  const landing = useLandingContent(lang)
  return <Suspense fallback={null}><LandingPilot lang={lang} values={landing.values} /></Suspense>
}
