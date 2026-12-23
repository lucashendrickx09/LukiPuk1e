/* ============================================================================
 *  admin.ts — what the admin page can see and do.
 * ----------------------------------------------------------------------------
 *  Shared mode: sign in with a Supabase Auth account that is listed in the
 *  `admins` table. The database itself enforces this (see setup.sql), so the
 *  page being public doesn't matter: a non-admin gets nothing back.
 *  Demo mode: no sign-in; works on this browser's demo data.
 * ========================================================================== */
import type { Comment, Review, Teacher } from '../types'
import { recheckHuman } from './human'
import { HIDE_AFTER_REPORTS } from './moderation'
import { getClient, isShared, loadDb, saveDb } from './store'

export interface Flagged { reports: number; reasons: string[]; hidden: boolean }
export type AdminReview = Review & Flagged
export type AdminComment = Comment & Flagged

export interface Traffic {
  views: number
  visitors: number
  by_day: { day: string; views: number; visitors: number }[]
  top_pages: { path: string; views: number }[]
}

export interface AdminData {
  teachers: Teacher[]
  reviews: AdminReview[]
  comments: AdminComment[]
  traffic: Traffic
}

export interface AdminApi {
  mode: 'shared' | 'local'
  /** Signed-in admin's email, or null. Demo mode is always "signed in". */
  currentAdmin(): Promise<string | null>
  /** captchaToken is required once Turnstile is switched on in Supabase. */
  signIn(email: string, password: string, captchaToken?: string): Promise<void>
  signOut(): Promise<void>
  load(days: number): Promise<AdminData>
  deleteTeacher(id: string): Promise<void>
  deleteReview(id: string): Promise<void>
  deleteComment(id: string): Promise<void>
  /** "Keep it": clear a review's reports, which also un-hides it. */
  clearReviewReports(id: string): Promise<void>
  clearCommentReports(id: string): Promise<void>
}

const flag = (reasons: string[]): Flagged => ({ reports: reasons.length, reasons, hidden: reasons.length >= HIDE_AFTER_REPORTS })

/** Zero-filled days from `days - 1` days ago up to today, as YYYY-MM-DD (UTC). */
function dayKeys(days: number): string[] {
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  return Array.from({ length: days }, (_, i) => new Date(today.getTime() - (days - 1 - i) * 86400000).toISOString().slice(0, 10))
}

/* --------------------------------- demo ---------------------------------- */
const localAdmin: AdminApi = {
  mode: 'local',
  async currentAdmin() {
    return 'demo'
  },
  async signIn() {},
  async signOut() {},
  async load(days) {
    const db = loadDb()
    const reasons = (kind: 'review' | 'comment', id: string, count: number) => {
      const logged = db.reportLog.filter((r) => r.kind === kind && r.id === id).map((r) => r.reason)
      // Reports made before reasons were logged show up as "(no reason saved)".
      return [...logged, ...Array(Math.max(0, count - logged.length)).fill('(no reason saved)')]
    }
    const keys = dayKeys(days)
    const since = keys[0]
    const recent = db.views.filter((v) => v.at.slice(0, 10) >= since)
    const pages = new Map<string, number>()
    for (const v of recent) pages.set(v.path, (pages.get(v.path) ?? 0) + 1)
    return {
      teachers: db.teachers,
      reviews: db.reviews.map((r) => ({ ...r, ...flag(reasons('review', r.id, r.reports ?? 0)) })),
      comments: db.comments.map((c) => ({ ...c, ...flag(reasons('comment', c.id, c.reports ?? 0)) })),
      traffic: {
        views: recent.length,
        visitors: new Set(recent.map((v) => v.client_id)).size,
        by_day: keys.map((day) => {
          const d = recent.filter((v) => v.at.startsWith(day))
          return { day, views: d.length, visitors: new Set(d.map((v) => v.client_id)).size }
        }),
        top_pages: [...pages.entries()].map(([path, views]) => ({ path, views })).sort((a, b) => b.views - a.views).slice(0, 10),
      },
    }
  },
  async deleteTeacher(id) {
    const db = loadDb()
    const gone = new Set(db.reviews.filter((r) => r.teacher_id === id).map((r) => r.id))
    db.teachers = db.teachers.filter((t) => t.id !== id)
    db.reviews = db.reviews.filter((r) => !gone.has(r.id))
    db.comments = db.comments.filter((c) => !gone.has(c.review_id))
    saveDb(db)
  },
  async deleteReview(id) {
    const db = loadDb()
    db.reviews = db.reviews.filter((r) => r.id !== id)
    db.comments = db.comments.filter((c) => c.review_id !== id)
    saveDb(db)
  },
  async deleteComment(id) {
    const db = loadDb()
    db.comments = db.comments.filter((c) => c.id !== id)
    saveDb(db)
  },
  async clearReviewReports(id) {
    const db = loadDb()
    const r = db.reviews.find((x) => x.id === id)
    if (r) r.reports = 0
    db.reportLog = db.reportLog.filter((x) => !(x.kind === 'review' && x.id === id))
    saveDb(db)
  },
  async clearCommentReports(id) {
    const db = loadDb()
    const c = db.comments.find((x) => x.id === id)
    if (c) c.reports = 0
    db.reportLog = db.reportLog.filter((x) => !(x.kind === 'comment' && x.id === id))
    saveDb(db)
  },
}

/* -------------------------------- shared --------------------------------- */
function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

const sharedAdmin: AdminApi = {
  mode: 'shared',
  async currentAdmin() {
    const c = await getClient()
    const { data } = await c.auth.getSession()
    if (!data.session) return null
    const ok = must(await c.rpc('is_admin'))
    return ok ? data.session.user.email ?? 'admin' : null
  },
  async signIn(email, password, captchaToken) {
    const c = await getClient()
    const { error } = await c.auth.signInWithPassword({ email, password, options: { captchaToken } })
    if (error) throw new Error(error.message)
    if (!must(await c.rpc('is_admin'))) {
      await c.auth.signOut()
      throw new Error("That account isn't an admin. Add it to the admins table (see setup.sql).")
    }
  },
  async signOut() {
    await (await getClient()).auth.signOut()
    recheckHuman() // the session that let this browser post is gone too
  },
  async load(days) {
    const c = await getClient()
    const [teachers, reviews, comments, rReports, cReports, traffic] = await Promise.all([
      c.from('teachers').select('*').order('name'),
      c.from('reviews').select('*').order('created_at', { ascending: false }),
      c.from('comments').select('*').order('created_at'),
      c.from('review_reports').select('review_id, reason'),
      c.from('comment_reports').select('comment_id, reason'),
      c.rpc('admin_traffic', { num_days: days }),
    ])
    const rr = must(rReports) as { review_id: string; reason: string }[]
    const cr = must(cReports) as { comment_id: string; reason: string }[]
    return {
      teachers: must(teachers) as Teacher[],
      reviews: (must(reviews) as Review[]).map((r) => ({ ...r, ...flag(rr.filter((x) => x.review_id === r.id).map((x) => x.reason)) })),
      comments: (must(comments) as Comment[]).map((x) => ({ ...x, ...flag(cr.filter((y) => y.comment_id === x.id).map((y) => y.reason)) })),
      traffic: must(traffic) as Traffic,
    }
  },
  async deleteTeacher(id) {
    must(await (await getClient()).from('teachers').delete().eq('id', id))
  },
  async deleteReview(id) {
    must(await (await getClient()).from('reviews').delete().eq('id', id))
  },
  async deleteComment(id) {
    must(await (await getClient()).from('comments').delete().eq('id', id))
  },
  async clearReviewReports(id) {
    must(await (await getClient()).from('review_reports').delete().eq('review_id', id))
  },
  async clearCommentReports(id) {
    must(await (await getClient()).from('comment_reports').delete().eq('comment_id', id))
  },
}

export const getAdmin = (): AdminApi => (isShared() ? sharedAdmin : localAdmin)
