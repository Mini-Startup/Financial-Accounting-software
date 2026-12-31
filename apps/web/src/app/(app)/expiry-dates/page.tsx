import type { Metadata } from 'next';
import { safeServerFetchList } from '@/utils/serverApi';
import { ExpiryDatePageManager } from '@/components/expiry-dates/ExpiryDatePageManager';

export const metadata: Metadata = {
  title: 'Expiry Dates | FinTrack',
  description: 'Manage derivatives and futures contract expiry dates and activation status.',
};

export const dynamic = 'force-dynamic';

export default async function ExpiryDatesPage() {
  const expiries = await safeServerFetchList('/expiry-dates?limit=500');
  return <ExpiryDatePageManager initialExpiries={expiries} />;
}
