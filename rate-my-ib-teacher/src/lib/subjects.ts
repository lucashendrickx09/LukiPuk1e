/** IB Diploma subjects grouped as the IB groups them. */
export const SUBJECT_GROUPS: { group: string; subjects: string[] }[] = [
  {
    group: 'Group 1 — Language & Literature',
    subjects: ['English A: Lang & Lit', 'English A: Literature', 'Spanish A', 'French A', 'Dutch A', 'German A', 'Chinese A', 'Other Language A'],
  },
  {
    group: 'Group 2 — Language Acquisition',
    subjects: ['English B', 'Spanish B', 'French B', 'German B', 'Mandarin B', 'Dutch B', 'Spanish ab initio', 'French ab initio', 'Mandarin ab initio', 'Latin', 'Other Language B'],
  },
  {
    group: 'Group 3 — Individuals & Societies',
    subjects: ['History', 'Economics', 'Business Management', 'Psychology', 'Geography', 'Global Politics', 'Philosophy', 'Digital Society', 'Social & Cultural Anthropology'],
  },
  {
    group: 'Group 4 — Sciences',
    subjects: ['Biology', 'Chemistry', 'Physics', 'Computer Science', 'Design Technology', 'Sports, Exercise & Health Science', 'Environmental Systems & Societies'],
  },
  {
    group: 'Group 5 — Mathematics',
    subjects: ['Math: Analysis & Approaches', 'Math: Applications & Interpretation'],
  },
  {
    group: 'Group 6 — The Arts',
    subjects: ['Visual Arts', 'Music', 'Theatre', 'Film', 'Dance'],
  },
  {
    group: 'DP Core',
    subjects: ['Theory of Knowledge', 'Extended Essay supervisor', 'CAS coordinator'],
  },
]

export const ALL_SUBJECTS = SUBJECT_GROUPS.flatMap((g) => g.subjects)

const CORE = new Set(SUBJECT_GROUPS.find((g) => g.group === 'DP Core')!.subjects)
export const isCore = (subject: string) => CORE.has(subject)

/** Positive and negative tags students can attach to a review (max 3). */
export const TAGS = [
  'Explains clearly',
  'Great IA support',
  'Great EE supervisor',
  'Exam-focused',
  'Uses past papers',
  'Inspiring',
  'Approachable',
  'Fair grader',
  'Tough grader',
  'Lots of homework',
  'Fast-paced',
  'Goes off-syllabus',
  'Disorganised',
  'Late feedback',
  'Lecture heavy',
  'Lots of group work',
] as const

export const MAX_TAGS = 3

/** School years offered in the review form, newest first. */
export function schoolYears(now = new Date()): string[] {
  // An IB school year starting in August belongs to that calendar year.
  const start = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1
  return Array.from({ length: 6 }, (_, i) => {
    const y = start - i
    return `${y}–${String((y + 1) % 100).padStart(2, '0')}`
  })
}
