-- Loo Tracker — shared backend.
-- Run once in your Supabase project: SQL Editor → New query → paste → Run.
-- Then: Authentication → Sign In / Providers → enable "Allow anonymous sign-ins".
--
-- Every visitor gets an anonymous account automatically, so each person can
-- leave one rating and one verification vote per toilet. Everyone can read
-- everything; people can only write rows as themselves.

create extension if not exists pgcrypto;

-- ── Toilets ─────────────────────────────────────────────────────────────────
create table if not exists toilets (
  id            uuid primary key default gen_random_uuid(),
  osm_id        text unique,                          -- 'node/123' when copied from OpenStreetMap
  name          text not null default 'Public toilet' check (char_length(name) between 1 and 120),
  lat           double precision not null check (lat between -90 and 90),
  lng           double precision not null check (lng between -180 and 180),
  fee_status    text not null default 'unknown' check (fee_status in ('free', 'paid', 'unknown')),
  fee_amount    numeric(8, 2) check (fee_amount >= 0),
  fee_currency  text check (fee_currency ~ '^[A-Z]{3}$'),
  pay_methods   text[] not null default '{}',
  toilet_count  int check (toilet_count between 1 and 200),
  accessible    boolean,
  baby_change   boolean,
  opening_hours text check (char_length(opening_hours) <= 200),
  notes         text check (char_length(notes) <= 1000),
  created_by    uuid default auth.uid() references auth.users on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists toilets_lat_lng on toilets (lat, lng);

-- ── Reviews: one per person per toilet (re-rating updates it) ───────────────
create table if not exists reviews (
  id           uuid primary key default gen_random_uuid(),
  toilet_id    uuid not null references toilets on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  author_name  text check (char_length(author_name) <= 40),
  overall      smallint not null check (overall between 1 and 5),
  cleanliness  smallint not null check (cleanliness between 1 and 5),
  busyness     smallint not null check (busyness between 1 and 4),   -- 1 quiet … 4 queues
  fee_status   text not null default 'unknown' check (fee_status in ('free', 'paid', 'unknown')),
  fee_amount   numeric(8, 2) check (fee_amount >= 0),
  fee_currency text check (fee_currency ~ '^[A-Z]{3}$'),
  pay_methods  text[] not null default '{}',
  comment      text check (char_length(comment) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (toilet_id, user_id)
);
create index if not exists reviews_toilet on reviews (toilet_id);

-- ── Photos (files live in the toilet-photos storage bucket) ─────────────────
create table if not exists photos (
  id         uuid primary key default gen_random_uuid(),
  toilet_id  uuid not null references toilets on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  path       text not null,
  created_at timestamptz not null default now()
);
create index if not exists photos_toilet on photos (toilet_id);

-- ── Verification votes: "it's here" / "it's gone" ───────────────────────────
create table if not exists verifications (
  toilet_id  uuid not null references toilets on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  verdict    text not null check (verdict in ('exists', 'gone')),
  created_at timestamptz not null default now(),
  primary key (toilet_id, user_id)
);

-- ── Row level security ──────────────────────────────────────────────────────
alter table toilets       enable row level security;
alter table reviews       enable row level security;
alter table photos        enable row level security;
alter table verifications enable row level security;

drop policy if exists "read toilets" on toilets;
drop policy if exists "add toilets" on toilets;
drop policy if exists "edit own toilets" on toilets;
create policy "read toilets"     on toilets for select using (true);
create policy "add toilets"      on toilets for insert to authenticated with check (created_by = auth.uid());
create policy "edit own toilets" on toilets for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());

drop policy if exists "read reviews" on reviews;
drop policy if exists "write own reviews" on reviews;
drop policy if exists "update own reviews" on reviews;
drop policy if exists "delete own reviews" on reviews;
create policy "read reviews"       on reviews for select using (true);
create policy "write own reviews"  on reviews for insert to authenticated with check (user_id = auth.uid());
create policy "update own reviews" on reviews for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own reviews" on reviews for delete to authenticated using (user_id = auth.uid());

drop policy if exists "read photos" on photos;
drop policy if exists "add own photos" on photos;
drop policy if exists "delete own photos" on photos;
create policy "read photos"       on photos for select using (true);
create policy "add own photos"    on photos for insert to authenticated
  with check (user_id = auth.uid() and split_part(path, '/', 1) = auth.uid()::text);
create policy "delete own photos" on photos for delete to authenticated using (user_id = auth.uid());

drop policy if exists "read votes" on verifications;
drop policy if exists "vote" on verifications;
drop policy if exists "change vote" on verifications;
create policy "read votes"  on verifications for select using (true);
create policy "vote"        on verifications for insert to authenticated with check (user_id = auth.uid());
create policy "change vote" on verifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── Map view with ratings, photo and verification counts ────────────────────
-- Each person counts once toward verification, with their most recent word:
-- an explicit vote, a review (you only rate a toilet you found), or having
-- added it. Mirrors countVotes() in src/lib/stats.ts.
create or replace view toilets_with_stats with (security_invoker = on) as
select
  t.*,
  coalesce(r.review_count, 0) as review_count,
  r.avg_overall, r.avg_cleanliness, r.avg_busyness,
  coalesce(p.photo_count, 0) as photo_count,
  p.cover_path,
  coalesce(v.confirms, 0) as confirms,
  coalesce(v.disputes, 0) as disputes,
  f.fee_status   as reported_fee_status,
  f.fee_amount   as reported_fee_amount,
  f.fee_currency as reported_fee_currency,
  f.pay_methods  as reported_pay_methods,
  f.updated_at   as reported_fee_at
from toilets t
left join lateral (
  select count(*) as review_count,
         avg(overall)::float8 as avg_overall,
         avg(cleanliness)::float8 as avg_cleanliness,
         avg(busyness)::float8 as avg_busyness
  from reviews where toilet_id = t.id
) r on true
left join lateral (
  select count(*) as photo_count,
         (array_agg(path order by created_at desc))[1] as cover_path
  from photos where toilet_id = t.id
) p on true
left join lateral (
  select count(*) filter (where verdict = 'exists') as confirms,
         count(*) filter (where verdict = 'gone')   as disputes
  from (
    select distinct on (user_id) user_id, verdict
    from (
      select user_id, verdict, created_at from verifications where toilet_id = t.id
      union all
      select user_id, 'exists', updated_at from reviews where toilet_id = t.id
      union all
      select t.created_by, 'exists', t.created_at where t.created_by is not null and t.osm_id is null
    ) e
    order by user_id, created_at desc
  ) latest
) v on true
left join lateral (
  select fee_status, fee_amount, fee_currency, pay_methods, updated_at
  from reviews
  where toilet_id = t.id and fee_status <> 'unknown'
  order by updated_at desc
  limit 1
) f on true;

grant select on toilets_with_stats to anon, authenticated;

-- ── Photo storage ───────────────────────────────────────────────────────────
-- Public bucket (anyone can view photos); uploads go under <your user id>/…
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('toilet-photos', 'toilet-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true;

drop policy if exists "toilet photos upload" on storage.objects;
drop policy if exists "toilet photos delete own" on storage.objects;
create policy "toilet photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'toilet-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "toilet photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'toilet-photos' and owner = auth.uid());
