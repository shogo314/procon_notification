import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'プライバシーポリシー | Procon Notification',
};

export default function PrivacyPage() {
  return (
    <article className="max-w-2xl mx-auto space-y-5 leading-relaxed">
      <h1 className="text-2xl font-bold">プライバシーポリシー</h1>
      <section>
        <h2 className="text-lg font-semibold mb-2">取得する情報と利用目的</h2>
        <p>
          Procon Notification は、GitHub ログインを通じて認証に必要な GitHub アカウント識別子や、
          認証サービスに提供されるメールアドレスなどのアカウント情報を取り扱います。
          認証とデータの保存には Supabase を利用します。登録した表示名とサイト内のユーザー番号は、
          プロフィールの作成・表示とアカウント管理に使用します。
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold mb-2">公開する情報</h2>
        <p>
          表示名を登録すると公開プロフィールが作られ、表示名とサイト内のユーザー番号を誰でも閲覧できます。
          AtCoder や Codeforces のハンドルを登録した場合は、そのハンドルと各サイトの公開情報から定期取得した参加大会も表示します。
          ハンドルの変更や解除はアカウント画面から行えます。
          公開プロフィールに GitHub アカウント情報やメールアドレスは掲載しません。
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold mb-2">お問い合わせと退会</h2>
        <p>
          アカウント情報に関するお問い合わせや退会のご依頼は
          {' '}<a className="text-blue-700 underline" href="mailto:contact@shogo314.com">contact@shogo314.com</a>
          {' '}へお送りください。本人確認のうえ、退会時はログイン用アカウントと公開プロフィールを削除します。
        </p>
      </section>
    </article>
  );
}
