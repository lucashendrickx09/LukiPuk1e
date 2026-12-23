/* Demo data for local mode only, so the site isn't empty on first open.
 * Every name and school here is made up. It never reaches Supabase. */
import type { Comment, Review, Teacher } from '../types'

const SCHOOL = 'Demo International School'
const day = (n: number) => new Date(Date.UTC(2026, 10, 30) - n * 86400000).toISOString()

export const SEED_TEACHERS: Teacher[] = [
  { id: 't1', name: 'Ms. Example', school: SCHOOL, subjects: ['Math: Analysis & Approaches'], created_at: day(90) },
  { id: 't2', name: 'Mr. Sample', school: SCHOOL, subjects: ['Physics', 'Theory of Knowledge'], created_at: day(80) },
  { id: 't3', name: 'Dr. Placeholder', school: SCHOOL, subjects: ['Chemistry'], created_at: day(70) },
  { id: 't4', name: 'Mx. Demo', school: SCHOOL, subjects: ['English A: Lang & Lit'], created_at: day(60) },
  { id: 't5', name: 'Mrs. Testcase', school: SCHOOL, subjects: ['Economics', 'Business Management'], created_at: day(50) },
  { id: 't6', name: 'Mr. Fictional', school: 'Sample College', subjects: ['History'], created_at: day(10) },
]

type R = Omit<Review, 'id' | 'created_at'> & { ago: number }
const rows: R[] = [
  { teacher_id: 't1', subject: 'Math: Analysis & Approaches', level: 'HL', overall: 5, difficulty: 4, workload: 4, clarity: 5, feedback: 5, would_take_again: true, grade: 6, tags: ['Explains clearly', 'Uses past papers', 'Great IA support'], comment: 'Hard class but she makes every topic click. Does a past paper question at the start of every lesson, so by mock season you know exactly what Paper 3 looks like.', year: '2025–26', ago: 20 },
  { teacher_id: 't1', subject: 'Math: Analysis & Approaches', level: 'HL', overall: 4, difficulty: 5, workload: 5, clarity: 4, feedback: 4, would_take_again: true, grade: 5, tags: ['Fast-paced', 'Lots of homework'], comment: 'Moves very fast through calculus, you need to keep up with the homework or you fall behind quickly. Always answers emails about the IA within a day though.', year: '2024–25', ago: 200 },
  { teacher_id: 't1', subject: 'Math: Analysis & Approaches', level: 'SL', overall: 5, difficulty: 3, workload: 3, clarity: 5, feedback: 5, would_take_again: true, grade: 7, tags: ['Explains clearly', 'Approachable'], comment: 'Best maths teacher I have had. Patient with questions and gives you a checklist for the IA so you know exactly what the criteria want.', year: '2024–25', ago: 220 },
  { teacher_id: 't2', subject: 'Physics', level: 'HL', overall: 3, difficulty: 4, workload: 3, clarity: 2, feedback: 3, would_take_again: false, grade: 5, tags: ['Lecture heavy', 'Goes off-syllabus'], comment: 'Clearly loves physics and knows a lot, but lessons are mostly lectures and often go into things that are not on the syllabus. Do the textbook questions yourself.', year: '2025–26', ago: 15 },
  { teacher_id: 't2', subject: 'Theory of Knowledge', level: 'Core', overall: 4, difficulty: 2, workload: 2, clarity: 4, feedback: 4, would_take_again: true, grade: null, tags: ['Inspiring', 'Lots of group work'], comment: 'TOK discussions are genuinely interesting. Feedback on the exhibition was detailed and pointed out exactly which objects did not fit my prompt.', year: '2025–26', ago: 30 },
  { teacher_id: 't3', subject: 'Chemistry', level: 'HL', overall: 2, difficulty: 5, workload: 4, clarity: 2, feedback: 1, would_take_again: false, grade: 4, tags: ['Late feedback', 'Tough grader', 'Disorganised'], comment: 'IA drafts came back weeks late, which left very little time to fix things before the deadline. Tests are marked much harder than the real IB mark schemes.', year: '2024–25', ago: 180 },
  { teacher_id: 't3', subject: 'Chemistry', level: 'SL', overall: 3, difficulty: 4, workload: 3, clarity: 3, feedback: 2, would_take_again: false, grade: 5, tags: ['Tough grader'], comment: 'Knows the content well and labs are well run, but you have to chase feedback. Predicted grades were on the low side compared to my final.', year: '2025–26', ago: 40 },
  { teacher_id: 't4', subject: 'English A: Lang & Lit', level: 'HL', overall: 5, difficulty: 3, workload: 4, clarity: 5, feedback: 5, would_take_again: true, grade: 6, tags: ['Great IA support', 'Inspiring', 'Fair grader'], comment: 'Helped me find a global issue for the IO that I actually cared about. Mock IOs with recorded feedback were the most useful prep I did all year.', year: '2025–26', ago: 25 },
  { teacher_id: 't5', subject: 'Economics', level: 'HL', overall: 4, difficulty: 3, workload: 3, clarity: 4, feedback: 4, would_take_again: true, grade: 6, tags: ['Exam-focused', 'Uses past papers'], comment: 'Very structured, every unit ends with a timed essay. Not the most exciting lessons, but you walk into Paper 1 knowing exactly how to structure answers.', year: '2024–25', ago: 160 },
  { teacher_id: 't5', subject: 'Business Management', level: 'SL', overall: 4, difficulty: 2, workload: 2, clarity: 4, feedback: 3, would_take_again: true, grade: 6, tags: ['Approachable', 'Lots of group work'], comment: 'Relaxed class with a lot of case-study group work. Good if you want a manageable SL alongside heavy HLs.', year: '2025–26', ago: 12 },
]

export const SEED_REVIEWS: Review[] = rows.map(({ ago, ...r }, i) => ({ ...r, id: `r${i + 1}`, created_at: day(ago), reports: 0 }))

export const SEED_COMMENTS: Comment[] = [
  { review_id: 'r1', body: 'Agree on the past papers. The weekly Paper 3 practice is the reason I passed.', ago: 18 },
  { review_id: 'r1', body: 'Does she still give the IA checklist in year 1, or only in year 2?', ago: 10 },
  { review_id: 'r4', body: 'Same in SL. The off-syllabus bits were fun though, especially the astrophysics lesson.', ago: 12 },
  { review_id: 'r6', body: 'Feedback got a lot faster this year for us, maybe worth another look.', ago: 5 },
].map(({ ago, ...c }, i) => ({ ...c, id: `c${i + 1}`, created_at: day(ago), reports: 0 }))
