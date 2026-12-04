import type { Metadata } from 'next';
import { LedgerReportManager } from '@/components/ledger/LedgerReportManager';
import { safeServerFetch } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Ledger Statement | BizzMate Accounting',
  description: 'Detailed financial statement and transaction journal for any party account.',
};

export const dynamic = 'force-dynamic';

export default async function LedgerReportPage() {
  const accounts = await safeServerFetch('/account-masters', []);

  return <LedgerReportManager accounts={accounts} />;
}
