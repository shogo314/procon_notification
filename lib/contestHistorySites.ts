export type ContestHistorySite = {
  id: 'atcoder' | 'codeforces';
  name: string;
  heading: string;
  coverage: string;
  handlePattern: RegExp;
  handleHelp: string;
  profileUrl: (handle: string) => string;
  contestUrl: (id: string) => string;
};

export const contestHistorySites: ContestHistorySite[] = [
  {
    id: 'atcoder',
    name: 'AtCoder',
    heading: 'AtCoder 参加履歴',
    coverage: 'AtCoder の公開成績表に載る大会一覧',
    handlePattern: /^[a-z0-9_]{1,64}$/,
    handleHelp: 'AtCoder ハンドルは半角英数字とアンダースコアで入力してください。',
    profileUrl: (handle) => `https://atcoder.jp/users/${encodeURIComponent(handle)}/history`,
    contestUrl: (id) => `https://atcoder.jp/contests/${encodeURIComponent(id)}`,
  },
  {
    id: 'codeforces',
    name: 'Codeforces',
    heading: 'Codeforces の Rated 参加履歴',
    coverage: 'Codeforces の Rated 大会一覧',
    handlePattern: /^(?!\.\.?$)[a-z0-9_.-]{1,64}$/,
    handleHelp: 'Codeforces ハンドルは半角英数字、アンダースコア、ピリオド、ハイフンで入力してください。',
    profileUrl: (handle) => `https://codeforces.com/profile/${encodeURIComponent(handle)}`,
    contestUrl: (id) => `https://codeforces.com/contest/${encodeURIComponent(id)}`,
  },
];
