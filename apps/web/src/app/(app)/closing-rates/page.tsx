import type { Metadata } from 'next';
import { ClosingRatePageManager } from '@/components/closing-rates/ClosingRatePageManager';
import { safeServerFetch } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Closing Rates | BizzMate Accounting',
  description: 'Manage daily script closing rates for mark-to-market valuation.',
};

export const dynamic = 'force-dynamic';

export default async function ClosingRatesPage() {
  const [closingRates, exchanges, scripts, currencies, accounts] = await Promise.all([
    safeServerFetch('/closing-rates', []),
    safeServerFetch('/exchanges?active=true', []),
    safeServerFetch('/scripts', []),
    safeServerFetch('/currencies', []),
    safeServerFetch('/account-masters', []),
  ]);

  return (
    <ClosingRatePageManager 
      initialClosingRates={closingRates} 
      exchanges={exchanges} 
      scripts={scripts} 
      currencies={currencies}
      accounts={accounts}
    />
  );
}
