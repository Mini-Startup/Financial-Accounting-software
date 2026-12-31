import type { Metadata } from 'next';
import { AccountMasterPageManager } from '@/components/account-master/AccountMasterPageManager';
import { safeServerFetch, safeServerFetchList } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Account Master | FinTrack',
  description: 'Manage general ledger account masters and banking details.',
};

export const dynamic = 'force-dynamic';

export default async function AccountMasterPage() {
  const [accounts, groups] = await Promise.all([
    safeServerFetchList('/account-masters?excludeGroups=Sundry%20Debtors,Sundry%20Creditors&limit=500'),
    safeServerFetch('/groups', []),
  ]);

  return <AccountMasterPageManager initialAccounts={accounts} groups={groups} />;
}
