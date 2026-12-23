/* ============================================================================
 *  fun.ts — the playful numbers: vibe badges, awards, rankings.
 *  Everything is derived from the ratings, so there's nothing new to store.
 * ========================================================================== */
import type { Review, Teacher, TeacherStats } from '../types'
import { computeStats } from './stats'

export interface Vibe { emoji: string; label: string; blurb: string }

/** One-line personality for a teacher, from their averages. */
export function vibe(s: TeacherStats): Vibe | null {
  if (!s.count || s.overall == null || s.difficulty == null || s.workload == null) return null
  if (s.overall >= 4 && s.difficulty >= 4) return { emoji: '🔥', label: 'Tough but worth it', blurb: "Hard class, but students say it pays off." }
  if (s.overall >= 4 && s.difficulty <= 2.5) return { emoji: '😎', label: 'Chill & great', blurb: 'Well taught and not too stressful.' }
  if (s.overall >= 4) return { emoji: '⭐', label: 'Fan favourite', blurb: 'Students rate them highly.' }
  if (s.overall <= 2.5 && s.difficulty >= 4) return { emoji: '🧗', label: 'Survival mode', blurb: 'Hard, and students found it rough going.' }
  if (s.overall <= 2.5) return { emoji: '😬', label: 'Mixed bag', blurb: 'Reviews are on the low side. Read them first.' }
  if (s.workload >= 4.5) return { emoji: '📚', label: 'Homework machine', blurb: 'Expect a lot of work outside class.' }
  return { emoji: '👍', label: 'Solid pick', blurb: 'Steady reviews, no big surprises.' }
}

/** Overall 1–5 mapped onto the IB 1–7 scale, rounded like a real grade. */
export const ibScore = (overall: number | null) => (overall == null ? null : Math.max(1, Math.min(7, Math.round((overall / 5) * 7))))

/** How much students disagree about a teacher (std. dev. of overall ratings). */
export function spread(reviews: Review[]): number | null {
  if (reviews.length < 2) return null
  const m = reviews.reduce((a, r) => a + r.overall, 0) / reviews.length
  return Math.sqrt(reviews.reduce((a, r) => a + (r.overall - m) ** 2, 0) / reviews.length)
}

export function spreadLabel(sd: number | null): { emoji: string; label: string } | null {
  if (sd == null) return null
  if (sd < 0.6) return { emoji: '🤝', label: 'Students agree' }
  if (sd < 1.2) return { emoji: '🤔', label: 'Opinions vary' }
  return { emoji: '🌶️', label: 'Love them or not' }
}

/**
 * "Easy 7" score, 0–100: high reported grades in a class that isn't rated hard
 * or heavy. Purely for fun — a low score isn't a bad teacher.
 */
export function easy7(s: TeacherStats): number | null {
  if (s.avgGrade == null || s.difficulty == null || s.workload == null) return null
  const grade = (s.avgGrade - 1) / 6 // 0..1
  const ease = (10 - s.difficulty - s.workload) / 8 // 0..1
  return Math.round(100 * (0.6 * grade + 0.4 * ease))
}

/** Is the teacher getting better or worse? Latest school year vs. all before it. */
export function trend(reviews: Review[]): { emoji: string; label: string } | null {
  const years = [...new Set(reviews.map((r) => r.year))].sort()
  if (years.length < 2) return null
  const latest = years[years.length - 1]
  const avg = (rs: Review[]) => rs.reduce((a, r) => a + r.overall, 0) / rs.length
  const diff = avg(reviews.filter((r) => r.year === latest)) - avg(reviews.filter((r) => r.year !== latest))
  if (diff >= 0.5) return { emoji: '📈', label: `Rated higher in ${latest}` }
  if (diff <= -0.5) return { emoji: '📉', label: `Rated lower in ${latest}` }
  return { emoji: '➡️', label: 'Steady over the years' }
}

/** Rank among teachers with reviews for the same subject, by that subject's reviews. */
export function subjectRanks(teacher: Teacher, allTeachers: Teacher[], reviewsFor: (id: string) => Review[]) {
  const mine = reviewsFor(teacher.id)
  return [...new Set(mine.map((r) => r.subject))]
    .map((subject) => {
      const board = allTeachers
        .filter((t) => t.school === teacher.school)
        .map((t) => ({ id: t.id, s: computeStats(reviewsFor(t.id).filter((r) => r.subject === subject)) }))
        .filter((x) => x.s.count > 0)
        .sort((a, b) => (b.s.overall ?? 0) - (a.s.overall ?? 0) || b.s.count - a.s.count)
      return { subject, rank: board.findIndex((x) => x.id === teacher.id) + 1, of: board.length }
    })
    .filter((x) => x.of > 1)
}
