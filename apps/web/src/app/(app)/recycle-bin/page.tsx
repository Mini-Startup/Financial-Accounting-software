import type { Metadata } from 'next';
import { RecycleBinManager } from '@/components/recycle-bin/RecycleBinManager';
import { safeServerFetch } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Recycle Bin & Data Recovery | BizzMate Accounting',
  description: 'View and restore deleted trades, accounts, closing rates, vouchers, and masters.',
};

export const dynamic = 'force-dynamic';

export default async function RecycleBinPage() {
  const initialData = await safeServerFetch('/recycle-bin', undefined);
  return <RecycleBinManager initialData={initialData} />;
}
