'use client';

import { useEffect, useState } from 'react';
import { getProfilesClient } from '@/lib/profiles';

type HistoryPage = {
  handle: string;
  refreshed_at: string | null;
  contests: { id: string; title: string; started_at: string }[];
  has_more: boolean;
};

const pageSize = 50;
const dateFormat = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeZone: 'Asia/Tokyo' });
const updatedFormat = new Intl.DateTimeFormat('ja-JP', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo',
});

export default function AtCoderHistory({ profileId }: { profileId: string }) {
  const [offset, setOffset] = useState(0);
  return <HistoryPageView key={offset} profileId={profileId} offset={offset} setOffset={setOffset} />;
}

function HistoryPageView({ profileId, offset, setOffset }: {
  profileId: string;
  offset: number;
  setOffset: (offset: number) => void;
}) {
  const [history, setHistory] = useState<HistoryPage | null | undefined>();
  const [error, setError] = useState(false);

  useEffect(() => {
    const client = getProfilesClient();
    if (!client) return;
    const controller = new AbortController();

    void (async () => {
      const { data, error } = await client.rpc('get_public_atcoder_history', {
        p_id: profileId,
        p_offset: offset,
      }).abortSignal(controller.signal).maybeSingle<HistoryPage>();
      if (controller.signal.aborted) return;
      if (error) setError(true);
      else setHistory(data);
    })();

    return () => controller.abort();
  }, [offset, profileId]);

  if (error) return <p className="mt-6 text-red-700" role="alert">AtCoder の参加履歴を読み込めませんでした。</p>;
  if (!history) return history === undefined
    ? <p className="mt-6" role="status">AtCoder の参加履歴を読み込んでいます…</p>
    : null;

  return (
    <section className="mt-8 space-y-3" aria-labelledby="atcoder-history-heading">
      <h2 className="text-lg font-semibold" id="atcoder-history-heading">AtCoder 参加履歴</h2>
      <p className="text-sm text-gray-700">
        登録されたハンドル（本人確認なし）{' '}
        <a className="text-blue-700 underline" href={`https://atcoder.jp/users/${history.handle}/history`}>
          {history.handle}
        </a>
      </p>
      {history.refreshed_at ? (
        <>
          <p className="text-sm text-gray-700">
            最終更新 <time dateTime={history.refreshed_at}>
              {updatedFormat.format(new Date(history.refreshed_at))}
            </time>（日本時間）
          </p>
          {history.contests.length ? (
            <ul className="divide-y divide-gray-200 border-y border-gray-200">
              {history.contests.map((contest) => (
                <li key={contest.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:gap-4">
                  <time className="w-24 shrink-0 text-sm text-gray-700" dateTime={contest.started_at}>
                    {dateFormat.format(new Date(contest.started_at))}
                  </time>
                  <a className="wrap-anywhere text-blue-700 underline" href={`https://atcoder.jp/contests/${contest.id}`}>
                    {contest.title}
                  </a>
                </li>
              ))}
            </ul>
          ) : <p>{offset ? 'このページに表示する大会はありません。' : '公開成績表に参加履歴はありません。'}</p>}
          {(offset > 0 || history.has_more) && (
            <nav className="flex gap-4 text-sm" aria-label="AtCoder 参加履歴のページ">
              <button type="button" className="underline disabled:text-gray-500"
                disabled={offset === 0} onClick={() => setOffset(offset - pageSize)}>前の50件</button>
              <button type="button" className="underline disabled:text-gray-500"
                disabled={!history.has_more} onClick={() => setOffset(offset + pageSize)}>次の50件</button>
            </nav>
          )}
        </>
      ) : <p>最初の参加履歴の更新を待っています。</p>}
    </section>
  );
}
