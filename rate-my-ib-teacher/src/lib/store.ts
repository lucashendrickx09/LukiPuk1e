/* ============================================================================
 *  store.ts — where teachers and reviews live.
 * ----------------------------------------------------------------------------
 *  Two backends behind one interface:
 *   • Supabase (shared): on when VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY are
 *     set at build time. Every student sees every review. See supabase/setup.sql.
 *   • Local demo: otherwise. Data lives in this browser's localStorage and is
 *     seeded with fictional teachers, so you can try the site with no setup.
 * ========================================================================== */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Comment, NewComment, NewReview, NewTeacher, ReactionKind, Review, Teacher } from '../types'
import { clientId } from './clientId'
import { HIDE_AFTER_REPORTS, normaliseName } from './moderation'
import { SEED_COMMENTS, SEED_REVIEWS, SEED_TEACHERS } from './seed'

export interface Store {
  mode: 'shared' | 'local'
  listTeachers(): Promise<Teacher[]>
  /** Visible reviews only (heavily-reported ones are hidden). */
  listReviews(): Promise<Review[]>
  addTeacher(t: NewTeacher): Promise<Teacher>
  addSubjectToTeacher(id: string, subject: string): Promise<void>
  addReview(r: NewReview): Promise<Review>
  reportReview(id: string, reason: string): Promise<void>
  /** Add or take back this browser's reaction to a review. */
  setReaction(reviewId: string, kind: ReactionKind, on: boolean): Promise<void>
  /** Visible comments only (heavily-reported ones are hidden). */
  listComments(): Promise<Comment[]>
  addComment(c: NewComment): Promise<Comment>
  reportComment(id: string, reason: string): Promise<void>
  /** Count a page view for the admin traffic stats. Never throws. */
  trackView(path: string): Promise<void>
}

/* ---------- per-browser memory of what this student already did ---------- */
const REVIEWED_KEY = 'rmibt:reviewed'
const REPORTED_KEY = 'rmibt:reported'
const REACTED_KEY = 'rmibt:reacted'
const readSet = (k: string) => new Set<string>(JSON.parse(localStorage.getItem(k) ?? '[]'))
const addToSet = (k: string, v: string) => {
  const s = readSet(k)
  s.add(v)
  localStorage.setItem(k, JSON.stringify([...s]))
}
const removeFromSet = (k: string, v: string) => {
  const s = readSet(k)
  s.delete(v)
  localStorage.setItem(k, JSON.stringify([...s]))
}
/** Key = teacher + subject, so you can review the same teacher for TOK and Physics. */
export const reviewedKey = (teacherId: string, subject: string) => `${teacherId}::${subject}`
export const hasReviewed = (teacherId: string, subject: string) => readSet(REVIEWED_KEY).has(reviewedKey(teacherId, subject))
export const hasReported = (reviewId: string) => readSet(REPORTED_KEY).has(reviewId)
/** Comments share the reported set, prefixed so ids can't collide with reviews. */
export const hasReportedComment = (commentId: string) => readSet(REPORTED_KEY).has(`c:${commentId}`)

export const hasReacted = (reviewId: string, kind: ReactionKind) => readSet(REACTED_KEY).has(`${reviewId}:${kind}`)
const rememberReaction = (reviewId: string, kind: ReactionKind, on: boolean) =>
  (on ? addToSet : removeFromSet)(REACTED_KEY, `${reviewId}:${kind}`)

export class DuplicateError extends Error {}

/* --------------------------------- local --------------------------------- */
const DB_KEY = 'rmibt:db:v1'
export interface LocalReport { kind: 'review' | 'comment'; id: string; reason: string; at: string }
export interface LocalView { path: string; client_id: string; at: string }
export interface LocalDb {
  teachers: Teacher[]
  reviews: Review[]
  comments: Comment[]
  /** Report reasons, so the demo admin page can show them. */
  reportLog: LocalReport[]
  views: LocalView[]
}
const MAX_LOCAL_VIEWS = 5000

export function loadDb(): LocalDb {
  const raw = localStorage.getItem(DB_KEY)
  if (raw) {
    const db = JSON.parse(raw) as LocalDb
    // demo data saved by older versions of the site
    db.comments ??= []
    db.reportLog ??= []
    db.views ??= []
    for (const r of db.reviews) {
      const seed = r.humour === undefined && SEED_REVIEWS.find((s) => s.id === r.id)
      if (seed) Object.assign(r, { ...seed, ...r })
    }
    return db
  }
  const db: LocalDb = { teachers: SEED_TEACHERS, reviews: SEED_REVIEWS, comments: SEED_COMMENTS, reportLog: [], views: [] }
  localStorage.setItem(DB_KEY, JSON.stringify(db))
  return db
}
export const saveDb = (db: LocalDb) => localStorage.setItem(DB_KEY, JSON.stringify(db))

export function resetLocalDemo() {
  for (const k of [DB_KEY, REVIEWED_KEY, REPORTED_KEY, REACTED_KEY]) localStorage.removeItem(k)
}

const localStore: Store = {
  mode: 'local',
  async listTeachers() {
    return loadDb().teachers
  },
  async listReviews() {
    return loadDb().reviews.filter((r) => (r.reports ?? 0) < HIDE_AFTER_REPORTS)
  },
  async addTeacher(t) {
    const db = loadDb()
    const dupe = db.teachers.find(
      (x) => normaliseName(x.name) === normaliseName(t.name) && x.school.trim().toLowerCase() === t.school.trim().toLowerCase(),
    )
    if (dupe) throw new DuplicateError(dupe.id)
    const teacher: Teacher = { ...t, id: crypto.randomUUID(), created_at: new Date().toISOString() }
    db.teachers.push(teacher)
    saveDb(db)
    return teacher
  },
  async addSubjectToTeacher(id, subject) {
    const db = loadDb()
    const t = db.teachers.find((x) => x.id === id)
    if (t && !t.subjects.includes(subject)) t.subjects.push(subject)
    saveDb(db)
  },
  async addReview(r) {
    if (hasReviewed(r.teacher_id, r.subject)) throw new DuplicateError('already reviewed')
    const db = loadDb()
    const review: Review = { ...r, id: crypto.randomUUID(), created_at: new Date().toISOString(), reports: 0 }
    db.reviews.push(review)
    saveDb(db)
    addToSet(REVIEWED_KEY, reviewedKey(r.teacher_id, r.subject))
    return review
  },
  async reportReview(id, reason) {
    if (hasReported(id)) return
    const db = loadDb()
    const r = db.reviews.find((x) => x.id === id)
    if (r) r.reports = (r.reports ?? 0) + 1
    db.reportLog.push({ kind: 'review', id, reason, at: new Date().toISOString() })
    saveDb(db)
    addToSet(REPORTED_KEY, id)
  },
  async setReaction(id, kind, on) {
    if (hasReacted(id, kind) === on) return
    const db = loadDb()
    const r = db.reviews.find((x) => x.id === id)
    if (r) r.reactions = { ...r.reactions, [kind]: Math.max(0, (r.reactions?.[kind] ?? 0) + (on ? 1 : -1)) }
    saveDb(db)
    rememberReaction(id, kind, on)
  },
  async listComments() {
    return loadDb().comments.filter((c) => (c.reports ?? 0) < HIDE_AFTER_REPORTS)
  },
  async addComment(c) {
    const db = loadDb()
    const comment: Comment = { ...c, id: crypto.randomUUID(), created_at: new Date().toISOString(), reports: 0 }
    db.comments.push(comment)
    saveDb(db)
    return comment
  },
  async reportComment(id, reason) {
    if (hasReportedComment(id)) return
    const db = loadDb()
    const c = db.comments.find((x) => x.id === id)
    if (c) c.reports = (c.reports ?? 0) + 1
    db.reportLog.push({ kind: 'comment', id, reason, at: new Date().toISOString() })
    saveDb(db)
    addToSet(REPORTED_KEY, `c:${id}`)
  },
  async trackView(path) {
    const db = loadDb()
    db.views.push({ path, client_id: clientId(), at: new Date().toISOString() })
    if (db.views.length > MAX_LOCAL_VIEWS) db.views = db.views.slice(-MAX_LOCAL_VIEWS)
    saveDb(db)
  },
}

/* -------------------------------- supabase ------------------------------- */
function supabaseStore(client: SupabaseClient): Store {
  const must = <T>(res: { data: T | null; error: { message: string; code?: string } | null }): T => {
    if (res.error) {
      if (res.error.code === '23505') throw new DuplicateError(res.error.message)
      throw new Error(res.error.message)
    }
    return res.data as T
  }
  return {
    mode: 'shared',
    async listTeachers() {
      return must(await client.from('teachers').select('*').order('name'))
    },
    async listReviews() {
      // visible_reviews already drops reviews with too many reports.
      return must(await client.from('visible_reviews').select('*').order('created_at', { ascending: false }))
    },
    async addTeacher(t) {
      const existing = must(await client.from('teachers').select('*').ilike('school', t.school.trim())) as Teacher[]
      const dupe = existing.find((x) => normaliseName(x.name) === normaliseName(t.name))
      if (dupe) throw new DuplicateError(dupe.id)
      const id = crypto.randomUUID()
      // created_by / client_id are filled in by the database from the session.
      must(await client.from('teachers').insert({ id, ...t }))
      return { ...t, id, created_at: new Date().toISOString() }
    },
    async addSubjectToTeacher(id, subject) {
      must(await client.rpc('add_teacher_subject', { teacher: id, subject }))
    },
    async addReview(r) {
      if (hasReviewed(r.teacher_id, r.subject)) throw new DuplicateError('already reviewed')
      const id = crypto.randomUUID()
      must(await client.from('reviews').insert({ id, ...r }))
      addToSet(REVIEWED_KEY, reviewedKey(r.teacher_id, r.subject))
      return { ...r, id, created_at: new Date().toISOString(), reports: 0 }
    },
    async reportReview(id, reason) {
      if (hasReported(id)) return
      const res = await client.from('review_reports').insert({ review_id: id, reason })
      if (res.error && res.error.code !== '23505') throw new Error(res.error.message)
      addToSet(REPORTED_KEY, id)
    },
    async setReaction(id, kind, on) {
      const table = client.from('review_reactions')
      // Row-level security limits the delete to this session's own reaction.
      const res = on ? await table.insert({ review_id: id, kind }) : await table.delete().eq('review_id', id).eq('kind', kind)
      if (res.error && res.error.code !== '23505') throw new Error(res.error.message)
      rememberReaction(id, kind, on)
    },
    async listComments() {
      return must(await client.from('visible_comments').select('*').order('created_at'))
    },
    async addComment(c) {
      const id = crypto.randomUUID()
      must(await client.from('comments').insert({ id, ...c }))
      return { ...c, id, created_at: new Date().toISOString(), reports: 0 }
    },
    async reportComment(id, reason) {
      if (hasReportedComment(id)) return
      const res = await client.from('comment_reports').insert({ comment_id: id, reason })
      if (res.error && res.error.code !== '23505') throw new Error(res.error.message)
      addToSet(REPORTED_KEY, `c:${id}`)
    },
    async trackView(path) {
      // Fire and forget: a failed stat must never break the page.
      await client.from('page_views').insert({ path, client_id: clientId() }).then(() => undefined, () => undefined)
    },
  }
}

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isShared = () => !!(URL && KEY)

let clientPromise: Promise<SupabaseClient> | null = null
/** The Supabase client. Only call when isShared(). The session is kept so an
 *  admin stays signed in; ordinary visitors never sign in, so they have none. */
export function getClient(): Promise<SupabaseClient> {
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(URL!, KEY!))
  return clientPromise
}

let storePromise: Promise<Store> | null = null
export function getStore(): Promise<Store> {
  storePromise ??= isShared() ? getClient().then(supabaseStore) : Promise.resolve(localStore)
  return storePromise
}
