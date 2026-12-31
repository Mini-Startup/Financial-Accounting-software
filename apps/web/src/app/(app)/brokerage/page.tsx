import type { Metadata } from 'next';
import { BrokeragePageManager } from '@/components/brokerage/BrokeragePageManager';
import { safeServerFetchList } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Brokerage Rules | FinTrack',
  description: 'Configure and resolve client and broker tariff commission rules.',
};

export const dynamic = 'force-dynamic';

export default async function BrokeragePage() {
  const [brokerages, exchanges, accounts, scripts] = await Promise.all([
    safeServerFetchList('/brokerages?limit=500'),
    safeServerFetchList('/exchanges?active=true&limit=500'),
    safeServerFetchList('/account-masters/options'),
    safeServerFetchList('/scripts/options'),
  ]);

  return (
    <BrokeragePageManager 
      initialBrokerages={brokerages} 
      exchanges={exchanges} 
      accounts={accounts} 
      scripts={scripts} 
    />
  );
}
