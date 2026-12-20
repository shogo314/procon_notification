import type { Metadata } from 'next';
import AccountView from './AccountView';

export const metadata: Metadata = {
  title: 'アカウント | Procon Notification',
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return (
    <section className="max-w-xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">アカウント</h1>
      <AccountView />
    </section>
  );
}
