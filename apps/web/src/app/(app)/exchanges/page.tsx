import type { Metadata } from 'next';
import { ExchangePageManager } from '@/components/exchanges/ExchangePageManager';
import { safeServerFetchList } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Exchanges | FinTrack',
  description: 'Manage financial exchanges, codes, and currency associations.',
};

export const dynamic = 'force-dynamic';

export default async function ExchangesPage() {
  const exchanges = await safeServerFetchList('/exchanges?limit=500');
  return <ExchangePageManager initialExchanges={exchanges} />;
}
