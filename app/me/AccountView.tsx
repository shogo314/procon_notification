'use client';

import type { User } from '@supabase/supabase-js';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  accountsEnabled,
  getProfilesClient,
  isValidDisplayName,
  normalizeDisplayName,
  profileUrl,
  type Profile,
} from '@/lib/profiles';
import ContestAccounts from './ContestAccountForm';

const actionClass = 'rounded border border-gray-400 px-4 py-2 hover:bg-gray-100 disabled:opacity-50';

export default function AccountView() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const client = getProfilesClient();
    if (!client) return;

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    let active = true;
    void client.auth.initialize().then(({ error }) => {
      if (!active) return;
      const url = new URL(window.location.href);
      if (error || url.searchParams.has('error') || url.searchParams.has('code') || url.hash.includes('error=')) {
        setError('GitHub でログインできませんでした。もう一度お試しください。');
        window.history.replaceState(window.history.state, '', url.pathname);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function signIn() {
    const client = getProfilesClient();
    if (!client) return;
    setError('');
    setPending(true);

    const { error } = await client.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: new URL('/me', window.location.origin).href },
    });
    if (error) {
      setError('GitHub でログインできませんでした。もう一度お試しください。');
      setPending(false);
    }
  }

  async function signOut() {
    const client = getProfilesClient();
    if (!client) return;
    setError('');
    setPending(true);

    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) setError('ログアウトできませんでした。もう一度お試しください。');
    setPending(false);
  }

  if (!accountsEnabled) {
    return <p>アカウント機能は現在利用できません。</p>;
  }
  if (user === undefined) return <p role="status">ログイン状態を確認しています…</p>;

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {user ? (
        <>
          {typeof user.user_metadata.user_name === 'string' && (
            <p className="text-sm text-gray-700">GitHub <bdi>{user.user_metadata.user_name}</bdi></p>
          )}
          <ProfileForm key={user.id} />
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={signOut} disabled={pending} className={actionClass}>ログアウト</button>
            <a className="text-blue-700 underline" href="mailto:contact@shogo314.com">退会について問い合わせる</a>
          </div>
        </>
      ) : (
        <>
          <p>GitHub でログインし、表示名を登録すると公開プロフィールが作成されます。</p>
          <button type="button" onClick={signIn} disabled={pending} className={actionClass}>GitHub でログイン</button>
        </>
      )}
      <Link className="inline-block text-blue-700 underline" href="/privacy">プライバシーポリシー</Link>
    </div>
  );
}

function ProfileForm() {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const client = getProfilesClient();
    if (!client) return;

    const controller = new AbortController();
    void (async () => {
      const { data, error } = await client.rpc('get_own_profile')
        .abortSignal(controller.signal).maybeSingle<Profile>();
      if (controller.signal.aborted) return;
      if (error) {
        setError('プロフィールを読み込めませんでした。');
        return;
      }
      setProfile(data);
      setName(data?.display_name ?? '');
    })();

    return () => controller.abort();
  }, [reload]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = getProfilesClient();
    if (!client || pending || profile === undefined) return;

    setError('');
    setSaved(false);
    const displayName = normalizeDisplayName(name);
    if (!isValidDisplayName(displayName)) {
      setError('表示名は1〜32文字で入力してください。改行や制御文字は使えません。');
      return;
    }

    setPending(true);
    const { data, error } = await client.rpc('save_own_profile', {
      p_display_name: displayName,
      p_register: profile === null,
    }).single<Profile>();
    setPending(false);

    if (error || !data) {
      setError('表示名を保存できませんでした。もう一度お試しください。');
      return;
    }
    setProfile(data);
    setName(data.display_name);
    setSaved(true);
  }

  if (profile === undefined) {
    return error ? (
      <div className="space-y-3">
        <p role="alert" className="text-red-700">{error}</p>
        <button className={actionClass} type="button" onClick={() => {
          setError('');
          setReload((attempt) => attempt + 1);
        }}>再読み込み</button>
      </div>
    ) : <p role="status">プロフィールを読み込んでいます…</p>;
  }

  return (
    <>
      <form onSubmit={save} className="space-y-3">
        <label htmlFor="display-name" className="block font-semibold">表示名</label>
        <input
          id="display-name"
          type="text"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setSaved(false);
          }}
          aria-describedby="display-name-help"
          className="w-full rounded border border-gray-400 px-3 py-2"
          disabled={pending}
          autoComplete="nickname"
          dir="auto"
          required
        />
        <p id="display-name-help" className="text-sm text-gray-700">
          表示名は公開されます。保存時に前後の空白を取り除き、Unicode NFC に正規化します。
          正規化後のコードポイントで1〜32文字です。日本語や絵文字も使えます。
        </p>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {saved && <p role="status">表示名を保存しました。</p>}
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={pending} className={actionClass}>
            {profile ? '表示名を保存' : '登録してプロフィールを公開'}
          </button>
          {profile && <Link href={profileUrl(profile.id)} className="text-blue-700 underline">公開プロフィール</Link>}
        </div>
      </form>
      {profile && <ContestAccounts />}
    </>
  );
}
