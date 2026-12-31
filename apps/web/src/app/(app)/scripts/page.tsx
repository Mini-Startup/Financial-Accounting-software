import type { Metadata } from 'next';
import { ScriptPageManager } from '@/components/scripts/ScriptPageManager';
import { safeServerFetchList } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Scripts & Securities | FinTrack',
  description: 'Manage scripts, tick codes, lot sizes, and contract specifications.',
};

export const dynamic = 'force-dynamic';

export default async function ScriptsPage(props: { searchParams: Promise<{ search?: string }> }) {
  const searchParams = await props.searchParams;
  const query = searchParams?.search ? `&search=${encodeURIComponent(searchParams.search)}` : '';
  
  const [scripts, exchanges] = await Promise.all([
    safeServerFetchList(`/scripts?limit=500${query}`),
    safeServerFetchList('/exchanges?active=true&limit=500'),
  ]);

  return (
    <ScriptPageManager scripts={scripts} exchanges={exchanges} />
  );
}
