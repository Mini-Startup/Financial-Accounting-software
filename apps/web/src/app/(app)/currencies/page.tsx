import type { Metadata } from 'next';
import { CurrencyPageManager } from '@/components/currencies/CurrencyPageManager';
import { safeServerFetch } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Currencies | BizzMate Accounting',
  description: 'Manage system currencies, ISO codes, and currency symbols.',
};

export const dynamic = 'force-dynamic';

export default async function CurrenciesPage() {
  const currencies = await safeServerFetch('/currencies', []);
  return <CurrencyPageManager initialCurrencies={currencies} />;
}
