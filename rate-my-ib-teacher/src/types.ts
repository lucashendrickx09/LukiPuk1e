export type Level = 'HL' | 'SL' | 'Core'

export interface Teacher {
  id: string
  name: string
  school: string
  /** Subjects this teacher has been listed as teaching. */
  subjects: string[]
  created_at: string
}

export interface Review {
  id: string
  teacher_id: string
  subject: string
  level: Level
  /** 1–5, higher is better. */
  overall: number
  /** 1–5, higher is harder. */
  difficulty: number
  /** 1–5, higher is more homework / IA pressure. */
  workload: number
  /** 1–5, how clearly they explain. */
  clarity: number
  /** 1–5, how useful their IA / EE / IO feedback is. */
  feedback: number
  would_take_again: boolean
  /** Optional final or predicted IB grade, 1–7. */
  grade: number | null
  tags: string[]
  comment: string
  /** School year the class was taken, e.g. "2025–26". */
  year: string
  created_at: string
  /** Number of student reports. Reviews with too many are hidden. */
  reports?: number
}

/** A reply under a review, e.g. "Same experience in SL" or "Does she still do weekly quizzes?" */
export interface Comment {
  id: string
  review_id: string
  body: string
  created_at: string
  reports?: number
}

export type NewComment = Omit<Comment, 'id' | 'created_at' | 'reports'>
export type NewTeacher = Omit<Teacher, 'id' | 'created_at'>
export type NewReview = Omit<Review, 'id' | 'created_at' | 'reports'>

export interface TeacherStats {
  count: number
  overall: number | null
  difficulty: number | null
  workload: number | null
  clarity: number | null
  feedback: number | null
  takeAgainPct: number | null
  avgGrade: number | null
  /** Most frequent tags, most common first. */
  topTags: { tag: string; n: number }[]
  /** Count of reviews by overall rating, index 0 = 1 star. */
  distribution: number[]
}
