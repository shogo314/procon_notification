'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getProfilesClient, type Profile } from '@/lib/profiles';
import { contestHistorySites } from '@/lib/contestHistorySites';
import ContestHistory from './ContestHistory';

export default function PublicProfileView() {
  const id = useSearchParams().get('id');
  if (!id || !/^[1-9][0-9]{0,18}$/.test(id) || (id.length === 19 && id > '9223372036854775807')) {
    return <p>プロフィールが見つかりません。</p>;
  }

  return <PublicProfile key={id} id={id} />;
}

function PublicProfile({ id }: { id: string }) {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    const client = getProfilesClient();
    if (!client) {
      setError('プロフィール機能は現在利用できません。');
      return;
    }

    const controller = new AbortController();
    void (async () => {
      const { data, error } = await client.rpc('get_public_profile', { p_id: id })
        .abortSignal(controller.signal).maybeSingle<Profile>();
      if (controller.signal.aborted) return;
      if (error) setError('プロフィールを読み込めませんでした。');
      else setProfile(data);
    })();

    return () => controller.abort();
  }, [id]);

  if (error) return <p role="alert" className="text-red-700">{error}</p>;
  if (profile === undefined) return <p role="status">プロフィールを読み込んでいます…</p>;
  if (!profile) return <p>プロフィールが見つかりません。</p>;

  return (
    <>
      <dl className="space-y-3">
        <div>
          <dt className="text-sm text-gray-600">表示名</dt>
          <dd className="text-xl font-semibold wrap-anywhere"><bdi>{profile.display_name}</bdi></dd>
        </div>
        <div>
          <dt className="text-sm text-gray-600">ユーザー番号</dt>
          <dd>{profile.id}</dd>
        </div>
      </dl>
      {contestHistorySites.map((site) => <ContestHistory key={site.id} site={site} profileId={profile.id} />)}
    </>
  );
}
