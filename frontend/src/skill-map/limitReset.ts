// ES-526 (HU-02): cuando el límite de análisis se agota, el aviso dice cuándo se renueva SOLO si el servidor mandó una fecha válida (resetsAt del 429). Sin fecha, no se menciona.
/** Lee `resetsAt` de un cuerpo de error; devuelve null si falta o no es una fecha válida. */
export function readResetsAt(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null
  const value = (body as Record<string, unknown>).resetsAt
  return typeof value === 'string' && !Number.isNaN(new Date(value).getTime()) ? value : null
}

/** Frase de renovación con fecha y hora locales; '' si no hay fecha válida. `template` lleva {date}. */
export function renewalText(resetsAt: string | null | undefined, lang: 'es' | 'en', template: string): string {
  if (!resetsAt) return ''
  const date = new Date(resetsAt)
  if (Number.isNaN(date.getTime())) return ''
  return template.replace('{date}', date.toLocaleString(lang, { dateStyle: 'long', timeStyle: 'short' }))
}
