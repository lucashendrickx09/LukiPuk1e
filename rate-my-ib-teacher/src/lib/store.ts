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
import type { Comment, NewComment, NewReview, NewTeacher, Review, Teacher } from '../types'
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
  /** Visible comments only (heavily-reported ones are hidden). */
  listComments(): Promise<Comment[]>
  addComment(c: NewComment): Promise<Comment>
  reportComment(id: string, reason: string): Promise<void>
}

/* ---------- per-browser memory of what this student already did ---------- */
const REVIEWED_KEY = 'rmibt:reviewed'
const REPORTED_KEY = 'rmibt:reported'
const readSet = (k: string) => new Set<string>(JSON.parse(localStorage.getItem(k) ?? '[]'))
const addToSet = (k: string, v: string) => {
  const s = readSet(k)
  s.add(v)
  localStorage.setItem(k, JSON.stringify([...s]))
}
/** Key = teacher + subject, so you can review the same teacher for TOK and Physics. */
export const reviewedKey = (teacherId: string, subject: string) => `${teacherId}::${subject}`
export const hasReviewed = (teacherId: string, subject: string) => readSet(REVIEWED_KEY).has(reviewedKey(teacherId, subject))
export const hasReported = (reviewId: string) => readSet(REPORTED_KEY).has(reviewId)
/** Comments share the reported set, prefixed so ids can't collide with reviews. */
export const hasReportedComment = (commentId: string) => readSet(REPORTED_KEY).has(`c:${commentId}`)

export class DuplicateError extends Error {}

/* --------------------------------- local --------------------------------- */
const DB_KEY = 'rmibt:db:v1'
interface LocalDb { teachers: Teacher[]; reviews: Review[]; comments: Comment[] }

function loadDb(): LocalDb {
  const raw = localStorage.getItem(DB_KEY)
  if (raw) {
    const db = JSON.parse(raw) as LocalDb
    db.comments ??= [] // demo data saved before comments existed
    return db
  }
  const db = { teachers: SEED_TEACHERS, reviews: SEED_REVIEWS, comments: SEED_COMMENTS }
  localStorage.setItem(DB_KEY, JSON.stringify(db))
  return db
}
const saveDb = (db: LocalDb) => localStorage.setItem(DB_KEY, JSON.stringify(db))

export function resetLocalDemo() {
  for (const k of [DB_KEY, REVIEWED_KEY, REPORTED_KEY]) localStorage.removeItem(k)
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
  async reportReview(id) {
    if (hasReported(id)) return
    const db = loadDb()
    const r = db.reviews.find((x) => x.id === id)
    if (r) r.reports = (r.reports ?? 0) + 1
    saveDb(db)
    addToSet(REPORTED_KEY, id)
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
  async reportComment(id) {
    if (hasReportedComment(id)) return
    const db = loadDb()
    const c = db.comments.find((x) => x.id === id)
    if (c) c.reports = (c.reports ?? 0) + 1
    saveDb(db)
    addToSet(REPORTED_KEY, `c:${id}`)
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
      must(await client.from('teachers').insert({ id, ...t, created_by: clientId() }))
      return { ...t, id, created_at: new Date().toISOString() }
    },
    async addSubjectToTeacher(id, subject) {
      must(await client.rpc('add_teacher_subject', { teacher: id, subject }))
    },
    async addReview(r) {
      if (hasReviewed(r.teacher_id, r.subject)) throw new DuplicateError('already reviewed')
      const id = crypto.randomUUID()
      must(await client.from('reviews').insert({ id, ...r, client_id: clientId() }))
      addToSet(REVIEWED_KEY, reviewedKey(r.teacher_id, r.subject))
      return { ...r, id, created_at: new Date().toISOString(), reports: 0 }
    },
    async reportReview(id, reason) {
      if (hasReported(id)) return
      const res = await client.from('review_reports').insert({ review_id: id, reason, client_id: clientId() })
      if (res.error && res.error.code !== '23505') throw new Error(res.error.message)
      addToSet(REPORTED_KEY, id)
    },
    async listComments() {
      return must(await client.from('visible_comments').select('*').order('created_at'))
    },
    async addComment(c) {
      const id = crypto.randomUUID()
      must(await client.from('comments').insert({ id, ...c, client_id: clientId() }))
      return { ...c, id, created_at: new Date().toISOString(), reports: 0 }
    },
    async reportComment(id, reason) {
      if (hasReportedComment(id)) return
      const res = await client.from('comment_reports').insert({ comment_id: id, reason, client_id: clientId() })
      if (res.error && res.error.code !== '23505') throw new Error(res.error.message)
      addToSet(REPORTED_KEY, `c:${id}`)
    },
  }
}

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

let storePromise: Promise<Store> | null = null
export function getStore(): Promise<Store> {
  if (!storePromise) {
    storePromise =
      URL && KEY
        ? import('@supabase/supabase-js').then(({ createClient }) =>
            supabaseStore(createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } })),
          )
        : Promise.resolve(localStore)
  }
  return storePromise
}
