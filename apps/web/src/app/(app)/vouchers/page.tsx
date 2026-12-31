import type { Metadata } from 'next';
import { VoucherForm } from '@/components/vouchers/VoucherForm';
import { safeServerFetch, safeServerFetchList } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Vouchers & Journals | FinTrack',
  description: 'Post and manage manual journals, receipts, payments, and contra entries.',
};

export const dynamic = 'force-dynamic';

export default async function VouchersPage() {
  const [accounts, vouchers] = await Promise.all([
    safeServerFetchList('/account-masters/options'),
    safeServerFetch('/vouchers', []),
  ]);

  return <VoucherForm accounts={accounts} initialVouchers={vouchers} />;
}
