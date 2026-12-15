import type { Review, TeacherStats } from '../types'

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

export function computeStats(reviews: Review[]): TeacherStats {
  const tagCounts = new Map<string, number>()
  const distribution = [0, 0, 0, 0, 0]
  for (const r of reviews) {
    for (const t of r.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1)
    distribution[Math.min(5, Math.max(1, Math.round(r.overall))) - 1]++
  }
  const grades = reviews.map((r) => r.grade).filter((g): g is number => g != null)
  return {
    count: reviews.length,
    overall: avg(reviews.map((r) => r.overall)),
    difficulty: avg(reviews.map((r) => r.difficulty)),
    workload: avg(reviews.map((r) => r.workload)),
    clarity: avg(reviews.map((r) => r.clarity)),
    feedback: avg(reviews.map((r) => r.feedback)),
    takeAgainPct: reviews.length
      ? Math.round((100 * reviews.filter((r) => r.would_take_again).length) / reviews.length)
      : null,
    avgGrade: avg(grades),
    topTags: [...tagCounts.entries()]
      .map(([tag, n]) => ({ tag, n }))
      .sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag))
      .slice(0, 4),
    distribution,
  }
}

export const fmt = (n: number | null, digits = 1) => (n == null ? '–' : n.toFixed(digits))

/** Colour band for a 1–5 "higher is better" score. */
export function qualityTone(n: number | null): string {
  if (n == null) return 'bg-slate-200 text-slate-600'
  if (n >= 4) return 'bg-emerald-500 text-white'
  if (n >= 3) return 'bg-amber-400 text-slate-900'
  return 'bg-rose-500 text-white'
}
