-- Rate My IB Teacher — shared database setup.
-- Run once in your Supabase project: SQL Editor → New query → paste → Run.
--
-- Design:
--   • Anyone can READ teachers and (non-hidden) reviews.
--   • Anyone can ADD a teacher, a review or a report. Nobody can edit or delete
--     through the public API — you moderate from the Supabase dashboard.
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
  comment          text not null check (char_length(comment) between 40 and 1200),
  year             text not null check (char_length(year) <= 10),
  client_id        text not null,
  created_at       timestamptz not null default now(),
  -- One review per browser per teacher per subject.
  unique (teacher_id, subject, client_id)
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
create or replace view visible_reviews as
  select r.id, r.teacher_id, r.subject, r.level, r.overall, r.difficulty,
         r.workload, r.clarity, r.feedback, r.would_take_again, r.grade,
         r.tags, r.comment, r.year, r.created_at,
         (select count(*) from review_reports x where x.review_id = r.id)::int as reports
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

create policy "public read teachers" on teachers       for select using (true);
create policy "public add teachers"  on teachers       for insert with check (true);
create policy "public add reviews"   on reviews        for insert with check (true);
create policy "public add reports"   on review_reports for insert with check (true);

-- No select policy on reviews / review_reports → the public can't read them
-- directly; they read the view instead (which runs as its owner).
revoke all on teachers, reviews, review_reports from anon, authenticated;
grant select, insert on teachers to anon, authenticated;
grant insert on reviews, review_reports to anon, authenticated;
grant usage, select on sequence review_reports_id_seq to anon, authenticated;
grant select on visible_reviews to anon, authenticated;
grant execute on function add_teacher_subject(uuid, text) to anon, authenticated;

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
create policy "public add comments"        on comments        for insert with check (true);
create policy "public add comment reports" on comment_reports for insert with check (true);

revoke all on comments, comment_reports from anon, authenticated;
grant insert on comments, comment_reports to anon, authenticated;
grant usage, select on sequence comment_reports_id_seq to anon, authenticated;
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
-- Also turn OFF "Allow new users to sign up" under Authentication → Sign In
-- / Providers, so nobody else can create an account.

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
