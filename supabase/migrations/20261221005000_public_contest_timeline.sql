begin;

create function public.get_public_contest_timeline(p_id bigint, p_site text, p_offset integer)
returns table (accounts jsonb, contests jsonb, has_more boolean)
language sql stable security definer set search_path = ''
as $$
  with links as (
    select a.site, a.handle, a.refreshed_at
    from public.profile_contest_accounts p
    join public.contest_history_accounts a using (site, handle)
    where p.profile_id = p_id
  ), page_with_next as (
    select c.site, c.id, c.title, c.started_at
    from links a
    join public.contest_history_participations h using (site, handle)
    join public.contest_history_contests c on c.site = h.site and c.id = h.contest_id
    where (p_site is null or a.site = p_site) and p_offset >= 0
    order by c.started_at desc nulls last, c.site, c.id desc
    offset greatest(p_offset, 0) limit 51
  ), page as (
    select * from page_with_next order by started_at desc nulls last, site, id desc limit 50
  )
  select
    coalesce((select jsonb_agg(to_jsonb(a) order by a.site) from links a), '[]'::jsonb),
    coalesce((select jsonb_agg(to_jsonb(c) order by c.started_at desc nulls last, c.site, c.id desc) from page c), '[]'::jsonb),
    (select count(*) > 50 from page_with_next)
  where p_offset >= 0 and exists (select 1 from public.profiles p where p.id = p_id);
$$;

revoke all on function public.get_public_contest_timeline(bigint, text, integer) from public, anon, authenticated;
grant execute on function public.get_public_contest_timeline(bigint, text, integer) to anon, authenticated;

commit;
