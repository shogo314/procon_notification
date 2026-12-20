begin;

create table public.atcoder_accounts (
  handle text primary key check (handle ~ '^[a-z0-9_]{1,64}$'),
  refreshed_at timestamptz
);

alter table public.profiles
  add column atcoder_handle text references public.atcoder_accounts (handle);

create index profiles_atcoder_handle_idx on public.profiles (atcoder_handle)
  where atcoder_handle is not null;

create table public.atcoder_contests (
  id text primary key check (id ~ '^[a-zA-Z0-9_-]+$'),
  title text not null check (btrim(title) <> ''),
  started_at timestamptz not null
);

create table public.atcoder_participations (
  handle text not null references public.atcoder_accounts (handle) on delete cascade,
  contest_id text not null references public.atcoder_contests (id),
  primary key (handle, contest_id)
);

alter table public.atcoder_accounts enable row level security;
alter table public.atcoder_contests enable row level security;
alter table public.atcoder_participations enable row level security;
revoke all on public.atcoder_accounts, public.atcoder_contests, public.atcoder_participations
  from public, anon, authenticated;

create function public.get_own_atcoder_link()
returns table (handle text)
language sql stable security definer set search_path = ''
as $$
  select p.atcoder_handle from public.profiles p where p.user_id = auth.uid();
$$;

create function public.set_own_atcoder_link(p_handle text)
returns table (handle text)
language plpgsql security definer set search_path = ''
as $$
declare
  profile_id bigint;
begin
  select p.id into profile_id from public.profiles p
    where p.user_id = auth.uid() for update;
  if not found then
    raise exception 'Profile required' using errcode = '42501';
  end if;

  if p_handle is not null then
    insert into public.atcoder_accounts (handle) values (p_handle)
      on conflict do nothing;
  end if;

  return query update public.profiles p set atcoder_handle = p_handle
    where p.id = profile_id returning p.atcoder_handle;
end;
$$;

create function public.get_public_atcoder_history(p_id bigint, p_offset integer)
returns table (handle text, refreshed_at timestamptz, contests jsonb, has_more boolean)
language sql stable security definer set search_path = ''
as $$
  select a.handle, a.refreshed_at, result.contests, result.has_more
  from public.profiles p
  join public.atcoder_accounts a on a.handle = p.atcoder_handle
  cross join lateral (
    with page_with_next as (
      select c.id, c.title, c.started_at
      from public.atcoder_participations h
      join public.atcoder_contests c on c.id = h.contest_id
      where h.handle = a.handle and p_offset >= 0
      order by c.started_at desc, c.id desc
      offset greatest(p_offset, 0) limit 51
    ), page as (
      select * from page_with_next order by started_at desc, id desc limit 50
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.started_at desc, page.id desc), '[]'::jsonb) as contests,
      (select count(*) > 50 from page_with_next) as has_more
    from page
  ) result
  where p.id = p_id and p_offset >= 0;
$$;

create function public.list_atcoder_sync_handles(p_after text, p_only text default null)
returns table (handle text)
language sql stable security definer set search_path = ''
as $$
  select a.handle from public.atcoder_accounts a
  where (p_after is null or a.handle > p_after)
    and (p_only is null or a.handle = p_only)
    and exists (select 1 from public.profiles p where p.atcoder_handle = a.handle)
  order by a.handle
  limit 200;
$$;

create function public.sync_atcoder_history(p_handle text, p_contests jsonb, p_fetched_at timestamptz)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if p_fetched_at is null or jsonb_typeof(p_contests) is distinct from 'array' then
    raise exception 'A history array and fetch timestamp are required' using errcode = '22023';
  end if;

  update public.atcoder_accounts a set refreshed_at = p_fetched_at
    where a.handle = p_handle
      and (a.refreshed_at is null or a.refreshed_at < p_fetched_at)
      and exists (select 1 from public.profiles p where p.atcoder_handle = a.handle);
  if not found then
    return false;
  end if;

  insert into public.atcoder_contests as c (id, title, started_at)
    select entry.id, entry.title, entry.started_at
    from jsonb_to_recordset(p_contests) entry(id text, title text, started_at timestamptz)
    order by entry.id
    on conflict (id) do update set title = excluded.title, started_at = excluded.started_at
    where (c.title, c.started_at) is distinct from (excluded.title, excluded.started_at);

  insert into public.atcoder_participations (handle, contest_id)
    select p_handle, entry.id from jsonb_to_recordset(p_contests) entry(id text)
    on conflict do nothing;

  delete from public.atcoder_participations h
    where h.handle = p_handle and not exists (
      select 1 from jsonb_to_recordset(p_contests) entry(id text) where entry.id = h.contest_id
    );

  return true;
end;
$$;

revoke all on function public.get_own_atcoder_link() from public, anon, authenticated;
revoke all on function public.set_own_atcoder_link(text) from public, anon, authenticated;
revoke all on function public.get_public_atcoder_history(bigint, integer) from public, anon, authenticated;
revoke all on function public.list_atcoder_sync_handles(text, text) from public, anon, authenticated;
revoke all on function public.sync_atcoder_history(text, jsonb, timestamptz) from public, anon, authenticated;

grant execute on function public.get_own_atcoder_link() to authenticated;
grant execute on function public.set_own_atcoder_link(text) to authenticated;
grant execute on function public.get_public_atcoder_history(bigint, integer) to anon, authenticated;
grant execute on function public.list_atcoder_sync_handles(text, text) to service_role;
grant execute on function public.sync_atcoder_history(text, jsonb, timestamptz) to service_role;

commit;
