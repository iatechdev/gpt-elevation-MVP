// ES-468: lógica pura de «Lo que entendimos» (se prueba en `npm test`). Las decisiones de la persona viven en la pantalla hasta que se guardan todas juntas.
export type FactKind = 'experience' | 'education' | 'skill' | 'language' | 'achievement' | 'summary'
export type FactStatus = 'suggested' | 'confirmed' | 'corrected'
export type FactValue = Record<string, string | number | boolean | null>
export type Fact = { id: number; kind: FactKind; origin: 'resume' | 'person'; status: FactStatus; value: FactValue; original: FactValue | null; version: number; needsReview?: boolean }
export type Decision = { action: 'confirm' } | { action: 'remove' } | { action: 'correct'; value: FactValue }
export type Decisions = Readonly<Record<number, Decision>>
export type Change = { id: number; expectedVersion: number; action: Decision['action']; value?: FactValue }

/** El campo que la persona corrige con sus palabras, por tipo de dato, con el mismo tope que valida el servidor. */
export const MAIN_FIELD: Record<FactKind, { key: string; max: number }> = {
  experience: { key: 'role', max: 120 }, education: { key: 'title', max: 160 }, skill: { key: 'name', max: 60 }, language: { key: 'name', max: 40 }, achievement: { key: 'text', max: 500 }, summary: { key: 'text', max: 600 },
}
const KINDS = Object.keys(MAIN_FIELD)
const STATUSES: readonly unknown[] = ['suggested', 'confirmed', 'corrected']
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)

/** Lista de datos o null si la respuesta no tiene la forma esperada (se trata como error: nunca se inventa un dato). */
export function parseFacts(body: unknown): Fact[] | null {
  if (!isObject(body) || !Array.isArray(body.facts)) return null
  const facts: Fact[] = []
  for (const raw of body.facts as unknown[]) {
    if (!isObject(raw) || !Number.isSafeInteger(raw.id) || !Number.isSafeInteger(raw.version) || !KINDS.includes(raw.kind as string) || !STATUSES.includes(raw.status)) return null
    if ((raw.origin !== 'resume' && raw.origin !== 'person') || !isObject(raw.value) || typeof raw.value[MAIN_FIELD[raw.kind as FactKind].key] !== 'string') return null
    facts.push({ id: raw.id as number, kind: raw.kind as FactKind, origin: raw.origin, status: raw.status as FactStatus, value: raw.value as FactValue, original: isObject(raw.original) ? raw.original as FactValue : null, version: raw.version as number, ...(raw.needsReview === true ? { needsReview: true } : {}) })
  }
  return facts
}

/** ES-554: una línea ligada a una experiencia (lo que la hoja decía bajo su cargo). Va dentro de su experiencia, no suelta. */
export const isLine = (fact: Pick<Fact, 'kind' | 'value'>) => fact.kind === 'achievement' && Number.isSafeInteger(fact.value.experienceId)
/** Tope del campo que se corrige: el de una línea (300) es menor que el de un logro suelto (500), como valida el servidor. */
export const maxOf = (fact: Pick<Fact, 'kind' | 'value'>) => (isLine(fact) ? 300 : MAIN_FIELD[fact.kind].max)

export const mainText = (kind: FactKind, value: FactValue) => String(value[MAIN_FIELD[kind].key] ?? '')

/** Lo demás que se leyó junto al dato (empresa, años, institución, nivel), para mostrarlo debajo. */
export function detailText(kind: FactKind, value: FactValue, current: string): string {
  const parts: (string | number | boolean | null | undefined)[] = []
  if (kind === 'experience') {
    parts.push(value.organization)
    const end = value.isCurrent ? current : value.endYear
    parts.push(value.startYear && end ? `${value.startYear}–${end}` : value.startYear || end)
  } else if (kind === 'education') parts.push(value.institution, value.year)
  else if (kind === 'language') parts.push(value.level)
  return parts.filter(Boolean).join(' · ')
}

export type ShownStatus = FactStatus | 'removed'
export type Shown = { status: ShownStatus; value: FactValue; before: FactValue | null }

/** Cómo se ve un dato con lo decidido en la pantalla aplicado encima de lo guardado. */
export function shownFact(fact: Fact, decision: Decision | undefined): Shown {
  // Un dato «para revisión» (su hoja se borró o se retiró el permiso) se muestra por revisar hasta que la persona lo confirme, lo corrija o lo quite.
  if (!decision && fact.needsReview) return { status: 'suggested', value: fact.value, before: null }
  if (!decision) return { status: fact.status, value: fact.value, before: fact.status === 'corrected' ? fact.original : null }
  if (decision.action === 'remove') return { status: 'removed', value: fact.value, before: null }
  if (decision.action === 'confirm') return { status: fact.original ? 'corrected' : 'confirmed', value: fact.value, before: fact.original }
  if (fact.origin === 'person') return { status: 'confirmed', value: decision.value, before: null }
  const base = fact.original ?? fact.value
  const same = mainText(fact.kind, base) === mainText(fact.kind, decision.value)
  return same ? { status: 'confirmed', value: decision.value, before: null } : { status: 'corrected', value: decision.value, before: base }
}

/** El valor que se envía al corregir: el dato completo con solo el campo principal cambiado. null si quedó vacío. */
export function correctedValue(fact: Fact, text: string): FactValue | null {
  const clean = text.trim()
  return clean ? { ...fact.value, [MAIN_FIELD[fact.kind].key]: clean } : null
}

export function counts(facts: readonly Fact[], decisions: Decisions) {
  let passing = 0; let toReview = 0
  for (const fact of facts) {
    const { status } = shownFact(fact, decisions[fact.id])
    if (status === 'suggested') toReview += 1; else if (status !== 'removed') passing += 1
  }
  return { passing, toReview }
}

export function changesOf(facts: readonly Fact[], decisions: Decisions): Change[] {
  return facts.flatMap(fact => {
    const decision = decisions[fact.id]
    return decision ? [{ id: fact.id, expectedVersion: fact.version, ...decision }] : []
  })
}

// Comparación de valores como los deja el servidor: texto sin espacios de más; null y ausente son lo mismo. Ante la duda, no coincide.
const comparable = (item: FactValue[string] | undefined) => typeof item === 'string' ? (item.normalize('NFC').replace(/[ \t]+/g, ' ').trim() || null) : item ?? null
const sameValue = (a: FactValue, b: FactValue) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every(key => comparable(a[key]) === comparable(b[key]))

/**
 * Tras una respuesta perdida, qué se puede afirmar al releer:
 * 'saved' = el servidor tiene exactamente lo enviado (acción Y valor); 'untouched' = nadie tocó esos datos, así que no se guardó nada;
 * 'changed' = esos datos están de otra manera (otra pestaña o dispositivo): que la versión haya subido no dice que haya subido con ESTO.
 */
export function afterLostResponse(loaded: readonly Fact[], fresh: readonly Fact[], changes: readonly Change[]): 'saved' | 'untouched' | 'changed' {
  const find = (list: readonly Fact[], id: number) => list.find(fact => fact.id === id)
  const applied = changes.every(change => {
    const row = find(fresh, change.id)
    if (change.action === 'remove') return !row
    const expected = change.action === 'correct' ? change.value : find(loaded, change.id)?.value
    return Boolean(row && expected) && row!.version === change.expectedVersion + 1 && row!.status !== 'suggested' && sameValue(row!.value, expected!)
  })
  if (applied) return 'saved'
  return changes.every(change => find(fresh, change.id)?.version === change.expectedVersion) ? 'untouched' : 'changed'
}

// ── ES-532 (HU-09): «Agregar nueva experiencia» ────────────────────────────────────────────────────────────────────────────────────
export type NewExperienceForm = { role: string; organization: string; startYear: string; endYear: string; isCurrent: boolean }
export const EMPTY_EXPERIENCE: NewExperienceForm = { role: '', organization: '', startYear: '', endYear: '', isCurrent: false }
export type NewExperienceError = 'role' | 'years'
const MIN_YEAR = 1950
/** Valida como el servidor (cargo obligatorio ≤120, organización ≤120, años enteros 1950–año actual, inicio ≤ fin, «actual» sin año de fin). */
export function validateNewExperience(form: NewExperienceForm, currentYear: number): { value: FactValue | null; errors: NewExperienceError[] } {
  const errors: NewExperienceError[] = []
  const role = form.role.trim().replace(/[ \t]+/g, ' ')
  if (!role || role.length > MAIN_FIELD.experience.max) errors.push('role')
  const parse = (text: string): number | null | 'bad' => {
    const clean = text.trim()
    if (!clean) return null
    if (!/^\d{4}$/.test(clean)) return 'bad'
    const year = Number(clean)
    return year < MIN_YEAR || year > currentYear ? 'bad' : year
  }
  const startYear = parse(form.startYear); const endYear = form.isCurrent ? null : parse(form.endYear)
  if (startYear === 'bad' || endYear === 'bad' || (typeof startYear === 'number' && typeof endYear === 'number' && startYear > endYear)) errors.push('years')
  if (errors.length) return { value: null, errors }
  const organization = form.organization.trim().replace(/[ \t]+/g, ' ')
  return { value: { role, organization: organization && organization.length <= 120 ? organization : null, startYear: startYear as number | null, endYear: endYear as number | null, isCurrent: form.isCurrent }, errors }
}
export const organizationTooLong = (form: NewExperienceForm) => form.organization.trim().length > 120
