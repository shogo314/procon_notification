begin;

create function public.list_own_contest_links()
returns table (site text, handle text)
language sql stable security definer set search_path = ''
as $$
  select a.site, a.handle
  from public.profiles p
  join public.profile_contest_accounts a on a.profile_id = p.id
  where p.user_id = auth.uid();
$$;

revoke all on function public.list_own_contest_links() from public, anon, authenticated;
grant execute on function public.list_own_contest_links() to authenticated;

commit;
