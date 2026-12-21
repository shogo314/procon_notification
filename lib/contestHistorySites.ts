export type ContestHistorySite = {
  id: 'atcoder' | 'codeforces' | 'dmoj' | 'eolymp' | 'shareoj';
  name: string;
  coverage: string;
  handlePattern: RegExp;
  lowercaseHandle?: boolean;
  handleHelp: string;
  profileUrl: (handle: string) => string;
  contestUrl: (id: string) => string;
};

export const contestHistorySites: ContestHistorySite[] = [
  {
    id: 'atcoder',
    name: 'AtCoder',
    coverage: 'AtCoder の公開成績表に載る大会一覧',
    lowercaseHandle: true,
    handlePattern: /^[a-z0-9_]{1,64}$/,
    handleHelp: 'AtCoder ハンドルは半角英数字とアンダースコアで入力してください。',
    profileUrl: (handle) => `https://atcoder.jp/users/${encodeURIComponent(handle)}/history`,
    contestUrl: (id) => `https://atcoder.jp/contests/${encodeURIComponent(id)}`,
  },
  {
    id: 'codeforces',
    name: 'Codeforces',
    coverage: 'Codeforces の Rated 大会一覧',
    lowercaseHandle: true,
    handlePattern: /^(?!\.\.?$)[a-z0-9_.-]{1,64}$/,
    handleHelp: 'Codeforces ハンドルは半角英数字、アンダースコア、ピリオド、ハイフンで入力してください。',
    profileUrl: (handle) => `https://codeforces.com/profile/${encodeURIComponent(handle)}`,
    contestUrl: (id) => `https://codeforces.com/contest/${encodeURIComponent(id)}`,
  },
  {
    id: 'dmoj',
    name: 'DMOJ',
    coverage: 'DMOJ の終了済み公開大会への本参加履歴',
    handlePattern: /^(?!\.\.?$)[A-Za-z0-9_@.+-]{1,64}$/,
    handleHelp: 'DMOJ のユーザーページにあるユーザー名を入力してください。',
    profileUrl: (handle) => `https://dmoj.ca/user/${encodeURIComponent(handle)}`,
    contestUrl: (id) => `https://dmoj.ca/contest/${encodeURIComponent(id)}`,
  },
  {
    id: 'eolymp',
    name: 'Eolymp',
    coverage: 'Eolymp の Rated 大会一覧',
    handlePattern: /^(?!\.\.?$)[A-Za-z0-9_.-]{1,64}$/,
    handleHelp: 'Eolymp のユーザーページにあるユーザー名を入力してください。',
    profileUrl: (handle) => `https://eolymp.com/users/${encodeURIComponent(handle)}/rating`,
    contestUrl: (id) => `https://eolymp.com/contests/${encodeURIComponent(id)}`,
  },
  {
    id: 'shareoj',
    name: 'ShareOJ',
    coverage: 'ShareOJ の公開ユーザー統計に載る大会一覧',
    lowercaseHandle: true,
    handlePattern: /^[a-z][a-z0-9_]{2,19}$/,
    handleHelp: 'ShareOJ ハンドルは英字で始まる3〜20文字の半角英数字かアンダースコアです。',
    profileUrl: (handle) => `https://www.share-oj.net/users/${encodeURIComponent(handle)}`,
    contestUrl: (id) => `https://www.share-oj.net/contests/${encodeURIComponent(id)}`,
  },
];
