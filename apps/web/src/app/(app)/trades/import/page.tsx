import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { TradeImportManager } from '@/components/trades/TradeImportManager';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata = {
  title: 'Import Trades | FinTrack',
  description: 'Import and process trade files from broker CSV/Excel exports',
};

export default function TradeImportPage() {
  return (
    <div className="p-4 sm:p-5 space-y-4">
      <PageHeader
        title="Import trades"
        description="Upload a broker CSV or Excel file, verify mappings, and commit trades to the ledger."
        actions={
          <Link
            href="/trades"
            className="h-[36px] px-3 inline-flex items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-[12.5px] font-medium transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#475569]" />
            <span>Back to trades</span>
          </Link>
        }
      />
      <TradeImportManager />
    </div>
  );
}
