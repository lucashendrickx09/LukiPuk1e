-- Stockpile — cross-device sync.
--
-- Run this once in your Supabase project: SQL Editor → New query → paste → Run.
-- It is safe to run again; every statement is idempotent.
--
-- One row holds one synced portfolio. Its id is the SHA-256 of the sync code
-- the app generates, so the code itself never reaches the database.
--
-- Access model. The table has row level security switched on and NO policies,
-- so the public (anon) key cannot read, list, insert or update it at all. The
-- app goes through the two functions below instead, and each one only touches
-- the single row whose id it is given. Knowing a row's id is the permission:
-- ids are 256-bit hashes of ~79-bit random codes, so they cannot be guessed,
-- and nothing lets a caller list the ids that exist. (study-calendar's setup
-- uses `select using (true)`, which does let anyone with the key read every
-- row — that is not good enough for a portfolio.)

create table if not exists public.stockpile_sync (
  id          text primary key check (id ~ '^[0-9a-f]{64}$'),
  data        jsonb not null,
  version     bigint not null default 1,
  updated_at  timestamptz not null default now()
);

alter table public.stockpile_sync enable row level security;
revoke all on table public.stockpile_sync from anon, authenticated;

-- Read the synced document for one id. Returns no row if it does not exist.
create or replace function public.stockpile_pull(p_id text)
returns table (server_version bigint, server_data jsonb, server_updated_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.version, s.data, s.updated_at
  from public.stockpile_sync s
  where s.id = p_id;
$$;

-- Write the document, but only if nobody else has written since the caller
-- last read it (optimistic concurrency).
--
--   p_base = the version the caller last saw, or 0 if it has never synced.
--
-- If the row does not exist it is created. If it exists at version p_base it
-- is replaced and its version goes up by one. Otherwise nothing is written
-- and ok = false comes back with the current document, so the app can merge
-- its change on top and try again. That is what stops a phone and a laptop
-- editing at the same moment from silently erasing each other.
create or replace function public.stockpile_push(p_id text, p_data jsonb, p_base bigint)
returns table (ok boolean, server_version bigint, server_data jsonb, server_updated_at timestamptz)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
begin
  if p_id is null or p_id !~ '^[0-9a-f]{64}$' then
    raise exception 'stockpile_push: invalid sync id';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'stockpile_push: document must be a JSON object';
  end if;
  if octet_length(p_data::text) > 1000000 then
    raise exception 'stockpile_push: document larger than 1 MB';
  end if;

  return query
    insert into public.stockpile_sync as s (id, data, version, updated_at)
    values (p_id, p_data, 1, now())
    on conflict (id) do update
      set data = excluded.data,
          version = s.version + 1,
          updated_at = now()
      where s.version = p_base
    returning true, s.version, s.data, s.updated_at;

  if not found then
    -- Someone wrote first. Hand back what is there now.
    return query
      select false, s.version, s.data, s.updated_at
      from public.stockpile_sync s
      where s.id = p_id;
  end if;
end;
$$;

revoke all on function public.stockpile_pull(text) from public;
revoke all on function public.stockpile_push(text, jsonb, bigint) from public;
grant execute on function public.stockpile_pull(text) to anon, authenticated;
grant execute on function public.stockpile_push(text, jsonb, bigint) to anon, authenticated;
