begin;

create table public.profiles (
  id bigint generated always as identity primary key,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  display_name text not null,
  constraint profiles_display_name_valid check (
    char_length(display_name) between 1 and 32
    and display_name is nfc normalized
    and display_name = btrim(
      display_name,
      U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'
    )
    and display_name !~ U&'[\0001-\001F\007F-\009F\2028\2029\061C\200E\200F\202A-\202E\2066-\2069]'
  )
);

alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated;

-- Return bigint IDs as text so JavaScript preserves every digit.
create function public.get_public_profile(p_id bigint)
returns table (id text, display_name text)
language sql stable security definer set search_path = ''
as $$
  select p.id::text, p.display_name from public.profiles p where p.id = p_id;
$$;

create function public.get_own_profile()
returns table (id text, display_name text)
language sql stable security definer set search_path = ''
as $$
  select p.id::text, p.display_name from public.profiles p where p.user_id = auth.uid();
$$;

create function public.save_own_profile(p_display_name text, p_register boolean)
returns table (id text, display_name text)
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_register then
    insert into public.profiles (user_id, display_name)
    values (owner_id, p_display_name)
    on conflict (user_id) do nothing;
  else
    update public.profiles p
    set display_name = p_display_name
    where p.user_id = owner_id;
  end if;

  return query
    select p.id::text, p.display_name from public.profiles p where p.user_id = owner_id;
end;
$$;

revoke all on function public.get_public_profile(bigint) from public, anon, authenticated;
revoke all on function public.get_own_profile() from public, anon, authenticated;
revoke all on function public.save_own_profile(text, boolean) from public, anon, authenticated;
grant execute on function public.get_public_profile(bigint) to anon, authenticated;
grant execute on function public.get_own_profile() to authenticated;
grant execute on function public.save_own_profile(text, boolean) to authenticated;

commit;
