-- Shared storage for the trip planner web app.
--
-- Made to live inside a Supabase project that already holds other apps: everything here is named
-- trip_planner_, nothing else is changed, and running the file again keeps every saved trip.
--
-- Nobody signs in. Whoever has a trip's long random code can open and edit that trip, so the table
-- is closed to everyone and the two functions below, which both need the exact code, are the only
-- way in.

create table if not exists public.trip_planner_trips (
  id text primary key,
  data jsonb not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Supabase usually grants new tables to anon and authenticated, so take that back. Row level
-- security with no policies is the second lock, in case a grant ever returns.
alter table public.trip_planner_trips enable row level security;
revoke all on table public.trip_planner_trips from public, anon, authenticated;

-- Answers {"data": ..., "version": n}, or null when no trip has exactly this id.
create or replace function public.trip_planner_load(p_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('data', data, 'version', version)
  from public.trip_planner_trips
  where id = p_id;
$$;

-- p_base is the version the caller last saw, or null for a first save. Answers one of
--   {"status": "saved", "version": n}
--   {"status": "conflict", "version": n, "data": ...}   someone else saved first: merge, try again
--   null                                                p_base was given but the trip is gone
create or replace function public.trip_planner_save(p_id text, p_data jsonb, p_base integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_data jsonb;
  v_version integer;
begin
  if coalesce(length(p_id), 0) not between 20 and 64 then
    raise exception 'trip_planner: the id must be 20 to 64 characters' using errcode = '22023';
  end if;
  if jsonb_typeof(p_data) is distinct from 'object' then
    raise exception 'trip_planner: the trip must be a JSON object' using errcode = '22023';
  end if;
  if octet_length(p_data::text) > 256 * 1024 then
    raise exception 'trip_planner: the trip is over 256 KB' using errcode = '22023';
  end if;

  if p_base is null then
    -- The site is public, so anyone can start a trip. Refuse new ones long before they could fill
    -- the database that the other apps share.
    if not exists (select from public.trip_planner_trips where id = p_id)
      and (select sum(pg_column_size(data)) from public.trip_planner_trips) > 50 * 1024 * 1024
    then
      raise exception 'trip_planner: no room for new trips' using errcode = '53400';
    end if;

    -- When two first saves arrive at once, the slower one waits here, inserts nothing, and gets the
    -- winner's trip from the conflict answer below.
    insert into public.trip_planner_trips (id, data)
    values (p_id, p_data)
    on conflict (id) do nothing
    returning version into v_version;
  else
    update public.trip_planner_trips
    set data = p_data, version = version + 1, updated_at = now()
    where id = p_id and version = p_base
    returning version into v_version;
  end if;

  if v_version is not null then
    return jsonb_build_object('status', 'saved', 'version', v_version);
  end if;

  select data, version into v_data, v_version
  from public.trip_planner_trips
  where id = p_id;

  if v_version is null then
    return null;
  end if;
  return jsonb_build_object('status', 'conflict', 'version', v_version, 'data', v_data);
end;
$$;

-- Functions start out open to everyone. The app only ever calls these as anon.
revoke all on function public.trip_planner_load(text) from public, anon, authenticated;
revoke all on function public.trip_planner_save(text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.trip_planner_load(text) to anon;
grant execute on function public.trip_planner_save(text, jsonb, integer) to anon;
