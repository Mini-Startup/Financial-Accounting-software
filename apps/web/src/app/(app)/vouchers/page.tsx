import type { Metadata } from 'next';
import { VoucherForm } from '@/components/vouchers/VoucherForm';
import { safeServerFetch } from '@/utils/serverApi';

export const metadata: Metadata = {
  title: 'Vouchers & Journals | BizzMate Accounting',
  description: 'Post and manage manual journals, receipts, payments, and contra entries.',
};

export const dynamic = 'force-dynamic';

export default async function VouchersPage() {
  const [accounts, vouchers] = await Promise.all([
    safeServerFetch('/account-masters', []),
    safeServerFetch('/vouchers', []),
  ]);

  return <VoucherForm accounts={accounts} initialVouchers={vouchers} />;
}
