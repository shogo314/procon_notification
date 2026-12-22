export type ContestHistorySite = {
  id: 'atcoder' | 'codeforces' | 'dmoj' | 'eolymp' | 'shareoj' | 'uoj' | 'nowcoder' | 'tlx' | 'doj' | 'samcoding' | 'kep' | 'robocontest' | 'topcoder' | 'codeany';
  name: string;
  coverage: string;
  handlePattern: RegExp;
  lowercaseHandle?: boolean;
  handleHelp: string;
  identifierLabel?: string;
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
  {
    id: 'uoj',
    name: 'UOJ',
    coverage: 'UOJ の公開レート推移に載る Rated 大会一覧',
    handlePattern: /^[A-Za-z0-9_]{1,64}$/,
    handleHelp: 'UOJ のユーザー名を半角英数字とアンダースコアで入力してください。',
    profileUrl: (handle) => `https://uoj.ac/user/profile/${encodeURIComponent(handle)}`,
    contestUrl: (id) => `https://uoj.ac/contest/${encodeURIComponent(id)}`,
  },
  {
    id: 'nowcoder',
    name: 'Nowcoder',
    coverage: 'Nowcoder（牛客）の公開レート履歴に載る Rated 大会一覧',
    handlePattern: /^[1-9][0-9]{0,18}$/,
    handleHelp: '牛客の競技プロフィールURLにある数字のユーザーIDを入力してください。',
    identifierLabel: 'ユーザーID',
    profileUrl: (handle) => `https://ac.nowcoder.com/acm/contest/profile/${encodeURIComponent(handle)}`,
    contestUrl: (id) => `https://ac.nowcoder.com/acm/contest/${encodeURIComponent(id)}`,
  },
  {
    id: 'tlx',
    name: 'TLX',
    coverage: 'TLX（TOKI）の公開コンテスト履歴に載る大会一覧',
    handlePattern: /^(?!\.\.?$)[A-Za-z0-9_.-]{1,64}$/,
    handleHelp: 'TLX の公開プロフィールにあるユーザー名を入力してください。',
    profileUrl: (handle) => `https://tlx.toki.id/profiles/${encodeURIComponent(handle)}/contest-history`,
    contestUrl: (id) => `https://tlx.toki.id/contests/${encodeURIComponent(id)}`,
  },
  {
    id: 'doj',
    name: 'DOJ',
    coverage: 'DOJ の終了済み公開大会への参加履歴',
    handlePattern: /^[A-Za-z0-9_]{1,64}$/,
    handleHelp: 'DOJ のユーザー名を大文字・小文字も含めて入力してください。',
    profileUrl: (handle) => `https://doj.kr/ja/user/${encodeURIComponent(handle)}`,
    contestUrl: (id) => `https://doj.kr/ja/contests/${encodeURIComponent(id)}`,
  },
  {
    id: 'samcoding',
    name: 'SamCoding',
    coverage: 'SamCoding の公開レート履歴に載る Rated 大会一覧',
    handlePattern: /^(?!\.\.?$)[A-Za-z0-9_.-]{1,64}$/,
    handleHelp: 'SamCoding の公開プロフィールにあるユーザー名を入力してください。',
    profileUrl: (handle) => `https://samcoding.uz/profile/${encodeURIComponent(handle)}`,
    contestUrl: (id) => `https://samcoding.uz/contests/${encodeURIComponent(id)}`,
  },
  {
    id: 'kep',
    name: 'KEP.uz',
    coverage: 'KEP.uz の公開レート履歴に載る競技プログラミング大会一覧',
    handlePattern: /^(?!\.\.?$)[A-Za-z0-9_.-]{1,64}$/,
    handleHelp: 'KEP.uz の公開プロフィールにあるユーザー名を入力してください。',
    profileUrl: (handle) => `https://kep.uz/users/${encodeURIComponent(handle)}#ratings`,
    contestUrl: (id) => `https://kep.uz/contests/${encodeURIComponent(id)}`,
  },
  {
    id: 'robocontest',
    name: 'RoboContest',
    coverage: 'RoboContest の公開レート履歴に載る Rated 大会一覧',
    handlePattern: /^(?!\.\.?$)[A-Za-z0-9_.-]{1,64}$/,
    handleHelp: 'RoboContest の公開プロフィールにあるユーザー名を入力してください。',
    profileUrl: (handle) => `https://robocontest.uz/profile/${encodeURIComponent(handle)}`,
    contestUrl: (id) => `https://robocontest.uz/olympiads/${encodeURIComponent(id)}`,
  },
  {
    id: 'topcoder',
    name: 'Topcoder',
    coverage: 'Topcoder の公開レート履歴に載る SRM と Marathon Match',
    handlePattern: /^(?!\.\.?$)[A-Za-z0-9_.-]{1,64}$/,
    handleHelp: 'Topcoder の公開プロフィールにあるハンドルを入力してください。',
    profileUrl: (handle) => `https://profiles.topcoder.com/${encodeURIComponent(handle)}`,
    contestUrl: (id) => id.startsWith('srm-')
      ? `https://competitiveprogramming.info/topcoder/srm/round/${encodeURIComponent(id.slice(4))}`
      : `https://www.topcoder.com/challenges/${encodeURIComponent(id)}`,
  },
  {
    id: 'codeany',
    name: 'CodeAny',
    coverage: 'CodeAny の公開レート履歴に載る Rated 大会一覧',
    handlePattern: /^(?!\.\.?$)[A-Za-z0-9_.-]{1,64}$/,
    handleHelp: 'CodeAny の公開プロフィールにあるユーザー名を入力してください。',
    profileUrl: (handle) => `https://codeany.org/en/users/${encodeURIComponent(handle)}`,
    contestUrl: (id) => `https://codeany.org/en/competition/${encodeURIComponent(id)}/overview`,
  },
];
