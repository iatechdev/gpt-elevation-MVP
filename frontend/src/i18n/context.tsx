import { createContext } from 'react'
import { interpolate, type Params } from './format'

export type Lang = 'es' | 'en'

export interface LanguageContextType {
  lang: Lang
  /** `source: 'auto'` = lo aplica la app (detección de la hoja, idioma guardado al entrar); sin él cuenta como elección de la persona (ES-531). */
  setLang: (l: Lang, source?: 'auto') => void
  /** Acceso único por clave; `params` sustituye {name}, {n}… */
  t: (key: string, params?: Params) => string
}

export const LanguageContext = createContext<LanguageContextType>({
  lang: 'es',
  setLang: () => undefined,
  t: (key: string, params?: Params) => interpolate(key, params),
})