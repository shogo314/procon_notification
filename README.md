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
