import type { Metadata } from 'next';
import { TrialBalanceManager } from '@/components/trial-balance/TrialBalanceManager';
import { safeServerFetch } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Trial Balance | BizzMate Accounting',
  description: 'Consolidated balance sheet and trial balance statement across all account heads.',
};

export const dynamic = 'force-dynamic';

export default async function TrialBalancePage() {
  const fallbackReport = {
    asOfDate: new Date().toISOString().split('T')[0],
    fromDate: null,
    toDate: null,
    summary: {
      totalAccounts: 0,
      activeAccounts: 0,
      grandTotalOpeningDebit: 0,
      grandTotalOpeningCredit: 0,
      grandTotalPeriodDebit: 0,
      grandTotalPeriodCredit: 0,
      grandTotalClosingDebit: 0,
      grandTotalClosingCredit: 0,
      difference: 0,
      isBalanced: true,
    },
    categories: [],
    groups: [],
    rows: [],
  };

  const [initialReport, groups] = await Promise.all([
    safeServerFetch('/trial-balance', fallbackReport),
    safeServerFetch('/groups', []),
  ]);

  return <TrialBalanceManager initialReport={initialReport || fallbackReport} groups={groups || []} />;
}
