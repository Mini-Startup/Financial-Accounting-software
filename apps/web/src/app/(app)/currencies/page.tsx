import type { Metadata } from 'next';
import { CurrencyPageManager } from '@/components/currencies/CurrencyPageManager';
import { safeServerFetchList } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Currencies | FinTrack',
  description: 'Manage system currencies, ISO codes, and currency symbols.',
};

export const dynamic = 'force-dynamic';

export default async function CurrenciesPage() {
  const currencies = await safeServerFetchList('/currencies?limit=500');
  return <CurrencyPageManager initialCurrencies={currencies} />;
}
