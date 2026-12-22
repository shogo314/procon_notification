begin;

create or replace function public.get_public_contest_activity(p_id bigint, p_site text)
returns table (today date, days jsonb)
language sql stable security definer set search_path = ''
as $$
  with dates as (
    select (current_timestamp at time zone 'Asia/Tokyo')::date as today
  ), counts as (
    select (c.started_at at time zone 'Asia/Tokyo')::date as date, count(*) as count
    from public.profile_contest_accounts p
    join public.contest_history_participations h using (site, handle)
    join public.contest_history_contests c on c.site = h.site and c.id = h.contest_id
    cross join dates d
    where p.profile_id = p_id and (p_site is null or p.site = p_site)
      and c.started_at >= (d.today - extract(dow from d.today)::integer - 52 * 7)::timestamp at time zone 'Asia/Tokyo'
      and c.started_at < (d.today + 1)::timestamp at time zone 'Asia/Tokyo'
    group by 1
  )
  select d.today, coalesce(
    (select jsonb_agg(to_jsonb(counts) order by counts.date) from counts),
    '[]'::jsonb
  )
  from dates d
  where exists (select 1 from public.profiles p where p.id = p_id);
$$;

revoke all on function public.get_public_contest_activity(bigint, text) from public, anon, authenticated;
grant execute on function public.get_public_contest_activity(bigint, text) to anon, authenticated;

commit;
