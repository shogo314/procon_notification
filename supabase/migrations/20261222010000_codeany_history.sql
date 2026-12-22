begin;

alter table public.contest_history_accounts
  drop constraint contest_history_accounts_site_check,
  drop constraint contest_history_accounts_handle_check,
  add constraint contest_history_accounts_site_check
    check (site in ('atcoder', 'codeforces', 'dmoj', 'eolymp', 'shareoj', 'uoj', 'nowcoder', 'tlx', 'doj', 'samcoding', 'kep', 'robocontest', 'topcoder', 'codeany')),
  add constraint contest_history_accounts_handle_check check (
    (site = 'atcoder' and handle ~ '^[a-z0-9_]{1,64}$')
    or (site = 'codeforces' and handle ~ '^[a-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
    or (site = 'dmoj' and handle ~ '^[A-Za-z0-9_@.+-]{1,64}$' and handle not in ('.', '..'))
    or (site = 'eolymp' and handle ~ '^[A-Za-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
    or (site = 'shareoj' and handle ~ '^[a-z][a-z0-9_]{2,19}$')
    or (site = 'uoj' and handle ~ '^[A-Za-z0-9_]{1,64}$')
    or (site = 'nowcoder' and handle ~ '^[1-9][0-9]{0,18}$')
    or (site = 'tlx' and handle ~ '^[A-Za-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
    or (site = 'doj' and handle ~ '^[A-Za-z0-9_]{1,64}$')
    or (site = 'samcoding' and handle ~ '^[A-Za-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
    or (site = 'kep' and handle ~ '^[A-Za-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
    or (site = 'robocontest' and handle ~ '^[A-Za-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
    or (site = 'topcoder' and handle ~ '^[A-Za-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
    or (site = 'codeany' and handle ~ '^[A-Za-z0-9_.-]{1,64}$' and handle not in ('.', '..'))
  );

alter table public.contest_history_contests
  drop constraint contest_history_contests_site_check,
  add constraint contest_history_contests_site_check
    check (site in ('atcoder', 'codeforces', 'dmoj', 'eolymp', 'shareoj', 'uoj', 'nowcoder', 'tlx', 'doj', 'samcoding', 'kep', 'robocontest', 'topcoder', 'codeany'));

commit;
