import Link from 'next/link';
import { Home, FileSpreadsheet, Users, Coins, FileQuestion } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="min-h-[80vh] flex items-center justify-center p-6">
      <div className="max-w-xl w-full space-y-5">
        <div className="bg-white rounded-[12px] border border-[#E2E8F0] p-6">
          <EmptyState
            icon={<FileQuestion className="w-5 h-5" />}
            title="Page or record not found"
            description="The ledger route, master record, or report you requested does not exist or has been archived."
            action={
              <Link href="/">
                <Button variant="primary" icon={<Home className="w-3.5 h-3.5" />}>
                  Back to Dashboard
                </Button>
              </Link>
            }
          />
        </div>

        <div className="bg-white rounded-[12px] border border-[#E2E8F0] p-4 space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Quick navigation
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { href: '/', label: 'Dashboard', desc: 'Overview & metrics', Icon: Home },
              { href: '/trades', label: 'Trades', desc: 'View & import trades', Icon: FileSpreadsheet },
              { href: '/clients', label: 'Clients', desc: 'Debtors & party directory', Icon: Users },
              { href: '/closing-rates', label: 'Closing Rates', desc: 'Daily settlement rates', Icon: Coins },
            ].map(({ href, label, desc, Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 p-2.5 rounded-[8px] border border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-[#F3F5F9] transition-colors"
              >
                <div className="w-8 h-8 rounded-[8px] bg-[#EAF0FD] text-[#2358D5] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#0F172A]">{label}</div>
                  <div className="text-[12px] text-[#64748B] truncate">{desc}</div>
                </div>
              </Link>
            ))}
          </div>
          <div className="pt-2 border-t border-[#E2E8F0] text-[12px] text-[#64748B] text-center">
            Press{' '}
            <kbd className="px-1.5 py-0.5 rounded-[4px] bg-[#F3F5F9] border border-[#E2E8F0] text-[#475569] font-mono text-[11px]">
              Ctrl K
            </kbd>{' '}
            to search anywhere in FinTrack.
          </div>
        </div>
      </div>
    </div>
  );
}
