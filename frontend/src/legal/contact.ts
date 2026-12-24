// ES-528 · HU-04 (PRD v2): UNA sola fuente del contacto del piloto para toda la interfaz (aviso de privacidad, términos y borrado de datos en la landing).
// El valor oficial AÚN NO está confirmado: `DEFAULT_CONTACT_EMAIL` es el que ya se mostraba en privacidad y términos (no cambia lo visible). Cuando se confirme, se cambia
// AQUÍ o se define VITE_PILOT_CONTACT (correo o https) y todas las pantallas coinciden. Los documentos legales publicados desde el servidor (/api/legal/*) tienen su propio texto en la base de datos.
export const DEFAULT_CONTACT_EMAIL = 'mauricio.roldan@iatech.com.co'

/** Valida el contacto (correo o https). Sin valor válido → null: nunca se inventa. */
export function pilotContact(raw: unknown): { href: string; label: string } | null {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value || value.length > 200) return null
  if (/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(value)) return { href: `mailto:${value}`, label: value }
  try { const url = new URL(value); if (url.protocol === 'https:') return { href: url.toString(), label: url.host } } catch { /* no es una dirección */ }
  return null
}

/** Lo que definió el equipo por VITE_PILOT_CONTACT, o null si no hay valor válido (la landing entonces solo manda a «Mis datos»). */
export const configuredContact = (raw: unknown = import.meta.env?.VITE_PILOT_CONTACT) => pilotContact(raw)

/** Correo para los textos legales: el configurado si es un correo; si no, el vigente de siempre. */
export function legalContactEmail(raw: unknown = import.meta.env?.VITE_PILOT_CONTACT): string {
  const configured = pilotContact(raw)
  return configured && configured.href.startsWith('mailto:') ? configured.label : DEFAULT_CONTACT_EMAIL
}
