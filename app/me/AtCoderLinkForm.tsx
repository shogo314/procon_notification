'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { getProfilesClient } from '@/lib/profiles';

type AtCoderLink = { handle: string | null };

export default function AtCoderLinkForm() {
  const [link, setLink] = useState<AtCoderLink | undefined>();
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const client = getProfilesClient();
    if (!client) return;
    const controller = new AbortController();

    void (async () => {
      const { data, error } = await client.rpc('get_own_atcoder_link')
        .abortSignal(controller.signal).single<AtCoderLink>();
      if (controller.signal.aborted) return;
      if (error || !data) {
        setError('AtCoder ハンドルを読み込めませんでした。');
        return;
      }
      setLink(data);
      setInput(data.handle ?? '');
    })();

    return () => controller.abort();
  }, [attempt]);

  async function save(handle: string | null) {
    const client = getProfilesClient();
    if (!client || pending || !link) return;

    setPending(true);
    setError('');
    setNotice('');
    const { data, error } = await client.rpc('set_own_atcoder_link', { p_handle: handle })
      .single<AtCoderLink>();
    setPending(false);
    if (error || !data) {
      setError('AtCoder ハンドルを更新できませんでした。もう一度お試しください。');
      return;
    }
    setLink(data);
    setInput(data.handle ?? '');
    setNotice(handle ? 'AtCoder ハンドルを登録しました。' : 'AtCoder ハンドルの登録を解除しました。');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const handle = input.trim().toLowerCase();
    if (!/^[a-z0-9_]{1,64}$/.test(handle)) {
      setNotice('');
      setError('AtCoder ハンドルは半角英数字とアンダースコアで入力してください。');
      return;
    }
    void save(handle);
  }

  const actionClass = 'rounded border border-gray-400 px-4 py-2 hover:bg-gray-100 disabled:opacity-50';

  return (
    <section aria-labelledby="atcoder-heading" className="space-y-3 border-t border-gray-200 pt-5">
      <h2 id="atcoder-heading" className="text-lg font-semibold">AtCoder 参加履歴</h2>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!link && (error ? (
        <button type="button" className={actionClass} onClick={() => {
          setError('');
          setAttempt((value) => value + 1);
        }}>再読み込み</button>
      ) : <p role="status">AtCoder ハンドルを読み込んでいます…</p>)}
      {link && (
        <form onSubmit={submit} className="space-y-3">
          <label htmlFor="atcoder-handle" className="block font-semibold">AtCoder ハンドル</label>
          <input
            id="atcoder-handle"
            type="text"
            aria-describedby="atcoder-handle-help"
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setNotice('');
              setError('');
            }}
            className="w-full rounded border border-gray-400 px-3 py-2"
            required
            maxLength={64}
            autoCapitalize="none"
            spellCheck={false}
            disabled={pending}
          />
          <p id="atcoder-handle-help" className="text-sm text-gray-700">
            登録したハンドルと、AtCoder の公開成績表に載る大会一覧が公開プロフィールに表示されます。
            ハンドルは小文字で保存され、参加履歴は定期更新で反映されます。
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="submit" className={actionClass}
              disabled={pending || input.trim().toLowerCase() === link.handle}>
              {link.handle ? '変更して公開' : '登録して公開'}
            </button>
            {link.handle && (
              <button type="button" className={actionClass} disabled={pending} onClick={() => void save(null)}>
                登録を解除
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
