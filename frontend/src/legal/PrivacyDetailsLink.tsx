// ES-541 (auditoría UX-05): enlace a los detalles del tratamiento desde «Hablar» y «Hoja de vida». Diseño aprobado en el ticket (comentario 13514).
// No afirma nada propio: manda al aviso de privacidad vigente (/privacidad) y a «Tus permisos» (ES-510). Texto propio, fuera de talkCopy.ts.
import { Link } from 'react-router-dom'
import { useLanguage } from '../i18n/useLanguage'

export const privacyLinkCopy = {
  es: { lead: 'Quién ve tu información, qué procesa la IA y cómo borrarla:', privacy: 'Aviso de privacidad', permissions: 'Tus permisos', newTab: 'se abre en una pestaña nueva' },
  en: { lead: 'Who sees your information, what the AI processes and how to delete it:', privacy: 'Privacy notice', permissions: 'Your permissions', newTab: 'opens in a new tab' },
} as const

export const PRIVACY_NOTICE_ROUTE = '/privacidad'
export const PERMISSIONS_ROUTE = '/app/permisos'

export function PrivacyDetailsLink({ className = 'pv-hint' }: { className?: string }) {
  const { lang } = useLanguage(); const c = privacyLinkCopy[lang === 'en' ? 'en' : 'es']
  return (
    <p className={className} data-testid="privacy-details-link">
      {c.lead}{' '}
      <Link to={PRIVACY_NOTICE_ROUTE} target="_blank" rel="noopener noreferrer" className="pv-lk" style={{ textDecoration: 'underline' }}>{c.privacy}<span className="ac-sr"> ({c.newTab})</span></Link>
      {' · '}
      <Link to={PERMISSIONS_ROUTE} className="pv-lk" style={{ textDecoration: 'underline' }}>{c.permissions}</Link>
    </p>
  )
}
