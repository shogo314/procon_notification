import type { Metadata } from 'next';
import { Suspense } from 'react';
import PublicProfileView from './PublicProfileView';

export const metadata: Metadata = {
  title: '公開プロフィール | Procon Notification',
};

export default function PublicProfilePage() {
  return (
    <section className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">公開プロフィール</h1>
      <Suspense fallback={<p role="status">プロフィールを読み込んでいます…</p>}>
        <PublicProfileView />
      </Suspense>
    </section>
  );
}
