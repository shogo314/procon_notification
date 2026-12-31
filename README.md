# Procon Notification

AtCoder、Codeforces、CodeChef などのプログラミングコンテストの日程をまとめたサイトです。開催予定、開催中、終了後24時間以内の大会を確認できます。

[コンテスト一覧を開く](https://procon-notification.pages.dev/)

## 開始告知を作る

「今後のコンテスト」の各大会には、告知用のボタンが2つあります。告知文には大会名、日本時間の開始時刻、大会URLが入ります。一覧の時刻はブラウザのタイムゾーンで表示します。

- 「今すぐ投稿」: 告知文を入力したXの投稿画面が開きます。この画面では予約できません。
- 「コピーして予約」: 告知文をクリップボードにコピーし、Xの通常の投稿画面を新しいタブで開きます。貼り付けてから、予約ボタンで日時を指定します。

CodeChef と LeetCode の告知には、大会名の先頭にそれぞれ `CodeChef`、`LeetCode` が付きます。Codeforces で同じラウンドの Div. 1〜3 のうち複数が同時に始まる場合は、どの部門の行からもまとめた告知を作成できます。

## ローカルで動かす

Node.js 22 を使い、リポジトリのルートで次のコマンドを実行します。

```sh
npm ci
npm run dev
```

ブラウザで [ローカルのコンテスト一覧](http://localhost:3000/) を開きます。大会情報は `data/contest/*.json`、最終更新日時は `data/meta.json` にあります。

## 公開用ビルド

```sh
npm run build
```

Next.js が静的ファイルを `out/` に生成します。Cloudflare Pages の出力ディレクトリには `out` を指定します。

## アカウント機能の設定

1. Supabase プロジェクトを作成し、SQL Editor かマイグレーションで
   [プロフィール用 SQL](supabase/migrations/20261221000000_profiles.sql) を適用します。
2. GitHub OAuth App を作成します。Authorization callback URL は Supabase の GitHub プロバイダー設定に表示される URL を指定します。
   Client ID と Client Secret は Supabase に設定し、使用するログイン方法は GitHub のみにします。
3. Supabase Auth の Site URL に本番サイトの URL を指定し、Redirect URLs に実際の戻り先（例
   `https://procon-notification.pages.dev/me`、`http://localhost:3000/me`）を追加します。
4. Cloudflare Pages のビルド環境またはローカルの `.env.local` に次の値を設定します。

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

   ブラウザ向けの公開可能キーを使用します。Supabase の秘密キーや GitHub の Client Secret はここに設定しません。

ログイン後に `/me` で表示名を登録すると公開プロフィールが作られます。
退会依頼は本人確認後に Supabase の Authentication → Users から該当ユーザーを削除します。
プロフィールも連動して削除され、公開番号は再利用されません。

## AtCoder 参加履歴の更新

1. [参加履歴用 SQL](supabase/migrations/20261221001000_atcoder_history.sql) を Supabase に適用します。
2. ログインして `/me` で AtCoder ハンドルを登録します。
3. 更新ジョブの Python 環境に `python3 -m pip install -r scripts/requirements.txt` で依存関係を入れます。
   実行環境には `SUPABASE_URL` と `SUPABASE_SECRET_KEY`（`sb_secret_...`）を用意します。
   秘密キーはサーバー側でのみ使い、Cloudflare Pages や `NEXT_PUBLIC_*` の変数には設定しません。
4. リポジトリのルートで `python3 scripts/sync_atcoder_history.py --handle <登録済みハンドル>` を実行し、
   公開プロフィールに履歴が出ることを確認します。
5. 大会一覧の定期更新と同じ環境で、上のコマンドから `--handle` を外したものを毎朝1回実行します。

更新ジョブは AtCoder の公開成績表からアルゴリズム・ヒューリスティックの両方を取得し、5秒以上間隔を空けます。
各ハンドルについて両方を取得できたときに Supabase に反映します。失敗時は前回の成功データを表示します。
同じハンドルを登録したプロフィール間では履歴データを共有します。

### Codeforces の Rated 参加履歴

[複数サイト対応の SQL](supabase/migrations/20261221002000_contest_history_sites.sql) と
[登録済みアカウント一覧の SQL](supabase/migrations/20261221003000_list_own_contest_links.sql) を順に適用します。
既存の AtCoder 履歴と登録は移行されます。`/me` で Codeforces ハンドルを登録したあと、
同じ Supabase 設定と Python 環境で次を実行します。

```sh
python3 scripts/sync_atcoder_history.py --site codeforces --handle <登録済みハンドル>
```

公開プロフィールで Rated 大会が表示されたら、既存の定期タスクのコマンドに `--site all` を追加します。
Codeforces の開催日は公式大会一覧と既存の大会データで照合し、どちらにも日時がない大会は「開催日不明」と表示します。

### DMOJ と Eolymp の参加履歴

[DMOJ と Eolymp 対応の SQL](supabase/migrations/20261221004000_dmoj_eolymp_history.sql) を追加で適用します。
`/me` で各サイトのユーザー名を登録できます。DMOJ は終了済み公開大会への本参加、Eolymp は Rated 大会が対象です。
既存の更新コマンドに `--site all` を指定すると、登録された全サイトが更新対象になります。
手動で1ユーザー分を確認する場合は `--site dmoj --handle <ユーザー名>` または
`--site eolymp --handle <ユーザー名>` を指定します。

公開プロフィールで全サイトの履歴を開催日時順に表示するには、
[参加履歴一覧の SQL](supabase/migrations/20261221005000_public_contest_timeline.sql) を追加で適用します。

### ShareOJ の参加履歴

[ShareOJ 対応の SQL](supabase/migrations/20261221006000_shareoj_history.sql) を追加で適用します。
`/me` で ShareOJ ハンドルを登録すると、公開ユーザー統計の大会履歴を定期ジョブで取り込みます。
ShareOJ 側で履歴を非公開にした場合は、次回の更新でプロフィールから大会履歴を外します。
手動確認には `python3 scripts/sync_atcoder_history.py --site shareoj --handle <ハンドル>` を使います。

公開プロフィールの日別ヒートマップと週別グラフには、
[参加回数の集計用 SQL](supabase/migrations/20261222000000_public_contest_activity.sql) と
[過去の集計期間を表示する SQL](supabase/migrations/20261222001000_public_contest_activity_periods.sql) を適用します。

### UOJ の Rated 参加履歴

[UOJ 対応の SQL](supabase/migrations/20261222002000_uoj_history.sql) を追加で適用します。
`/me` で UOJ のユーザー名を登録すると、公開レート推移に載る大会を定期ジョブで取り込みます。
大会の開始日時は公開大会一覧と照合します。
手動確認には `python3 scripts/sync_atcoder_history.py --site uoj --handle <ハンドル>` を使います。

### Nowcoder（牛客）の Rated 参加履歴

[Nowcoder 対応の SQL](supabase/migrations/20261222003000_nowcoder_history.sql) を追加で適用します。
`/me` に競技プロフィールのURLにある数値ユーザーIDを登録すると、公開レート履歴を定期ジョブで取り込みます。
手動確認には `python3 scripts/sync_atcoder_history.py --site nowcoder --handle <ユーザーID>` を使います。

### TLX（TOKI）の参加履歴

[TLX 対応の SQL](supabase/migrations/20261222004000_tlx_history.sql) を追加で適用します。
`/me` で TLX のユーザー名を登録すると、公開コンテスト履歴から Rated・Unrated の大会を取り込みます。
手動確認には `python3 scripts/sync_atcoder_history.py --site tlx --handle <ユーザー名>` を使います。

### DOJ の参加履歴

[DOJ 対応の SQL](supabase/migrations/20261222005000_doj_history.sql) を追加で適用します。
`/me` で DOJ のユーザー名を登録すると、公式 API から終了済みの公開大会への参加履歴を取り込みます。招待制大会は対象外です。
手動確認には `python3 scripts/sync_atcoder_history.py --site doj --handle <ユーザー名>` を使います。

### SamCoding の Rated 参加履歴

[SamCoding 対応の SQL](supabase/migrations/20261222006000_samcoding_history.sql) を追加で適用します。
`/me` で SamCoding のユーザー名を登録すると、公開レート履歴に載る Rated 大会を取り込みます。
手動確認には `python3 scripts/sync_atcoder_history.py --site samcoding --handle <ユーザー名>` を使います。

### KEP.uz の Rated 参加履歴

[KEP.uz 対応の SQL](supabase/migrations/20261222007000_kep_history.sql) を追加で適用します。
`/me` で KEP.uz のユーザー名を登録すると、公開レート履歴に載る競技プログラミング大会を取り込みます。
手動確認には `python3 scripts/sync_atcoder_history.py --site kep --handle <ユーザー名>` を使います。

### RoboContest の Rated 参加履歴

[RoboContest 対応の SQL](supabase/migrations/20261222008000_robocontest_history.sql) を追加で適用します。
`/me` で RoboContest のユーザー名を登録すると、公開レート履歴に載る Rated 大会を取り込みます。
手動確認には `python3 scripts/sync_atcoder_history.py --site robocontest --handle <ユーザー名>` を使います。

### Topcoder の Rated 参加履歴

[Topcoder 対応の SQL](supabase/migrations/20261222009000_topcoder_history.sql) を追加で適用します。
`/me` で Topcoder のハンドルを登録すると、公開レート履歴から SRM と Marathon Match を取り込みます。
表示と集計には API の履歴日付を使い、SRM の大会名とリンクは competitiveprogramming.info の大会一覧を参照します。
手動確認には `python3 scripts/sync_atcoder_history.py --site topcoder --handle <ハンドル>` を使います。

### CodeAny の Rated 参加履歴

[CodeAny 対応の SQL](supabase/migrations/20261222010000_codeany_history.sql) を追加で適用します。
`/me` で CodeAny のユーザー名を登録すると、公開プロフィールのレート履歴に載る Rated 大会を取り込みます。
手動確認には `python3 scripts/sync_atcoder_history.py --site codeany --handle <ユーザー名>` を使います。

### MarisaOJ のブラウザ取得

GUI が使える環境で初回に次の2行を実行します。

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
```

`python3 survey.py --marisaoj-browser` で MarisaOJ だけを更新します。
確認画面が出たら5分以内に手動で進めてください。一覧が表示されると自動で読み取り、ブラウザを閉じます。
専用プロファイルは `$XDG_DATA_HOME/procon_notification/marisaoj`（既定では
`~/.local/share/procon_notification/marisaoj`）に保存します。

確認画面が続く場合は普段のブラウザで公式一覧を HTML として保存し、
`python3 survey.py --marisaoj-html ~/Downloads/competitions.html` で取り込めます。

### CodeArena

定期実行するユーザーで初回のみ `python3 scripts/check_codearena.py --setup` を実行します。
認証情報は `~/.config/procon_notification/codearena.json` に平文で保存されます（権限 0600）。
設定ファイルがあると通常の `python3 survey.py` が毎回ログインして大会一覧を取得します。
単独確認には `python3 scripts/check_codearena.py` を使います。
