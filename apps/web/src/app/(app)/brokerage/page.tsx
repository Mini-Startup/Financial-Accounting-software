import type { Metadata } from 'next';
import { BrokeragePageManager } from '@/components/brokerage/BrokeragePageManager';
import { safeServerFetch } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Brokerage Rules | BizzMate Accounting',
  description: 'Configure and resolve client and broker tariff commission rules.',
};

export const dynamic = 'force-dynamic';

export default async function BrokeragePage() {
  const [brokerages, exchanges, accounts, scripts] = await Promise.all([
    safeServerFetch('/brokerages', []),
    safeServerFetch('/exchanges?active=true', []),
    safeServerFetch('/account-masters', []),
    safeServerFetch('/scripts', []),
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
