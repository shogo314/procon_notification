begin;

alter table public.contest_history_accounts
  drop constraint contest_history_accounts_site_check,
  drop constraint contest_history_accounts_check,
  add constraint contest_history_accounts_site_check check (site in ('atcoder', 'codeforces', 'dmoj', 'eolymp')),
  add constraint contest_history_accounts_handle_check check (
    (site = 'atcoder' and handle ~ '^[a-z0-9_]{1,64}$')
    or (site = 'codeforces' and handle ~ '^[a-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
    or (site = 'dmoj' and handle ~ '^[A-Za-z0-9_@.+-]{1,64}$' and handle not in ('.', '..'))
    or (site = 'eolymp' and handle ~ '^[A-Za-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
  );

alter table public.contest_history_contests
  drop constraint contest_history_contests_site_check,
  add constraint contest_history_contests_site_check check (site in ('atcoder', 'codeforces', 'dmoj', 'eolymp'));

commit;
