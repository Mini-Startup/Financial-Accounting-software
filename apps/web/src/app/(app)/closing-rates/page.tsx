import type { Metadata } from 'next';
import { ClosingRatePageManager } from '@/components/closing-rates/ClosingRatePageManager';
import { safeServerFetchList, safeServerFetchPaginated } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Closing Rates | FinTrack',
  description: 'Manage daily script closing rates for mark-to-market valuation.',
};

export const dynamic = 'force-dynamic';

export default async function ClosingRatesPage() {
  const [closingRatesRes, exchanges, scripts, currencies, accounts] = await Promise.all([
    safeServerFetchPaginated('/closing-rates?limit=900&offset=0&groupBy=DATE', 900),
    safeServerFetchList('/exchanges?active=true&limit=500'),
    safeServerFetchList('/scripts/options'),
    safeServerFetchList('/currencies?limit=500'),
    safeServerFetchList('/account-masters/options'),
  ]);

  return (
    <ClosingRatePageManager
      initialClosingRates={closingRatesRes.data}
      initialMeta={closingRatesRes.meta}
      exchanges={exchanges}
      scripts={scripts}
      currencies={currencies}
      accounts={accounts}
    />
  );
}
