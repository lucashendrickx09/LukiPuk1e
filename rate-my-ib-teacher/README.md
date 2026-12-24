# Rate My IB Teacher

Students add their IB teachers, rate them, and browse / sort / compare them so
the next class knows what they're signing up for before picking HLs and SLs.

## What it does

- **Browse & search** teachers by name or subject; filter by school, subject,
  HL/SL and minimum number of reviews.
- **Sort** by highest rated, most reviewed, would-take-again %, easiest,
  hardest, lightest workload, best IA/EE feedback, highest avg. IB grade,
  name, or recently added. Filtering by a subject or level re-computes the
  ratings from just those reviews (Chem HL isn't diluted by Chem SL).
- **Teacher profiles** with overall score, clarity, IA/EE feedback,
  difficulty, workload, would-take-again %, average reported IB grade, rating
  spread, most-used tags and every review (filterable by subject).
- **Rate a teacher**: five 1–5 ratings, take-again, optional IB grade, up to 3
  tags. Anonymous, no accounts. Writing something is optional.
- **Fun ratings** (optional): humour, energy, story time, chill and pop quiz
  danger, plus "this class is like… 🎢 a rollercoaster". They're about the
  lessons, never the person. They feed the teacher's *Vibe check*, two extra
  sorts and five extra awards. Add your own in `src/lib/fun.ts` (new ones
  also need a column in `setup.sql`).
- **Survival tips**: one short tip per review, with the best-liked ones in the
  Hall of Fame.
- **Reactions** on reviews: 👍 Helpful, 🙋 Same here, 😂 Funny, 🛟 Lifesaver.
- **💘 Teacher Match**: four questions, then teachers ranked by how well
  their ratings fit your answers, with the reasons.
- **🗓️ DP Planner**: pick six subjects and teachers, see the combined
  pressure and a checklist of the usual diploma rules. Stays in the browser.
- **🎲 Surprise me**: opens a random teacher.
- **Add a teacher** with a duplicate warning ("Ms Jansen" vs "jansen").
- **Compare** up to 3 teachers side by side.
- **Comments** under every review, for adding to a review or asking the
  reviewer a question. Same moderation and report rules as reviews.
- **Fun stats**: every teacher gets a vibe badge ("🔥 Tough but worth it",
  "😎 Chill & great", …), their rating on the IB 1–7 scale, an "Easy 7"
  score, their rank among same-subject teachers at their school, whether
  students agree about them, and whether they're trending up or down.
- **🏆 Hall of Fame**: site-wide awards (Fan favourite, IA hero, The Everest,
  Homework machine, Easy 7, Most divisive, …), a sortable subject
  leaderboard (hardest / heaviest / best-rated subjects), a chart of the IB
  grades students reported, and a tag cloud. Filterable by school.

- **🛠️ Admin page** at `#/admin` (not linked from the site):
  - *Overview*: visitors, page views, new reviews / comments / teachers and
    open reports for the last 7, 30 or 90 days, daily traffic and activity
    charts, most visited pages, reviews per school.
  - *Reports*: everything students reported, with their reasons. **Keep**
    clears the reports (and un-hides it), **Delete** removes it.
  - *Reviews & comments*: search everything, including hidden items, and
    delete.
  - *Teachers*: delete joke entries, duplicates, or teachers who asked to be
    removed (their reviews go with them).

The logo (`public/logo.svg`) is original: a speech bubble with a star and a
graduation cap. It deliberately doesn't use the IB's own logo or marks.

## Keeping it safe

A teacher-rating site only survives if it stays about *teaching*. Built in:

- Reviews are checked before posting: insults/slurs, personal-life topics,
  emails/phone numbers/links/handles and ALL-CAPS rants are blocked
  (`src/lib/moderation.ts`). Survival tips go through the same check.
- Students must tick "I took this class, and this is about the teaching".
- **Spam protection**: a Cloudflare Turnstile check before a browser's first
  post, verified by Supabase, plus daily limits per student (see below).
- One review per teacher per subject per student.
- Anyone can **report** a review; after 3 reports it's hidden automatically
  (enforced by the database view, not just the browser).
- The public can only add, never edit or delete. You moderate from Supabase.
- A guidelines page explains the rules.

Before you share it widely, it's worth telling your IB coordinator about it.
A school that knows the site is moderated is much less likely to ask for it
to be shut down.

## Run it locally

```bash
cd rate-my-ib-teacher
npm install
npm run dev
```

With no configuration it runs in **demo mode**: data is saved in your browser
only, and it starts with a few made-up teachers so it isn't empty.

## Make it shared (so every student sees the same reviews)

1. Create a free project at [supabase.com](https://supabase.com).
2. SQL Editor → New query → paste `supabase/setup.sql` → Run.
3. Project Settings → API: copy the **Project URL** and the **anon public** key.
4. In GitHub: repo Settings → Secrets and variables → Actions → **Variables**,
   add `RMIBT_SUPABASE_URL` and `RMIBT_SUPABASE_ANON_KEY`.
   (For local dev, put them in `rate-my-ib-teacher/.env.local` as
   `VITE_SUPABASE_URL=` / `VITE_SUPABASE_ANON_KEY=`.)
5. The Pages workflow builds the site to `https://<user>.github.io/<repo>/teachers/`.

The anon key is designed to be public. What anyone can do with it is limited
by the row-level security rules in `setup.sql`.

Set the database up with an earlier version of the site? Run `setup.sql`
again. It's safe to re-run (tested), and adds the comment, traffic and admin
tables.

### Spam protection (Turnstile captcha)

Before a browser posts anything for the first time (teacher, review, comment
or report), it passes a Cloudflare Turnstile check. Most students never see a
puzzle; it decides in the background and only asks for a click if something
looks off. Supabase verifies the result itself and gives that browser an
anonymous session (no name, no email). The database only accepts posts from
those sessions, so a bot can't skip the check by calling the API directly.

On top of that, each session can add at most **5 teachers, 10 reviews, 30
comments, 20 reports and 200 reactions a day**. Hiding a review takes 3 reports from 3
different verified sessions. Admins are exempt. Change the limits at the
bottom of `setup.sql`.

Set it up once:

1. [dash.cloudflare.com](https://dash.cloudflare.com) (free account) →
   **Turnstile → Add widget**. Hostname: your site's domain, e.g.
   `yourname.github.io` (add `localhost` too for local testing). Widget mode:
   **Managed**. You get a **site key** and a **secret key**.
2. Supabase → **Authentication → Sign In / Providers**: turn on **Allow
   anonymous sign-ins**.
3. Supabase → **Authentication → Attack Protection** (called "Bot and Abuse
   Protection" in some versions): turn on **CAPTCHA protection**, choose
   **Cloudflare Turnstile**, paste the **secret key**, save.
4. GitHub → Settings → Secrets and variables → Actions → **Variables**: add
   `RMIBT_TURNSTILE_SITE_KEY` = the **site key**. (Locally:
   `VITE_TURNSTILE_SITE_KEY=` in `.env.local`.)
5. Run `setup.sql` again so the database requires verified sessions.

The secret key only ever goes in Supabase. The site key is public.

Without a site key the shared site shows "Posting is switched off" instead of
the submit buttons. That's deliberate: with step 3 on, Supabase would refuse
every post anyway.

Test keys from Cloudflare, for trying it out: site key
`1x00000000000000000000AA` always passes, `2x00000000000000000000AB` always
fails. In demo mode a site key just shows the widget (nothing is verified,
since there's no server).

Every anonymous session is a row in Supabase's Authentication → Users.
That's normal. You can clean up old ones there, or leave them.

### Set up your admin account

The admin page needs a login on the shared site. The database checks it, so
nobody else can read hidden content or delete anything even if they find the
page.

1. Supabase → **Authentication → Users → Add user**: your email and a strong
   password, with "Auto confirm" ticked.
2. SQL Editor:
   ```sql
   insert into admins (user_id) select id from auth.users where email = 'you@example.com';
   ```
3. Open `…/teachers/#/admin` and sign in. With CAPTCHA on, the sign-in form
   shows the Turnstile check too; Supabase requires it for every login.

Being signed in isn't enough to be admin: only accounts in the `admins` table
get any admin access, so anonymous student sessions (and anyone who manages
to create an account) see and can delete nothing. Leave "Allow new users to
sign up" on, since anonymous sign-ins can depend on it.

In demo mode the admin page needs no login and shows this browser's demo
data, so you can try it out.

### Traffic stats and privacy

Each page view stores only the page, a random per-browser id (to count
unique visitors) and the time. No IP address, name or device info, and no
third-party tracker, so no cookie banner is needed for it. Your own visits to
`#/admin` aren't counted. To keep the table small you can delete old views
now and then (the query is in `setup.sql`).

### Moderating by hand

The admin page covers day-to-day moderation. For anything else, in Supabase →
SQL Editor:

```sql
-- Most-reported reviews, with reasons
select r.*, count(x.*) as reports, array_agg(x.reason) as reasons
from reviews r join review_reports x on x.review_id = r.id
group by r.id order by reports desc;

delete from reviews  where id = '…';   -- remove a review
delete from teachers where id = '…';   -- remove a teacher and their reviews
delete from comments where id = '…';   -- remove a comment
```

## Known limits

- "One review per student" is per verified session. Someone determined can
  clear their browser data, pass the captcha again and review again. That's
  slow and manual, which stops scripts but not a determined person. To make
  it strict, require sign-in with school Google accounts (Supabase Auth).
- The word filter is short on purpose and English only. Extend `BLOCKED_WORDS`
  in `src/lib/moderation.ts` for your school.
