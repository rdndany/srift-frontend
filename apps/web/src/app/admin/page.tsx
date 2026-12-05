import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { AdminPage } from '@/components/AdminPage';

/** `/admin`: the server dashboard. The server lets in only the wallets in ADMIN_WALLETS; this page is not indexed. */
export const metadata: Metadata = pageMetadata({
  title: 'Admin | SolRift',
  description: 'The SolRift server dashboard.',
  path: '/admin',
  noindex: true,
});

export default function AdminRoute() {
  return <AdminPage />;
}
