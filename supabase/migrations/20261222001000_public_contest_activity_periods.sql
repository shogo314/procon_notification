begin;

create function public.get_public_contest_activity_period(p_id bigint, p_site text, p_period integer)
returns table (starts_on date, ends_on date, days jsonb, has_older boolean)
language sql stable security definer set search_path = ''
as $$
  with latest as (
    select (current_timestamp at time zone 'Asia/Tokyo')::date as today
  ), dates as (
    select
      today - extract(dow from today)::integer - (p_period * 53 + 52) * 7 as starts_on,
      case when p_period = 0 then today
        else today - extract(dow from today)::integer - p_period * 53 * 7 + 6 end as ends_on
    from latest
    where p_period >= 0
  ), entries as (
    select (c.started_at at time zone 'Asia/Tokyo')::date as date
    from public.profile_contest_accounts p
    join public.contest_history_participations h using (site, handle)
    join public.contest_history_contests c on c.site = h.site and c.id = h.contest_id
    where p.profile_id = p_id and (p_site is null or p.site = p_site) and c.started_at is not null
  ), counts as (
    select e.date, count(*) as count
    from entries e cross join dates d
    where e.date between d.starts_on - 21 and d.ends_on
    group by e.date
  )
  select d.starts_on, d.ends_on, coalesce(
    (select jsonb_agg(to_jsonb(counts) order by counts.date) from counts),
    '[]'::jsonb
  ), exists (select 1 from entries e where e.date < d.starts_on)
  from dates d
  where exists (select 1 from public.profiles p where p.id = p_id);
$$;

revoke all on function public.get_public_contest_activity_period(bigint, text, integer) from public, anon, authenticated;
grant execute on function public.get_public_contest_activity_period(bigint, text, integer) to anon, authenticated;

commit;
