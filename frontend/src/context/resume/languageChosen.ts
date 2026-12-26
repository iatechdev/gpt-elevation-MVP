// ES-531 (HU-05): la persona manda sobre la detección. Si usó el selector (o «Volver a…», o «Idioma preferido»), un análisis nuevo no le cambia el idioma otra vez.
const KEY = 'elv_lang_chosen'
export function languageChosen(): boolean { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export function markLanguageChosen() { try { localStorage.setItem(KEY, '1') } catch { /* sin persistencia */ } }
