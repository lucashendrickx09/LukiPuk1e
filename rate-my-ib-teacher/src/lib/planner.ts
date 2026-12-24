/* ============================================================================
 *  planner.ts — six subjects, their teachers, and what that adds up to.
 *  The plan is private: it's kept in this browser and never sent anywhere.
 * ========================================================================== */
import type { Review } from '../types'
import { computeStats } from './stats'
import { SUBJECT_GROUPS } from './subjects'

export interface Slot { subject: string; level: 'HL' | 'SL'; teacherId: string }
export const SLOTS = 6
const KEY = 'rmibt:plan'

const emptyPlan = (): Slot[] => Array.from({ length: SLOTS }, (_, i) => ({ subject: '', level: i < 3 ? 'HL' : 'SL', teacherId: '' }))

export function loadPlan(): Slot[] {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Slot[] | null
    if (Array.isArray(p) && p.length === SLOTS) return p
  } catch { /* fall through to an empty plan */ }
  return emptyPlan()
}
export const savePlan = (p: Slot[]) => localStorage.setItem(KEY, JSON.stringify(p))
export function clearPlan(): Slot[] {
  localStorage.removeItem(KEY)
  return emptyPlan()
}

/** Ratings for one slot: that level's reviews if there are any, else the subject's. */
export function slotStats(slot: Slot, reviews: Review[]) {
  const subject = reviews.filter((r) => r.subject === slot.subject)
  const level = subject.filter((r) => r.level === slot.level)
  return computeStats(level.length ? level : subject)
}

/** Weighted 1–5 pressure of the whole plan. HLs count for more hours than SLs. */
export function pressure(rows: { slot: Slot; stats: ReturnType<typeof slotStats> }[]): number | null {
  const known = rows.filter((r) => r.stats.count > 0)
  if (!known.length) return null
  const w = (s: Slot) => (s.level === 'HL' ? 1.5 : 1)
  return known.reduce((n, r) => n + (w(r.slot) * (r.stats.difficulty! + r.stats.workload!)) / 2, 0) / known.reduce((n, r) => n + w(r.slot), 0)
}

export function pressureLabel(p: number): { emoji: string; label: string; blurb: string } {
  if (p < 2.3) return { emoji: '🏖️', label: 'Beach holiday', blurb: 'Looks very manageable. Room for a big EE or lots of CAS.' }
  if (p < 3) return { emoji: '🚶', label: 'Comfortable walk', blurb: 'A balanced plan with some breathing space.' }
  if (p < 3.6) return { emoji: '🏃', label: 'Steady run', blurb: 'Normal IB busy. Stay on top of deadlines.' }
  if (p < 4.2) return { emoji: '🧗', label: 'Mountain climb', blurb: 'Demanding. Start your IAs early.' }
  return { emoji: '🌋', label: 'Volcano', blurb: 'Very intense. Make sure you really want every one of these.' }
}

const groupOf = (subject: string) => SUBJECT_GROUPS.findIndex((g) => g.subjects.includes(subject)) + 1

/** The usual diploma rules, as a checklist. Schools and special cases differ. */
export function checks(plan: Slot[]): { ok: boolean; label: string }[] {
  const picked = plan.filter((s) => s.subject)
  const groups = picked.map((s) => groupOf(s.subject))
  // Environmental Systems & Societies can count as either group 3 or 4.
  const ess = picked.some((s) => s.subject === 'Environmental Systems & Societies')
  const has = (g: number) => groups.includes(g)
  const hl = picked.filter((s) => s.level === 'HL').length
  const out = [
    { ok: picked.length === SLOTS && new Set(picked.map((s) => s.subject)).size === SLOTS, label: 'Six different subjects' },
    { ok: hl === 3 || hl === 4, label: `3 or 4 HLs (you have ${hl})` },
    { ok: has(1), label: 'A Language A' },
    { ok: has(2) || groups.filter((g) => g === 1).length > 1, label: 'A second language' },
    { ok: has(3) || ess, label: 'An Individuals & Societies subject' },
    { ok: has(4), label: 'A science' },
    { ok: groups.filter((g) => g === 5).length === 1, label: 'One maths' },
  ]
  const abInitioHl = picked.find((s) => s.subject.includes('ab initio') && s.level === 'HL')
  if (abInitioHl) out.push({ ok: false, label: `${abInitioHl.subject} is SL only` })
  return out
}
