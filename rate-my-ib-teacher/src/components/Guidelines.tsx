import { HIDE_AFTER_REPORTS } from '../lib/moderation'
import { href } from '../router'
import { Card } from './ui'

export function Guidelines() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <a href={href.browse()} className="text-sm font-medium text-slate-500 hover:text-brand">← All teachers</a>
      <h1 className="text-2xl font-extrabold">Review guidelines</h1>
      <p className="text-slate-600">
        This site exists to help students choose classes — not to get back at anyone. Teachers are real people,
        and one cruel review can get the whole site shut down. Keep it useful.
      </p>
      <Card className="space-y-3">
        <h2 className="font-bold text-emerald-700">✓ Do</h2>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>Only review teachers you've actually had for that subject.</li>
          <li>Talk about the teaching: lesson style, pace, homework, how tests compare to IB exams, IA / EE / IO support.</li>
          <li>Say who the class would suit — “great if you're aiming for a 7”, “hard if you're new to the subject”.</li>
          <li>Writing is optional, and so are the fun ratings. Rate the lessons, not the person: “funny” means the class makes you laugh, not that you're laughing at them.</li>
          <li>Be specific and fair. Mention the good alongside the bad.</li>
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-bold text-rose-700">✗ Don't</h2>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>Insult, mock or swear about a teacher, or comment on their looks, age, voice, clothes or private life.</li>
          <li>Post rumours, accusations or anything you can't stand behind. Serious concerns belong with your coordinator or a trusted adult, not on a review site.</li>
          <li>Name other students, or share emails, phone numbers, socials or links.</li>
          <li>Review the same teacher more than once for the same subject, or post fake reviews.</li>
        </ul>
      </Card>
      <Card className="space-y-2 text-sm text-slate-600">
        <h2 className="font-bold text-slate-900">How moderation works</h2>
        <p>Reviews and comments are checked for insults, personal details and contact info before they're posted. Comments follow the same rules as reviews.</p>
        <p>Before your first post, a quick automatic check (Cloudflare Turnstile) makes sure you're not a spam bot. There are also daily limits on how much one person can post.</p>
        <p>Anyone can report a review with the ⚑ button. After {HIDE_AFTER_REPORTS} reports a review or comment is hidden automatically until a moderator looks at it.</p>
        <p>Reviews and comments are anonymous: no name or account is attached to them.</p>
        <p>To count visitors, the site records which page was opened, when, and a random id stored in your browser. No IP address, name or device details are saved.</p>
        <p>The awards and fun stats are just for fun. They're worked out from the ratings, so a teacher with only a review or two can swing a lot.</p>
      </Card>
    </div>
  )
}
