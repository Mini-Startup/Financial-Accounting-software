import { Suspense } from 'react';
import type { Metadata } from 'next';
import { TradesPageManager } from '@/components/trades/TradesPageManager';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { safeServerFetch, safeServerFetchList, safeServerFetchPaginated } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Trades | FinTrack',
  description: 'Track, filter, and manage trades, manual trade entry, and imports.',
};

export const dynamic = 'force-dynamic';

export default async function TradesPage() {
  const [exchanges, accounts, scripts, tradesRes, settlements, expiries] = await Promise.all([
    safeServerFetchList('/exchanges?active=true&limit=500'),
    safeServerFetchList('/account-masters/options'),
    safeServerFetchList('/scripts/options'),
    safeServerFetchPaginated('/trades?settlementId=OPEN&limit=900&offset=0&sortKey=tradeDate&sortDir=desc', 900),
    safeServerFetch('/settlement/settlements', []),
    safeServerFetchList('/expiry-dates?activeOnly=true&limit=500'),
  ]);

  return (
    <Suspense fallback={<TableSkeleton columns={10} rows={12} />}>
      <TradesPageManager
        exchanges={exchanges}
        accounts={accounts}
        scripts={scripts}
        initialTrades={tradesRes.data}
        initialMeta={tradesRes.meta}
        initialSummary={tradesRes.summary as any}
        settlements={settlements}
        initialExpiries={expiries}
      />
    </Suspense>
  );
}
