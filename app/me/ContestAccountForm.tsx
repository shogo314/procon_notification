'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { getProfilesClient } from '@/lib/profiles';
import { contestHistorySites, type ContestHistorySite } from '@/lib/contestHistorySites';

type ContestAccountLink = { handle: string | null };
type RegisteredAccount = { site: ContestHistorySite['id']; handle: string };

const actionClass = 'rounded border border-gray-400 px-4 py-2 hover:bg-gray-100 disabled:opacity-50';

export default function ContestAccounts() {
  const [selectedId, setSelectedId] = useState('');
  const [accounts, setAccounts] = useState<RegisteredAccount[] | undefined>();
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const selectedSite = contestHistorySites.find((site) => site.id === selectedId);
  const selectedHandle = accounts?.find((account) => account.site === selectedId)?.handle ?? null;

  useEffect(() => {
    const client = getProfilesClient();
    if (!client) return;
    const controller = new AbortController();

    void (async () => {
      const { data, error } = await client.rpc('list_own_contest_links')
        .abortSignal(controller.signal).returns<RegisteredAccount[]>();
      if (controller.signal.aborted) return;
      if (error || !Array.isArray(data)) {
        setLoadError(true);
        return;
      }
      setAccounts(data);
    })();

    return () => controller.abort();
  }, [attempt]);

  async function save(site: ContestHistorySite['id'], handle: string | null) {
    const client = getProfilesClient();
    if (!client || pending) return false;

    setPending(true);
    const { data, error } = await client.rpc('set_own_contest_link', { p_site: site, p_handle: handle })
      .single<ContestAccountLink>();
    setPending(false);
    if (error || !data) return false;

    setAccounts((current) => {
      const others = (current ?? []).filter((account) => account.site !== site);
      return data.handle === null ? others : [...others, { site, handle: data.handle }];
    });
    return true;
  }

  return (
    <section className="space-y-4 border-t border-gray-200 pt-5" aria-labelledby="contest-accounts-heading">
      <h2 id="contest-accounts-heading" className="text-lg font-semibold">競技サイトのアカウント</h2>
      {loadError ? (
        <div className="space-y-3">
          <p role="alert" className="text-red-700">登録済みのアカウントを読み込めませんでした。</p>
          <button type="button" className={actionClass} onClick={() => {
            setLoadError(false);
            setAttempt((value) => value + 1);
          }}>再読み込み</button>
        </div>
      ) : accounts === undefined ? (
        <p role="status">登録済みのアカウントを読み込んでいます…</p>
      ) : (
        <>
          <h3 className="text-sm font-semibold">登録済みのアカウント</h3>
          {accounts.length === 0 ? <p className="text-sm text-gray-700">登録済みのアカウントはありません。</p> : (
            <ul className="divide-y divide-gray-200 border-y border-gray-200">
              {contestHistorySites.map((site) => {
                const account = accounts.find((entry) => entry.site === site.id);
                if (!account) return null;
                return (
                  <li key={site.id} className="flex items-center justify-between gap-4 py-2">
                    <span className="min-w-0 wrap-anywhere">{site.name} <bdi>{account.handle}</bdi></span>
                    <button type="button" className="shrink-0 text-sm text-blue-700 underline disabled:opacity-50"
                      aria-label={`${site.name} を編集`} disabled={pending}
                      onClick={() => {
                        setSelectedId(site.id);
                        document.getElementById('contest-account-site')?.focus();
                      }}>
                      編集
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="space-y-2">
            <label htmlFor="contest-account-site" className="block text-sm font-semibold">競技サイト</label>
            <select
              id="contest-account-site"
              className="w-full rounded border border-gray-400 bg-white px-3 py-2 sm:w-64"
              value={selectedId}
              disabled={pending}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              <option value="">サイトを選択</option>
              {contestHistorySites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
            </select>
          </div>
          {selectedSite && (
            <ContestAccountForm key={selectedSite.id} site={selectedSite} handle={selectedHandle}
              pending={pending} onSave={(handle) => save(selectedSite.id, handle)} />
          )}
        </>
      )}
    </section>
  );
}

function ContestAccountForm({ site, handle, pending, onSave }: {
  site: ContestHistorySite;
  handle: string | null;
  pending: boolean;
  onSave: (handle: string | null) => Promise<boolean>;
}) {
  const { id, name, handlePattern, handleHelp, coverage, lowercaseHandle, identifierLabel = 'ハンドル' } = site;
  const [input, setInput] = useState(handle ?? '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const trimmed = input.trim();
  const value = lowercaseHandle ? trimmed.toLowerCase() : trimmed;

  async function save(value: string | null) {
    setError('');
    setNotice('');
    if (!await onSave(value)) {
      setError(`${name} ${identifierLabel}を更新できませんでした。もう一度お試しください。`);
      return;
    }

    setInput(value ?? '');
    setNotice(value ? `${name} ${identifierLabel}を登録しました。` : `${name} ${identifierLabel}の登録を解除しました。`);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!handlePattern.test(value)) {
      setNotice('');
      setError(handleHelp);
      return;
    }
    void save(value);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label htmlFor={`${id}-handle`} className="block font-semibold">{name} {identifierLabel}</label>
      <input
        id={`${id}-handle`}
        type="text"
        aria-describedby={`${id}-handle-help`}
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
      <p id={`${id}-handle-help`} className="text-sm text-gray-700">
        登録した{identifierLabel}と、{coverage}が公開プロフィールに表示されます。
        {lowercaseHandle && 'ハンドルは小文字で保存されます。'}参加履歴は定期更新で反映されます。
      </p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={actionClass}
          disabled={pending || value === handle}>
          {handle ? '変更して公開' : '登録して公開'}
        </button>
        {handle && (
          <button type="button" className={actionClass} disabled={pending} onClick={() => void save(null)}>
            登録を解除
          </button>
        )}
      </div>
    </form>
  );
}
