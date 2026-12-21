begin;

create table public.contest_history_accounts (
  site text not null check (site in ('atcoder', 'codeforces')),
  handle text not null,
  refreshed_at timestamptz,
  primary key (site, handle),
  check (
    (site = 'atcoder' and handle ~ '^[a-z0-9_]{1,64}$')
    or (site = 'codeforces' and handle ~ '^[a-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
  )
);

create table public.profile_contest_accounts (
  profile_id bigint not null references public.profiles (id) on delete cascade,
  site text not null,
  handle text not null,
  primary key (profile_id, site),
  foreign key (site, handle) references public.contest_history_accounts (site, handle)
);

create index profile_contest_accounts_handle_idx on public.profile_contest_accounts (site, handle);

create table public.contest_history_contests (
  site text not null check (site in ('atcoder', 'codeforces')),
  id text not null check (id ~ '^[a-zA-Z0-9_-]+$'),
  title text not null check (btrim(title) <> ''),
  started_at timestamptz,
  primary key (site, id),
  check (site <> 'atcoder' or started_at is not null)
);

create table public.contest_history_participations (
  site text not null,
  handle text not null,
  contest_id text not null,
  primary key (site, handle, contest_id),
  foreign key (site, handle) references public.contest_history_accounts (site, handle) on delete cascade,
  foreign key (site, contest_id) references public.contest_history_contests (site, id)
);

alter table public.contest_history_accounts enable row level security;
alter table public.profile_contest_accounts enable row level security;
alter table public.contest_history_contests enable row level security;
alter table public.contest_history_participations enable row level security;
revoke all on public.contest_history_accounts, public.profile_contest_accounts,
  public.contest_history_contests, public.contest_history_participations from public, anon, authenticated;

lock table public.profiles, public.atcoder_accounts, public.atcoder_contests, public.atcoder_participations
  in access exclusive mode;

insert into public.contest_history_accounts (site, handle, refreshed_at)
  select 'atcoder', handle, refreshed_at from public.atcoder_accounts;
insert into public.profile_contest_accounts (profile_id, site, handle)
  select id, 'atcoder', atcoder_handle from public.profiles where atcoder_handle is not null;
insert into public.contest_history_contests (site, id, title, started_at)
  select 'atcoder', id, title, started_at from public.atcoder_contests;
insert into public.contest_history_participations (site, handle, contest_id)
  select 'atcoder', handle, contest_id from public.atcoder_participations;

create function public.get_own_contest_link(p_site text)
returns table (handle text)
language sql stable security definer set search_path = ''
as $$
  select a.handle from public.profiles p
  left join public.profile_contest_accounts a on a.profile_id = p.id and a.site = p_site
  where p.user_id = auth.uid();
$$;

create function public.set_own_contest_link(p_site text, p_handle text)
returns table (handle text)
language plpgsql security definer set search_path = ''
as $$
declare
  owner_profile bigint;
begin
  select p.id into owner_profile from public.profiles p
    where p.user_id = auth.uid() for update;
  if not found then
    raise exception 'Profile required' using errcode = '42501';
  end if;

  if p_handle is null then
    delete from public.profile_contest_accounts a where a.profile_id = owner_profile and a.site = p_site;
  else
    insert into public.contest_history_accounts (site, handle) values (p_site, p_handle)
      on conflict do nothing;
    insert into public.profile_contest_accounts (profile_id, site, handle)
      values (owner_profile, p_site, p_handle)
      on conflict (profile_id, site) do update set handle = excluded.handle;
  end if;

  return query select p_handle;
end;
$$;

create function public.get_public_contest_history(p_site text, p_id bigint, p_offset integer)
returns table (handle text, refreshed_at timestamptz, contests jsonb, has_more boolean)
language sql stable security definer set search_path = ''
as $$
  select a.handle, a.refreshed_at, result.contests, result.has_more
  from public.profile_contest_accounts p
  join public.contest_history_accounts a on a.site = p.site and a.handle = p.handle
  cross join lateral (
    with page_with_next as (
      select c.id, c.title, c.started_at
      from public.contest_history_participations h
      join public.contest_history_contests c on c.site = h.site and c.id = h.contest_id
      where h.site = a.site and h.handle = a.handle and p_offset >= 0
      order by c.started_at desc nulls last, c.id desc
      offset greatest(p_offset, 0) limit 51
    ), page as (
      select * from page_with_next order by started_at desc nulls last, id desc limit 50
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.started_at desc nulls last, page.id desc), '[]'::jsonb) as contests,
      (select count(*) > 50 from page_with_next) as has_more
    from page
  ) result
  where p.profile_id = p_id and p.site = p_site and p_offset >= 0;
$$;

create function public.list_contest_sync_handles(p_site text, p_after text, p_only text default null)
returns table (handle text)
language sql stable security definer set search_path = ''
as $$
  select a.handle from public.contest_history_accounts a
  where a.site = p_site
    and (p_after is null or a.handle > p_after)
    and (p_only is null or a.handle = p_only)
    and exists (select 1 from public.profile_contest_accounts p where p.site = a.site and p.handle = a.handle)
  order by a.handle
  limit 200;
$$;

create function public.sync_contest_history(p_site text, p_handle text, p_contests jsonb, p_fetched_at timestamptz)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if p_fetched_at is null or jsonb_typeof(p_contests) is distinct from 'array' then
    raise exception 'A history array and fetch timestamp are required' using errcode = '22023';
  end if;

  update public.contest_history_accounts a set refreshed_at = p_fetched_at
    where a.site = p_site and a.handle = p_handle
      and (a.refreshed_at is null or a.refreshed_at < p_fetched_at)
      and exists (select 1 from public.profile_contest_accounts p where p.site = a.site and p.handle = a.handle);
  if not found then
    return false;
  end if;

  insert into public.contest_history_contests as c (site, id, title, started_at)
    select p_site, entry.id, entry.title, entry.started_at
    from jsonb_to_recordset(p_contests) entry(id text, title text, started_at timestamptz)
    order by entry.id
    on conflict (site, id) do update
      set title = excluded.title, started_at = coalesce(excluded.started_at, c.started_at)
    where (c.title, c.started_at) is distinct from (excluded.title, coalesce(excluded.started_at, c.started_at));

  insert into public.contest_history_participations (site, handle, contest_id)
    select p_site, p_handle, entry.id from jsonb_to_recordset(p_contests) entry(id text)
    on conflict do nothing;

  delete from public.contest_history_participations h
    where h.site = p_site and h.handle = p_handle and not exists (
      select 1 from jsonb_to_recordset(p_contests) entry(id text) where entry.id = h.contest_id
    );

  return true;
end;
$$;

revoke all on function public.get_own_contest_link(text) from public, anon, authenticated;
revoke all on function public.set_own_contest_link(text, text) from public, anon, authenticated;
revoke all on function public.get_public_contest_history(text, bigint, integer) from public, anon, authenticated;
revoke all on function public.list_contest_sync_handles(text, text, text) from public, anon, authenticated;
revoke all on function public.sync_contest_history(text, text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.get_own_contest_link(text) to authenticated;
grant execute on function public.set_own_contest_link(text, text) to authenticated;
grant execute on function public.get_public_contest_history(text, bigint, integer) to anon, authenticated;
grant execute on function public.list_contest_sync_handles(text, text, text) to service_role;
grant execute on function public.sync_contest_history(text, text, jsonb, timestamptz) to service_role;

-- Keep the deployed AtCoder UI and scheduled job compatible during rollout.
create or replace function public.get_own_atcoder_link()
returns table (handle text)
language sql stable security definer set search_path = ''
as $$ select * from public.get_own_contest_link('atcoder'); $$;

create or replace function public.set_own_atcoder_link(p_handle text)
returns table (handle text)
language sql security definer set search_path = ''
as $$ select * from public.set_own_contest_link('atcoder', p_handle); $$;

create or replace function public.get_public_atcoder_history(p_id bigint, p_offset integer)
returns table (handle text, refreshed_at timestamptz, contests jsonb, has_more boolean)
language sql stable security definer set search_path = ''
as $$ select * from public.get_public_contest_history('atcoder', p_id, p_offset); $$;

create or replace function public.list_atcoder_sync_handles(p_after text, p_only text default null)
returns table (handle text)
language sql stable security definer set search_path = ''
as $$ select * from public.list_contest_sync_handles('atcoder', p_after, p_only); $$;

create or replace function public.sync_atcoder_history(p_handle text, p_contests jsonb, p_fetched_at timestamptz)
returns boolean
language sql security definer set search_path = ''
as $$ select public.sync_contest_history('atcoder', p_handle, p_contests, p_fetched_at); $$;

alter table public.profiles drop column atcoder_handle;
drop table public.atcoder_participations, public.atcoder_contests, public.atcoder_accounts;

commit;
