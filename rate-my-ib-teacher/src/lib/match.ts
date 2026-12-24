/* ============================================================================
 *  match.ts — "which teacher suits me?" A small, explainable score:
 *  every answer sets a target (or a weight) for some ratings, and a teacher's
 *  match is how close their averages are, weighted, from 0 to 100.
 * ========================================================================== */
import type { Review } from '../types'
import { funAvg } from './fun'
import { computeStats } from './stats'

export interface Question {
  key: 'challenge' | 'homework' | 'priority' | 'mood'
  title: string
  options: { value: string; emoji: string; label: string }[]
}

export const QUESTIONS: Question[] = [
  { key: 'challenge', title: 'How hard do you want to be pushed?', options: [
    { value: 'hard', emoji: '🔥', label: 'Push me hard' },
    { value: 'mid', emoji: '⚖️', label: 'Somewhere in the middle' },
    { value: 'easy', emoji: '🌊', label: 'Keep it gentle' },
  ] },
  { key: 'homework', title: 'How do you feel about homework?', options: [
    { value: 'lots', emoji: '📚', label: 'Bring it on' },
    { value: 'some', emoji: '✏️', label: 'A normal amount' },
    { value: 'little', emoji: '🙅', label: 'As little as possible' },
  ] },
  { key: 'priority', title: 'What matters most to you?', options: [
    { value: 'clarity', emoji: '💡', label: 'Clear explanations' },
    { value: 'feedback', emoji: '📝', label: 'IA / EE feedback' },
    { value: 'grade', emoji: '🎓', label: 'High grades' },
    { value: 'again', emoji: '💜', label: 'Students loved it' },
  ] },
  { key: 'mood', title: 'Pick a classroom mood', options: [
    { value: 'lively', emoji: '🎉', label: 'Funny and lively' },
    { value: 'calm', emoji: '🧘', label: 'Calm and relaxed' },
    { value: 'focused', emoji: '🎯', label: 'Serious and focused' },
  ] },
]

export type Answers = Partial<Record<Question['key'], string>>

export interface Match { pct: number; reasons: string[] }

const LEVEL: Record<string, number> = { hard: 4.5, mid: 3, easy: 1.5, lots: 4.5, some: 3, little: 1.5 }

/** null when there are no reviews to go on. */
export function matchTeacher(reviews: Review[], a: Answers): Match | null {
  if (!reviews.length) return null
  const s = computeStats(reviews)
  const parts: { value: number | null; target: number; weight: number; reason: string }[] = [
    { value: s.overall, target: 5, weight: 1, reason: 'Highly rated overall' },
  ]
  if (a.challenge) parts.push({ value: s.difficulty, target: LEVEL[a.challenge], weight: 2, reason: 'Right level of challenge' })
  if (a.homework) parts.push({ value: s.workload, target: LEVEL[a.homework], weight: 2, reason: 'Homework load you want' })
  if (a.priority === 'clarity') parts.push({ value: s.clarity, target: 5, weight: 3, reason: 'Explains things clearly' })
  if (a.priority === 'feedback') parts.push({ value: s.feedback, target: 5, weight: 3, reason: 'Useful IA / EE feedback' })
  // 1–7 grades and 0–100% are stretched onto the same 1–5 scale.
  if (a.priority === 'grade') parts.push({ value: s.avgGrade == null ? null : 1 + ((s.avgGrade - 1) * 4) / 6, target: 5, weight: 3, reason: 'High grades reported' })
  if (a.priority === 'again') parts.push({ value: s.takeAgainPct == null ? null : 1 + s.takeAgainPct / 25, target: 5, weight: 3, reason: 'Students would take them again' })
  if (a.mood === 'lively') {
    parts.push({ value: funAvg(reviews, 'humour'), target: 5, weight: 1, reason: 'Funny lessons' })
    parts.push({ value: funAvg(reviews, 'energy'), target: 5, weight: 1, reason: 'High-energy class' })
  }
  if (a.mood === 'calm') parts.push({ value: funAvg(reviews, 'chill'), target: 5, weight: 2, reason: 'Chill classroom' })
  if (a.mood === 'focused') {
    parts.push({ value: funAvg(reviews, 'chill'), target: 2, weight: 1, reason: 'Focused classroom' })
    parts.push({ value: funAvg(reviews, 'stories'), target: 1.5, weight: 1, reason: 'Sticks to the topic' })
  }

  // Ratings nobody filled in are left out rather than counted against them.
  const known = parts
    .filter((p): p is typeof p & { value: number } => p.value != null)
    .map((p) => ({ ...p, close: 1 - Math.abs(p.value - p.target) / 4 }))
  const weight = known.reduce((n, p) => n + p.weight, 0)
  return {
    pct: Math.round((100 * known.reduce((n, p) => n + p.close * p.weight, 0)) / weight),
    reasons: known.filter((p) => p.close >= 0.75).sort((x, y) => y.close * y.weight - x.close * x.weight).slice(0, 3).map((p) => p.reason),
  }
}
