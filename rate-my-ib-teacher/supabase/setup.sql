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
revoke all on reviews, review_reports from anon, authenticated;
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
