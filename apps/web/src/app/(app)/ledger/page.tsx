import type { Metadata } from 'next';
import { LedgerReportManager } from '@/components/ledger/LedgerReportManager';
import { safeServerFetchList } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Ledger Statement | FinTrack',
  description: 'Detailed financial statement and transaction journal for any party account.',
};

export const dynamic = 'force-dynamic';

export default async function LedgerReportPage() {
  const accounts = await safeServerFetchList('/account-masters/options');

  return <LedgerReportManager accounts={accounts} />;
}
