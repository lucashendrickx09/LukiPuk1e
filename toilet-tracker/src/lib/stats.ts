import type { Fee, Photo, Review, Toilet, ToiletSummary, Verdict, Verification, VerifyStatus } from '../types'

/** Distinct people who must confirm a toilet exists before it shows as verified. */
export const VERIFY_THRESHOLD = 3

/**
 * Verified: at least VERIFY_THRESHOLD people confirmed and they outnumber the
 * people who reported it gone. Disputed: at least two "gone" reports and they
 * match or outnumber the confirmations. Anything else still needs checking.
 */
export function verifyStatus(confirms: number, disputes: number): VerifyStatus {
  if (disputes >= 2 && disputes >= confirms) return 'disputed'
  if (confirms >= VERIFY_THRESHOLD && confirms > disputes) return 'verified'
  return 'pending'
}

interface VoteEvent {
  userId: string
  verdict: Verdict
  at: string
}

/**
 * Each person counts once, with their most recent word: an explicit
 * verification, a review (you only review a toilet you found), or having added
 * it in the first place. Mirrors the toilets_with_stats view in supabase/setup.sql.
 */
export function countVotes(toilet: Pick<Toilet, 'createdBy' | 'createdAt' | 'osmId'>, reviews: Review[], verifications: Verification[]) {
  const events: VoteEvent[] = [
    ...verifications.map((v) => ({ userId: v.userId, verdict: v.verdict, at: v.createdAt })),
    ...reviews.map((r) => ({ userId: r.userId, verdict: 'exists' as const, at: r.updatedAt })),
  ]
  if (toilet.createdBy && !toilet.osmId) {
    events.push({ userId: toilet.createdBy, verdict: 'exists', at: toilet.createdAt ?? '' })
  }
  const latest = new Map<string, VoteEvent>()
  for (const e of events) {
    const prev = latest.get(e.userId)
    if (!prev || e.at > prev.at) latest.set(e.userId, e)
  }
  let confirms = 0
  let disputes = 0
  for (const e of latest.values()) {
    if (e.verdict === 'exists') confirms++
    else disputes++
  }
  return { confirms, disputes }
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** The newest visitor fee report wins over what was entered when the toilet was added. */
export function effectiveFee(base: Fee, reviews: Review[]): Fee {
  const reported = reviews
    .filter((r) => r.fee && r.fee.status !== 'unknown')
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0]
  if (!reported?.fee) return base
  return {
    ...reported.fee,
    methods: reported.fee.methods?.length ? reported.fee.methods : base.methods,
    reportedAt: reported.updatedAt,
  }
}

export function summarize(toilet: Toilet, reviews: Review[], verifications: Verification[], photos: Photo[]): ToiletSummary {
  const { confirms, disputes } = countVotes(toilet, reviews, verifications)
  const sortedPhotos = [...photos].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  return {
    reviewCount: reviews.length,
    overall: avg(reviews.map((r) => r.overall)),
    cleanliness: avg(reviews.map((r) => r.cleanliness)),
    busyness: avg(reviews.map((r) => r.busyness)),
    photoCount: photos.length,
    coverUrl: sortedPhotos[0]?.url ?? null,
    confirms,
    disputes,
    status: verifyStatus(confirms, disputes),
    fee: effectiveFee(toilet.fee, reviews),
  }
}

export function emptySummary(toilet: Toilet): ToiletSummary {
  return {
    reviewCount: 0,
    overall: null,
    cleanliness: null,
    busyness: null,
    photoCount: 0,
    coverUrl: null,
    confirms: 0,
    disputes: 0,
    status: 'pending',
    fee: toilet.fee,
  }
}

export const BUSYNESS_LABELS: Record<number, string> = {
  1: 'Quiet',
  2: 'A few people',
  3: 'Busy',
  4: 'Queues',
}

export function busynessLabel(value: number | null): string {
  if (value == null) return 'No reports yet'
  return `Usually ${BUSYNESS_LABELS[Math.min(4, Math.max(1, Math.round(value)))].toLowerCase()}`
}
