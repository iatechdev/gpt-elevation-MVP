// ES-510: textos ES/EN de «Tus permisos» (/app/permisos). NUEVOS (marcados para revisión del PO): título, lede, eyebrow, títulos de tarjeta, «Retirar permiso», avisos de «Hablar» y la línea de «Mis datos».
// Se reutilizan sin cambio: la descripción de «Hablar» (armarCopy), «Autorizado / No autorizado / Cargando… / No pudimos guardar… / Sin confirmar / Comprobar / No pudimos conectar…» (bridge/copy.ts)
// y los textos de la hoja de vida (resumeCopy.ts, vía t()).
import { armarCopy } from '../skill-map/armar/armarCopy.ts'
import { bridgeCopy } from '../bridge/copy.ts'

export type Lang = 'es' | 'en'
const own = {
  es: {
    eyebrow: 'Tu cuenta', title: 'Tus permisos', lead: 'Tú decides qué puede leer la IA. Puedes cambiar cada permiso cuando quieras.',
    talkTitle: 'Lo que respondes en «Hablar»', resumeTitle: 'Hoja de vida',
    noProfessional: 'A un profesional no llega nada.',
    // ES-513 — TEXTO NUEVO (revisión de Infra-Claude): el mismo permiso también sirve para «Dirección».
    talkAlso: 'El mismo permiso sirve para sugerirte hacia dónde apuntar tu hoja de vida: la IA usa lo que respondiste y los nombres de las capacidades que confirmaste. Si lo retiras, se borran las sugerencias guardadas.',
    allow: 'Autorizar', withdraw: 'Retirar permiso', saving: 'Guardando…', loadError: 'No pudimos cargar tus permisos.',
    talkGranted: 'Autorizaste usar lo que respondiste.',
    talkWithdrawn: 'Retiraste el permiso. La IA ya no lee lo que respondes en «Hablar».',
    talkUnsure: 'No pudimos confirmar si se retiró el permiso. Puede que la IA todavía pueda leer lo que respondes en «Hablar» hasta que lo compruebes.',
    talkUnsureOn: 'No pudimos confirmar si se autorizó el permiso. Comprueba antes de continuar.',
  },
  en: {
    eyebrow: 'Your account', title: 'Your permissions', lead: 'You decide what the AI can read. You can change each permission whenever you like.',
    talkTitle: 'What you answer in “Talk”', resumeTitle: 'Résumé',
    noProfessional: 'Nothing reaches a professional.',
    talkAlso: 'The same permission is used to suggest where your résumé could point: the AI uses what you answered and the names of the abilities you confirmed. If you withdraw it, saved suggestions are deleted.',
    allow: 'Allow', withdraw: 'Withdraw permission', saving: 'Saving…', loadError: 'We could not load your permissions.',
    talkGranted: 'You allowed using what you answered.',
    talkWithdrawn: 'You withdrew the permission. The AI no longer reads what you answer in “Talk”.',
    talkUnsure: 'We could not confirm whether the permission was withdrawn. The AI may still be able to read what you answer in “Talk” until you check.',
    talkUnsureOn: 'We could not confirm whether the permission was allowed. Check before continuing.',
  },
} as const

/** Una sola fuente para la descripción de «Hablar»: las mismas claves de «Armar tu mapa». */
export const permisosCopy = (lang: Lang) => {
  const a = armarCopy[lang]; const b = bridgeCopy[lang]
  return {
    ...own[lang],
    talkRead: a.consentRead, talkNotRead: `${a.points[0]} ${a.points[1]} ${own[lang].noProfessional}`,
    on: b.src_on, off: b.src_off, loading: b.src_loading, saveError: b.src_save_error, unsure: b.src_unsure, check: b.src_check, network: b.src_network, retry: b.retry, uploadResume: b.src_upload_resume,
  }
}
