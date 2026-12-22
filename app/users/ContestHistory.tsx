'use client';

import { useEffect, useState } from 'react';
import { getProfilesClient } from '@/lib/profiles';
import { contestHistorySites, type ContestHistorySite } from '@/lib/contestHistorySites';
import ContestActivity from './ContestActivity';

type SiteId = ContestHistorySite['id'];
type HistoryAccount = { site: SiteId; handle: string; refreshed_at: string | null };
type HistoryPage = {
  accounts: HistoryAccount[];
  contests: { site: SiteId; id: string; title: string; started_at: string | null }[];
  has_more: boolean;
};

const pageSize = 50;
const dateFormat = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeZone: 'Asia/Tokyo' });
const updatedFormat = new Intl.DateTimeFormat('ja-JP', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo',
});
const sites = new Map(contestHistorySites.map((site) => [site.id, site]));

export default function ContestHistory({ profileId }: { profileId: string }) {
  const [filter, setFilter] = useState<SiteId | ''>('');
  const [offset, setOffset] = useState(0);
  const [accounts, setAccounts] = useState<HistoryAccount[]>([]);
  const [page, setPage] = useState<HistoryPage>();
  const [error, setError] = useState(false);

  function changePage(nextOffset: number, nextFilter = filter) {
    setPage(undefined);
    setError(false);
    setFilter(nextFilter);
    setOffset(nextOffset);
  }

  useEffect(() => {
    const client = getProfilesClient();
    if (!client) return;
    const controller = new AbortController();

    void (async () => {
      const { data, error } = await client.rpc('get_public_contest_timeline', {
        p_id: profileId,
        p_site: filter || null,
        p_offset: offset,
      }).abortSignal(controller.signal).maybeSingle<HistoryPage>();
      if (controller.signal.aborted) return;
      if (error || !data) {
        setError(true);
        return;
      }
      setAccounts(data.accounts);
      setPage(data);
    })();

    return () => controller.abort();
  }, [filter, offset, profileId]);

  if (page && accounts.length === 0) return null;
  const activeAccounts = filter ? accounts.filter((account) => account.site === filter) : accounts;
  const awaitingUpdate = activeAccounts.some((account) => !account.refreshed_at);

  return (
    <section className="mt-8 space-y-4" aria-labelledby="contest-history-heading">
      <h2 className="text-lg font-semibold" id="contest-history-heading">コンテスト参加履歴</h2>
      {accounts.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="history-site" className="text-sm font-semibold">競技サイト</label>
            <select id="history-site" className="rounded border border-gray-400 bg-white px-3 py-2"
              value={filter} onChange={(event) => changePage(0, event.target.value as SiteId | '')}>
              <option value="">すべて</option>
              {accounts.map((account) => (
                <option key={account.site} value={account.site}>{sites.get(account.site)?.name}</option>
              ))}
            </select>
          </div>
          <details open={filter ? true : undefined} key={filter} className="text-sm text-gray-700">
            <summary className="cursor-pointer">登録アカウントと取得範囲（本人確認なし）</summary>
            <ul className="mt-2 space-y-2">
              {activeAccounts.map((account) => {
                const site = sites.get(account.site);
                if (!site) return null;
                return (
                  <li key={account.site}>
                    {site.name}{' '}
                    <a className="text-blue-700 underline" href={site.profileUrl(account.handle)}>{account.handle}</a>
                    <span className="block">{site.coverage}</span>
                    {account.refreshed_at ? (
                      <span>最終更新 <time dateTime={account.refreshed_at}>
                        {updatedFormat.format(new Date(account.refreshed_at))}
                      </time>（日本時間）</span>
                    ) : <span>初回更新待ち</span>}
                  </li>
                );
              })}
            </ul>
          </details>
        </>
      )}
      {activeAccounts.some((account) => account.refreshed_at) && (
        <ContestActivity key={filter} profileId={profileId} site={filter || null} />
      )}
      {error ? <p className="text-red-700" role="alert">参加履歴を読み込めませんでした。</p>
        : !page ? <p role="status">参加履歴を読み込んでいます…</p>
        : (
          <>
            {page.contests.length > 0 ? (
              <ul className="divide-y divide-gray-200 border-y border-gray-200">
                {page.contests.map((contest) => {
                  const site = sites.get(contest.site);
                  if (!site) return null;
                  return (
                    <li key={`${contest.site}/${contest.id}`} className="flex flex-col gap-1 py-2 sm:flex-row sm:gap-3">
                      <span className="w-24 shrink-0 text-sm text-gray-700">
                        {contest.started_at ? (
                          <time dateTime={contest.started_at}>{dateFormat.format(new Date(contest.started_at))}</time>
                        ) : '開催日不明'}
                      </span>
                      <span className="w-24 shrink-0 text-sm text-gray-700">{site.name}</span>
                      <a className="min-w-0 wrap-anywhere text-blue-700 underline" href={site.contestUrl(contest.id)}>
                        {contest.title}
                      </a>
                    </li>
                  );
                })}
              </ul>
            ) : <p>{awaitingUpdate ? '最初の参加履歴の更新を待っています。' : '表示する参加履歴はありません。'}</p>}
            {(offset > 0 || page.has_more) && (
              <nav className="flex gap-4 text-sm" aria-label="参加履歴のページ">
                <button type="button" className="underline disabled:text-gray-500"
                  disabled={offset === 0} onClick={() => changePage(offset - pageSize)}>前の50件</button>
                <button type="button" className="underline disabled:text-gray-500"
                  disabled={!page.has_more} onClick={() => changePage(offset + pageSize)}>次の50件</button>
              </nav>
            )}
          </>
        )}
    </section>
  );
}
