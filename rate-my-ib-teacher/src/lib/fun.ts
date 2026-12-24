/* ============================================================================
 *  fun.ts — the playful side: fun ratings, reactions, vibe badges, rankings.
 * ========================================================================== */
import type { FunKey, ReactionKind, Review, Teacher, TeacherStats } from '../types'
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

/* ------------------------------ fun ratings ------------------------------ */
/** Optional 1–5 ratings in the review form. Keep them about the lessons. */
export const FUN_RATINGS: { key: FunKey; emoji: string; label: string; question: string; words: [string, string] }[] = [
  { key: 'humour', emoji: '😂', label: 'Humour', question: 'How funny are the lessons?', words: ['Strictly business', 'Comedy show'] },
  { key: 'energy', emoji: '⚡', label: 'Energy', question: "What's the energy like?", words: ['Nap time', 'Rocket launch'] },
  { key: 'stories', emoji: '📖', label: 'Story time', question: 'How much story time?', words: ['Sticks to the slides', 'Basically a podcast'] },
  { key: 'chill', emoji: '🧘', label: 'Chill', question: 'How chill is the classroom?', words: ['Boot camp', 'Zen garden'] },
  { key: 'quiz_risk', emoji: '🎲', label: 'Pop quiz danger', question: 'Pop quiz danger?', words: ['Never happens', 'Always be ready'] },
]

/** "This class is like…". Keys are mirrored in supabase/setup.sql. */
export const CLASS_LIKE: { key: string; emoji: string; label: string }[] = [
  { key: 'rollercoaster', emoji: '🎢', label: 'a rollercoaster' },
  { key: 'gym', emoji: '🏋️', label: 'a gym session' },
  { key: 'cafe', emoji: '☕', label: 'a cosy café' },
  { key: 'escape_room', emoji: '🧩', label: 'an escape room' },
  { key: 'podcast', emoji: '🎙️', label: 'a good podcast' },
  { key: 'documentary', emoji: '🎬', label: 'a documentary' },
  { key: 'marathon', emoji: '🏃', label: 'a marathon' },
  { key: 'sunday', emoji: '🛋️', label: 'a lazy Sunday' },
]
export const classLike = (key?: string | null) => CLASS_LIKE.find((c) => c.key === key) ?? null

/** Reactions on a review. Keys are mirrored in supabase/setup.sql. */
export const REACTIONS: { kind: ReactionKind; emoji: string; label: string }[] = [
  { kind: 'helpful', emoji: '👍', label: 'Helpful' },
  { kind: 'same', emoji: '🙋', label: 'Same here' },
  { kind: 'funny', emoji: '😂', label: 'Funny' },
  { kind: 'lifesaver', emoji: '🛟', label: 'Lifesaver' },
]
export const reactionTotal = (r: Review) => REACTIONS.reduce((n, x) => n + (r.reactions?.[x.kind] ?? 0), 0)

/** Average of one fun rating over the reviews that filled it in. */
export function funAvg(reviews: Review[], key: FunKey): number | null {
  const xs = reviews.map((r) => r[key]).filter((n): n is number => n != null)
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
}

/** The comparison most students picked, with how many picked it. */
export function topClassLike(reviews: Review[]) {
  return CLASS_LIKE.map((c) => ({ ...c, n: reviews.filter((r) => r.class_like === c.key).length }))
    .filter((c) => c.n > 0)
    .sort((a, b) => b.n - a.n)[0] ?? null
}

/** Reviews with a survival tip, best-liked first, then newest. */
export const withTips = (reviews: Review[]) =>
  reviews
    .filter((r) => r.tip)
    .sort((a, b) => reactionTotal(b) - reactionTotal(a) || b.created_at.localeCompare(a.created_at))
