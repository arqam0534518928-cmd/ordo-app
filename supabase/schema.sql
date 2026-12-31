-- Run once in the Supabase SQL Editor. Safe to re-run.
begin;

-- Only an opaque channel identifier and revision are visible to Realtime.
create table if not exists public.ordo_changes (
  channel_id uuid primary key default gen_random_uuid(),
  revision bigint not null default 0
);
alter table public.ordo_changes enable row level security;
revoke all on public.ordo_changes from public, anon, authenticated;
grant select on public.ordo_changes to anon;
drop policy if exists ordo_notifications on public.ordo_changes;
create policy ordo_notifications on public.ordo_changes for select to anon using (true);

create schema if not exists ordo_private;
revoke all on schema ordo_private from public, anon, authenticated;
create table if not exists ordo_private.documents (
  key_hash bytea primary key,
  channel_id uuid not null unique references public.ordo_changes(channel_id),
  records jsonb not null default '{}'::jsonb
);
alter table ordo_private.documents enable row level security;
revoke all on ordo_private.documents from public, anon, authenticated;

-- The 256-bit pairing code is a bearer credential. POST only, never put it
-- in a URL or channel. Only its digest is stored. No direct table writes.
create or replace function public.ordo_sync(
  pairing_code text, expected_revision bigint, changes jsonb, allow_create boolean
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  digest_key bytea;
  channel uuid;
  current_revision bigint;
  snapshot jsonb;
begin
  if pairing_code is null or pairing_code !~ '^[0-9a-f]{64}$'
      or changes is null or jsonb_typeof(changes) <> 'object' then
    raise exception 'Invalid sync request';
  end if;
  if exists (
    select 1 from jsonb_object_keys(changes) as k(name)
    where name !~ '^ordo:(day:[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}|targets:[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}|preferences|finance:v1|body:readings:v1|training:v1|training:thresholds)$'
  ) then
    raise exception 'Invalid record';
  end if;
  digest_key := sha256(convert_to(pairing_code, 'UTF8'));
  -- Serialise first use and competing writers for this workspace only.
  perform pg_advisory_xact_lock(hashtextextended(encode(digest_key, 'hex'), 0));
  select d.channel_id, c.revision into channel, current_revision
    from ordo_private.documents d join public.ordo_changes c using (channel_id)
    where d.key_hash = digest_key;
  if not found then
    if allow_create is not true then raise exception 'Unknown pairing code'; end if;
    insert into public.ordo_changes default values returning channel_id, revision into channel, current_revision;
    insert into ordo_private.documents (key_hash, channel_id) values (digest_key, channel);
  end if;
  if expected_revision is distinct from current_revision then
    -- Stale writers must merge against this snapshot and try again.
    select records into snapshot from ordo_private.documents where key_hash = digest_key;
  elsif changes <> '{}'::jsonb then
    update ordo_private.documents set records = records || changes where key_hash = digest_key;
    update public.ordo_changes set revision = revision + 1 where channel_id = channel
      returning revision into current_revision;
  end if;
  return jsonb_build_object('channel',channel,'revision',current_revision,'records',snapshot);
end;
$$;
revoke all on function public.ordo_sync(text,bigint,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.ordo_sync(text,bigint,jsonb,boolean) to anon;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'ordo_changes') then
    alter publication supabase_realtime add table public.ordo_changes;
  end if;
end;
$$;
notify pgrst, 'reload schema';
commit;
