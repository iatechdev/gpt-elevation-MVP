// ES-540: lógica pura del objetivo y del contexto de «Hablar» (borradores, etiquetas y qué se envía). Sin React: se prueba aparte.
import { mainText } from '../understood/understoodLogic'
import type { ContextKind, GoalKind, PlanInput, PlanResult, TalkFact, TalkPlan } from './talkApi'
import type { TalkPlanCopy } from './talkPlanCopy'

export type GoalDraft = { kind: GoalKind | null; text: string }
export type ContextDraft = { kind: ContextKind | null; factId: number | null }
export const GOAL_MAX = 300
export type SavePlan = { (input: PlanInput): Promise<PlanResult> }

export const fill = (text: string, values: Record<string, string>) => Object.entries(values).reduce((out, [key, value]) => out.replace(`{${key}}`, value), text)
export function experienceLabel(fact: TalkFact, p: TalkPlanCopy): string {
  const v = fact.value; const end = v.isCurrent ? p.present : v.endYear
  const range = v.startYear && end ? `${v.startYear}–${end}` : String(v.startYear || end || '')
  return [mainText(fact.kind, v), v.organization ? String(v.organization) : '', range].filter(Boolean).join(' · ')
}
export const goalLabel = (plan: TalkPlan | null, p: TalkPlanCopy) => plan?.goalText || (plan?.goalKind ? p.kinds[plan.goalKind] : '')
export const draftOfGoal = (plan: TalkPlan | null): GoalDraft => ({ kind: plan?.goalKind ?? null, text: plan?.goalText ?? '' })
export const goalInput = (draft: GoalDraft): PlanInput => ({ goal: { kind: draft.kind, text: draft.text.trim() || null } })
export const goalReady = (draft: GoalDraft) => draft.kind !== null || draft.text.trim().length > 0
export const contextReady = (draft: ContextDraft, suggestedId: number | null) =>
  draft.kind === 'none' || (draft.kind === 'suggested' && suggestedId !== null) || (draft.kind === 'other' && draft.factId !== null)
export const contextInput = (draft: ContextDraft, suggestedId: number | null): PlanInput => (draft.kind === 'none'
  ? { context: { kind: 'none' } }
  : { context: { kind: draft.kind as ContextKind, factId: (draft.kind === 'suggested' ? suggestedId : draft.factId) as number } })
