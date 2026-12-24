/* ============================================================================
 *  moderation.ts — keep reviews about teaching, not about people.
 * ----------------------------------------------------------------------------
 *  A site like this lives or dies on its tone: one nasty review and a school
 *  will (rightly) ask for it to be taken down. These checks run before a
 *  review is saved and block the most common problems. They are a first line,
 *  not a guarantee — the report button + hide-after-N-reports is the second.
 * ========================================================================== */

/** How many student reports hide a review. Mirrored in supabase/setup.sql. */
export const HIDE_AFTER_REPORTS = 3

/** The written part of a review is optional, so there's no minimum. */
export const MAX_COMMENT = 1200
export const MAX_TIP = 140
/** Replies under a review can be short ("same here, SL 2024"). */
export const MIN_REPLY = 2
export const MAX_REPLY = 500

// Kept short on purpose; extend for your school. Matches whole words only.
const BLOCKED_WORDS = [
  'fuck', 'fucking', 'shit', 'bitch', 'bastard', 'cunt', 'dick', 'asshole',
  'retard', 'retarded', 'slut', 'whore', 'faggot', 'idiot', 'moron', 'ugly',
  'hate him', 'hate her', 'psycho',
]

// Comments about someone's body, private life or identity aren't about teaching.
const PERSONAL_TOPICS = [
  'pregnant', 'divorce', 'girlfriend', 'boyfriend', 'wife', 'husband',
  'religion', 'drunk', 'smells', 'weight', 'his body', 'her body',
]

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/
const PHONE = /(\+?\d[\d\s().-]{7,}\d)/
const URL = /(https?:\/\/|www\.)\S+/i
const HANDLE = /(^|\s)@[\w.]{3,}/

export interface ModerationResult {
  ok: boolean
  problems: string[]
}

function containsWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\b${escaped}\\b`, 'i').test(text)
}

/** Rules for a review's written part. */
export function checkComment(raw: string): ModerationResult {
  return checkText(raw, 0, MAX_COMMENT)
}

/** Same rules for the one-line survival tip. */
export function checkTip(raw: string): ModerationResult {
  return checkText(raw, 0, MAX_TIP)
}

/** Same rules for a reply under a review, with shorter length limits. */
export function checkReply(raw: string): ModerationResult {
  return checkText(raw, MIN_REPLY, MAX_REPLY)
}

function checkText(raw: string, min: number, max: number): ModerationResult {
  const text = raw.trim()
  const problems: string[] = []

  if (text.length < min) {
    problems.push(`Write at least ${min} characters (${text.length} so far).`)
  }
  if (text.length > max) {
    problems.push(`Keep it under ${max} characters.`)
  }
  const bad = BLOCKED_WORDS.filter((w) => containsWord(text, w))
  if (bad.length) {
    problems.push(`Please rephrase without: ${bad.map((w) => `"${w}"`).join(', ')}. Criticise the teaching, not the person.`)
  }
  const personal = PERSONAL_TOPICS.filter((w) => containsWord(text, w))
  if (personal.length) {
    problems.push(`Leave out personal-life details (${personal.map((w) => `"${w}"`).join(', ')}). Stick to how the class is taught.`)
  }
  if (EMAIL.test(text) || PHONE.test(text) || URL.test(text) || HANDLE.test(text)) {
    problems.push('No emails, phone numbers, links or social handles.')
  }
  const letters = text.replace(/[^a-z]/gi, '')
  if (letters.length > 20 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.6) {
    problems.push('Turn off caps lock — shouting reads as a rant.')
  }
  return { ok: problems.length === 0, problems }
}

/** Teacher names: a real-looking name only, no commentary in the name field. */
export function checkTeacherName(raw: string): ModerationResult {
  const name = raw.trim()
  const problems: string[] = []
  if (name.length < 3) problems.push('Enter the name students use, e.g. "Ms. Jansen" or "Mr. D. Okafor".')
  if (name.length > 60) problems.push('That name is too long.')
  if (!/^[\p{L}\s.'-]+$/u.test(name)) problems.push('Names can only contain letters, spaces, dots, apostrophes and hyphens.')
  if (BLOCKED_WORDS.some((w) => containsWord(name, w))) problems.push('Please enter the teacher\'s real name only.')
  return { ok: problems.length === 0, problems }
}

/** Collapse whitespace + case so "ms  jansen" and "Ms. Jansen" are spotted as dupes. */
export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|miss|mx|dr|prof|sir|madam)\b\.?/g, '')
    .replace(/[^\p{L}]/gu, '')
}
