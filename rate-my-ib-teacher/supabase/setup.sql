-- Rate My IB Teacher — shared database setup.
-- Run once in your Supabase project: SQL Editor → New query → paste → Run.
--
-- Design:
--   • Anyone can READ teachers and (non-hidden) reviews.
--   • To ADD a teacher, review, comment or report you need a session, which
--     the site gets by passing a Turnstile captcha once (an anonymous sign-in
--     Supabase checks itself — see README → "Spam protection"). Each session
--     has daily limits. Nobody can edit or delete through the public API.
--   • A review with 3+ reports drops out of `visible_reviews` automatically.
--   • The raw `reviews` table is not readable by the public, so hidden reviews
--     and client ids never leave the database.

create extension if not exists pgcrypto;

create table if not exists teachers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 3 and 60),
  school      text not null check (char_length(school) between 2 and 80),
  subjects    text[] not null default '{}' check (cardinality(subjects) between 1 and 12),
  created_by  text,
  created_at  timestamptz not null default now()
);
create unique index if not exists teachers_name_school
  on teachers (lower(name), lower(school));

create table if not exists reviews (
  id               uuid primary key default gen_random_uuid(),
  teacher_id       uuid not null references teachers(id) on delete cascade,
  subject          text not null,
  level            text not null check (level in ('HL', 'SL', 'Core')),
  overall          int  not null check (overall between 1 and 5),
  difficulty       int  not null check (difficulty between 1 and 5),
  workload         int  not null check (workload between 1 and 5),
  clarity          int  not null check (clarity between 1 and 5),
  feedback         int  not null check (feedback between 1 and 5),
  would_take_again boolean not null,
  grade            int  check (grade between 1 and 7),
  tags             text[] not null default '{}' check (cardinality(tags) <= 3),
  comment          text not null default '' check (char_length(comment) <= 1200),
  year             text not null check (char_length(year) <= 10),
  client_id        text not null,
  created_at       timestamptz not null default now(),
  -- One review per browser per teacher per subject.
  unique (teacher_id, subject, client_id)
);

-- Fun ratings, "this class is like…" and survival tips. All optional.
-- Added as separate steps so databases from earlier versions get them too.
alter table reviews add column if not exists humour     int  check (humour between 1 and 5);
alter table reviews add column if not exists energy     int  check (energy between 1 and 5);
alter table reviews add column if not exists stories    int  check (stories between 1 and 5);
alter table reviews add column if not exists chill      int  check (chill between 1 and 5);
alter table reviews add column if not exists quiz_risk  int  check (quiz_risk between 1 and 5);
alter table reviews add column if not exists class_like text check (class_like in
  ('rollercoaster', 'gym', 'cafe', 'escape_room', 'podcast', 'documentary', 'marathon', 'sunday'));
alter table reviews add column if not exists tip        text check (char_length(tip) between 1 and 140);
-- Earlier versions required 40+ characters of text. Writing is now optional.
alter table reviews alter column comment set default '';
alter table reviews drop constraint if exists reviews_comment_check;
alter table reviews add constraint reviews_comment_check check (char_length(comment) <= 1200);

-- 👍 🙋 😂 🛟 on reviews. One of each kind per student per review.
create table if not exists review_reactions (
  review_id   uuid not null references reviews(id) on delete cascade,
  kind        text not null check (kind in ('helpful', 'same', 'funny', 'lifesaver')),
  client_id   text not null default auth.uid()::text,
  created_at  timestamptz not null default now(),
  primary key (review_id, kind, client_id)
);

create table if not exists review_reports (
  id          bigserial primary key,
  review_id   uuid not null references reviews(id) on delete cascade,
  reason      text not null check (char_length(reason) <= 200),
  client_id   text not null,
  created_at  timestamptz not null default now(),
  unique (review_id, client_id)
);

-- Public view: reviews minus client_id, minus anything reported 3+ times.
-- New columns must go at the end, or re-running this file fails.
create or replace view visible_reviews as
  select r.id, r.teacher_id, r.subject, r.level, r.overall, r.difficulty,
         r.workload, r.clarity, r.feedback, r.would_take_again, r.grade,
         r.tags, r.comment, r.year, r.created_at,
         (select count(*) from review_reports x where x.review_id = r.id)::int as reports,
         r.humour, r.energy, r.stories, r.chill, r.quiz_risk, r.class_like, r.tip,
         (select jsonb_object_agg(k.kind, k.n) from (
            select x.kind, count(*) as n from review_reactions x where x.review_id = r.id group by x.kind
          ) k) as reactions
  from reviews r
  where (select count(*) from review_reports x where x.review_id = r.id) < 3;

-- Lets a student add a subject to an existing teacher without granting UPDATE.
create or replace function add_teacher_subject(teacher uuid, subject text)
returns void language sql security definer set search_path = public as $$
  update teachers
     set subjects = array_append(subjects, subject)
   where id = teacher
     and not (subject = any(subjects))
     and cardinality(subjects) < 12;
$$;

-- ----------------------------- permissions ------------------------------
alter table teachers       enable row level security;
alter table reviews        enable row level security;
alter table review_reports enable row level security;

drop policy if exists "public read teachers"  on teachers;
drop policy if exists "public add teachers"   on teachers;
drop policy if exists "public add reviews"    on reviews;
drop policy if exists "public add reports"    on review_reports;

-- Who posted is filled in by the database from the session (auth.uid()), and
-- the policy rejects anything else, so it can't be faked from the browser.
alter table teachers       alter column created_by set default auth.uid()::text;
alter table reviews        alter column client_id  set default auth.uid()::text;
alter table review_reports alter column client_id  set default auth.uid()::text;

create policy "public read teachers" on teachers       for select using (true);
create policy "public add teachers"  on teachers       for insert to authenticated with check (created_by = auth.uid()::text);
create policy "public add reviews"   on reviews        for insert to authenticated with check (client_id  = auth.uid()::text);
create policy "public add reports"   on review_reports for insert to authenticated with check (client_id  = auth.uid()::text);

-- No select policy on reviews / review_reports → the public can't read them
-- directly; they read the view instead (which runs as its owner).
revoke all on teachers, reviews, review_reports from anon, authenticated;
grant select on teachers to anon, authenticated;
grant insert on teachers, reviews, review_reports to authenticated;
grant usage, select on sequence review_reports_id_seq to authenticated;
grant select on visible_reviews to anon, authenticated;
revoke all on function add_teacher_subject(uuid, text) from public, anon;
grant execute on function add_teacher_subject(uuid, text) to authenticated;

-- Reactions: students can add and take back their own, and see only their own
-- rows. Everyone else sees the totals in visible_reviews.
alter table review_reactions enable row level security;
drop policy if exists "own reactions read"   on review_reactions;
drop policy if exists "own reactions add"    on review_reactions;
drop policy if exists "own reactions delete" on review_reactions;
create policy "own reactions read"   on review_reactions for select to authenticated using (client_id = auth.uid()::text);
create policy "own reactions add"    on review_reactions for insert to authenticated with check (client_id = auth.uid()::text);
create policy "own reactions delete" on review_reactions for delete to authenticated using (client_id = auth.uid()::text);
revoke all on review_reactions from anon, authenticated;
grant select, insert, delete on review_reactions to authenticated;

-- ------------------------------ moderating ------------------------------
-- See what's been reported:
--   select r.*, count(x.*) as reports, array_agg(x.reason) as reasons
--   from reviews r join review_reports x on x.review_id = r.id
--   group by r.id order by reports desc;
-- Remove a review for good:   delete from reviews  where id = '...';
-- Remove a teacher + reviews: delete from teachers where id = '...';

-- ============================== comments ================================
-- Replies under a review. Same rules as reviews: anyone can add or report,
-- nobody can edit or delete through the API, 3 reports hides a comment.
-- (Safe to re-run: if you set up the site before comments existed, just run
-- this whole file again.)

create table if not exists comments (
  id          uuid primary key default gen_random_uuid(),
  review_id   uuid not null references reviews(id) on delete cascade,
  body        text not null check (char_length(body) between 2 and 500),
  client_id   text not null,
  created_at  timestamptz not null default now()
);
create index if not exists comments_review on comments (review_id);

create table if not exists comment_reports (
  id          bigserial primary key,
  comment_id  uuid not null references comments(id) on delete cascade,
  reason      text not null check (char_length(reason) <= 200),
  client_id   text not null,
  created_at  timestamptz not null default now(),
  unique (comment_id, client_id)
);

-- Only comments on reviews that are themselves still visible.
create or replace view visible_comments as
  select c.id, c.review_id, c.body, c.created_at,
         (select count(*) from comment_reports x where x.comment_id = c.id)::int as reports
  from comments c
  where c.review_id in (select id from visible_reviews)
    and (select count(*) from comment_reports x where x.comment_id = c.id) < 3;

alter table comments        enable row level security;
alter table comment_reports enable row level security;
drop policy if exists "public add comments"        on comments;
drop policy if exists "public add comment reports" on comment_reports;
alter table comments        alter column client_id set default auth.uid()::text;
alter table comment_reports alter column client_id set default auth.uid()::text;
create policy "public add comments"        on comments        for insert to authenticated with check (client_id = auth.uid()::text);
create policy "public add comment reports" on comment_reports for insert to authenticated with check (client_id = auth.uid()::text);

revoke all on comments, comment_reports from anon, authenticated;
grant insert on comments, comment_reports to authenticated;
grant usage, select on sequence comment_reports_id_seq to authenticated;
grant select on visible_comments to anon, authenticated;

-- Moderating comments:
--   select c.*, count(x.*) as reports from comments c
--   join comment_reports x on x.comment_id = c.id group by c.id order by reports desc;
--   delete from comments where id = '...';

-- ============================ traffic stats =============================
-- One row per page view: which page, a random per-browser id (for counting
-- unique visitors) and the time. No IP, no name, no device details.

create table if not exists page_views (
  id          bigserial primary key,
  path        text not null check (char_length(path) <= 100),
  client_id   text not null check (char_length(client_id) <= 64),
  created_at  timestamptz not null default now()
);
create index if not exists page_views_created on page_views (created_at);

alter table page_views enable row level security;
drop policy if exists "public add views" on page_views;
create policy "public add views" on page_views for insert with check (true);
revoke all on page_views from anon, authenticated;
grant insert on page_views to anon, authenticated;
grant usage, select on sequence page_views_id_seq to anon, authenticated;

-- Optional: keep the table small by dropping views older than a year.
--   delete from page_views where created_at < now() - interval '1 year';

-- =============================== admins =================================
-- Admins sign in with Supabase Auth (email + password). Being signed in is
-- not enough: the account must also be listed here. To make yourself admin:
--   1. Authentication → Users → Add user (email + password, auto-confirm).
--   2. Run:  insert into admins (user_id)
--            select id from auth.users where email = 'you@example.com';
-- Being signed in is never enough on its own: every admin permission below
-- checks the admins table, so anonymous (captcha) sessions and any other
-- account get no admin access. Keep "Allow new users to sign up" ON, since
-- the anonymous sign-ins that let students post can depend on it.

create table if not exists admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table admins enable row level security; -- no policies: unreadable via API
revoke all on admins from anon, authenticated;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;
grant execute on function is_admin() to anon, authenticated;

-- Admins can read everything (including hidden content and report reasons)
-- and delete. Nobody else gains anything: every policy checks is_admin().
do $$
declare t text;
begin
  foreach t in array array['reviews', 'comments', 'review_reports', 'comment_reports', 'page_views'] loop
    execute format('drop policy if exists "admin read" on %I', t);
    execute format('create policy "admin read" on %I for select to authenticated using (is_admin())', t);
    execute format('grant select on %I to authenticated', t);
  end loop;
  foreach t in array array['teachers', 'reviews', 'comments', 'review_reports', 'comment_reports'] loop
    execute format('drop policy if exists "admin delete" on %I', t);
    execute format('create policy "admin delete" on %I for delete to authenticated using (is_admin())', t);
    execute format('grant delete on %I to authenticated', t);
  end loop;
end $$;

-- Traffic totals for the admin dashboard, added up in the database so the
-- page never downloads every single page view.
create or replace function admin_traffic(num_days int default 30)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  since timestamptz := date_trunc('day', now()) - make_interval(days => num_days - 1);
begin
  if not is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return json_build_object(
    'views',    (select count(*) from page_views where created_at >= since),
    'visitors', (select count(distinct client_id) from page_views where created_at >= since),
    'by_day', (
      select coalesce(json_agg(json_build_object('day', d.day, 'views', coalesce(v.views, 0), 'visitors', coalesce(v.visitors, 0)) order by d.day), '[]'::json)
      from (select generate_series(since, date_trunc('day', now()), interval '1 day')::date as day) d
      left join (
        select created_at::date as day, count(*) as views, count(distinct client_id) as visitors
        from page_views where created_at >= since group by 1
      ) v on v.day = d.day
    ),
    'top_pages', (
      select coalesce(json_agg(p), '[]'::json) from (
        select path, count(*) as views from page_views
        where created_at >= since group by path order by views desc limit 10
      ) p
    )
  );
end $$;
revoke all on function admin_traffic(int) from public;
grant execute on function admin_traffic(int) to authenticated;

-- ============================= rate limits ==============================
-- Even a captcha-verified session can only post so much per day. Generous
-- for a real student, a wall for a spam script. Admins are exempt.
-- Change the numbers in the triggers below to taste.

create or replace function enforce_daily_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  max_per_day int  := tg_argv[0]::int;
  who_column  text := tg_argv[1];
  what        text := tg_argv[2];
  n int;
begin
  if is_admin() then
    return new;
  end if;
  execute format('select count(*) from %I where %I = $1 and created_at > now() - interval ''1 day''',
                 tg_table_name, who_column)
    into n using auth.uid()::text;
  if n >= max_per_day then
    raise exception 'Slow down: you can add up to % % a day. Try again tomorrow.', max_per_day, what
      using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists daily_limit on teachers;
drop trigger if exists daily_limit on reviews;
drop trigger if exists daily_limit on comments;
drop trigger if exists daily_limit on review_reports;
drop trigger if exists daily_limit on comment_reports;
drop trigger if exists daily_limit on review_reactions;
create trigger daily_limit before insert on teachers        for each row execute function enforce_daily_limit('5',  'created_by', 'teachers');
create trigger daily_limit before insert on reviews         for each row execute function enforce_daily_limit('10', 'client_id',  'reviews');
create trigger daily_limit before insert on comments        for each row execute function enforce_daily_limit('30', 'client_id',  'comments');
create trigger daily_limit before insert on review_reports  for each row execute function enforce_daily_limit('20', 'client_id',  'reports');
create trigger daily_limit before insert on comment_reports for each row execute function enforce_daily_limit('20', 'client_id',  'reports');
create trigger daily_limit before insert on review_reactions for each row execute function enforce_daily_limit('200', 'client_id', 'reactions');

-- ============================= lock down ================================
-- Keep this section LAST. Supabase grants the public API roles full access to
-- every new view and function by default. The two views run with their owner's
-- rights, so without this anyone could UPDATE or DELETE reviews through them.
revoke all on visible_reviews, visible_comments from public, anon, authenticated;
grant select on visible_reviews, visible_comments to anon, authenticated;
revoke all on function enforce_daily_limit() from public, anon, authenticated;
revoke all on function admin_traffic(int) from public, anon;
revoke all on function is_admin() from public, anon;
grant execute on function admin_traffic(int), is_admin() to authenticated;
