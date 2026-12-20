'use client';

import { useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { FilterBar } from '@/components/ui/FilterBar';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { formatMoney, formatRate, formatQty, formatDisplayDate, EMPTY_PLACEHOLDER } from '@/utils/formatters';

interface SettledTradesTableProps {
  trades: any[];
}

export function SettledTradesTable({ trades }: SettledTradesTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState<'ALL' | 'BUY' | 'SELL'>('ALL');

  const filteredTrades = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return (trades || [])
      .filter((t: any) => {
        const matchesSearch =
          !q ||
          (t.tradeNumber || '').toLowerCase().includes(q) ||
          (t.account?.code || '').toLowerCase().includes(q) ||
          (t.account?.name || '').toLowerCase().includes(q) ||
          (t.broker?.code || '').toLowerCase().includes(q) ||
          (t.broker?.name || '').toLowerCase().includes(q) ||
          (t.securityName || '').toLowerCase().includes(q) ||
          (t.script?.shortName || '').toLowerCase().includes(q) ||
          (t.script?.fullName || '').toLowerCase().includes(q);

        const matchesType = typeFilter === 'ALL' || t.tradeType === typeFilter;
        const matchesAction = actionFilter === 'ALL' || t.transactionType === actionFilter;
        return matchesSearch && matchesType && matchesAction;
      })
      .sort((a: any, b: any) => {
        const dateDiff = new Date(b.tradeDate).getTime() - new Date(a.tradeDate).getTime();
        if (dateDiff !== 0) return dateDiff;
        return (a.account?.name || '').localeCompare(b.account?.name || '', undefined, {
          sensitivity: 'base',
          numeric: true,
        });
      });
  }, [trades, searchTerm, typeFilter, actionFilter]);

  const totals = useMemo(() => {
    let totalQty = 0;
    let totalVal = 0;
    for (const t of filteredTrades) {
      totalQty += Number(t.quantity || 0);
      totalVal += Number(t.quantity || 0) * Number(t.rate || 0);
    }
    return { totalQty, totalVal };
  }, [filteredTrades]);

  const primaryCurr = filteredTrades[0]?.script?.currency?.code || 'USD';

  return (
    <div className="space-y-3">
      <FilterBar>
        <div className="flex-1 min-w-[200px] max-w-sm">
          <Input
            data-table-filter-input="true"
            inputSize="md"
            prefix={<Search className="w-3.5 h-3.5 text-[#64748B]" />}
            placeholder="Filter rows…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="w-48">
          <UniversalDropdown
            prefix="Type"
            value={typeFilter}
            options={[
              { value: 'ALL', label: 'All Types' },
              { value: 'CARRY_FORWARD', label: 'Carry Forward (CF)' },
              { value: 'BACK_FORWARD', label: 'Back Forward (BF)' },
              { value: 'SETTLEMENT', label: 'Settlement' },
              { value: 'INTERNAL', label: 'Internal' },
              { value: 'REGULAR', label: 'Regular' },
            ]}
            onChange={(val) => setTypeFilter(val)}
            placeholder="All Types"
          />
        </div>

        <div className="w-36">
          <UniversalDropdown
            prefix="Side"
            value={actionFilter}
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'BUY', label: 'Buy' },
              { value: 'SELL', label: 'Sell' },
            ]}
            onChange={(val) => setActionFilter(val as any)}
            placeholder="All"
          />
        </div>

        <span className="ml-auto text-[12px] text-[#64748B] tabular-nums">
          {filteredTrades.length} trade{filteredTrades.length === 1 ? '' : 's'}
        </span>
      </FilterBar>

      <div className="border border-[#E2E8F0] rounded-[12px] bg-white overflow-hidden">
        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full text-[13px] text-left border-collapse" style={{ minWidth: '1040px' }}>
            <thead className="sticky top-0 z-10">
              <tr className="whitespace-nowrap bg-[#F8FAFC] border-b border-[#CBD5E1] text-[#475569] font-semibold uppercase tracking-[0.04em] text-[11px] select-none">
                <th className="py-2.5 px-3.5">Trade #</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Party</th>
                <th className="py-2.5 px-3">Broker</th>
                <th className="py-2.5 px-3 min-w-[200px]">Security</th>
                <th className="py-2.5 px-3 text-center">Side</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Rate</th>
                <th className="py-2.5 px-3.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-[#0F172A]">
              {filteredTrades.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-[#64748B]">
                    No settled trades found matching active filters.
                  </td>
                </tr>
              ) : (
                filteredTrades.map((t: any, idx: number) => {
                  const rowCurr = t.script?.currency?.code || 'USD';
                  const amount = Number(t.quantity || 0) * Number(t.rate || 0);
                  const typeLabel =
                    t.tradeType === 'CARRY_FORWARD'
                      ? 'CF'
                      : t.tradeType === 'BACK_FORWARD'
                      ? 'BF'
                      : t.tradeType === 'SETTLEMENT'
                      ? 'Settlement'
                      : t.tradeType || 'Regular';

                  return (
                    <tr key={t.id || idx} className="hover:bg-[#F1F5F9]/60 transition-colors">
                      <td className="py-2 px-3.5 font-mono text-[12px] font-medium text-[#0F172A]">
                        {t.tradeNumber}
                      </td>
                      <td className="py-2 px-3 tabular-nums text-[12px] text-[#475569] whitespace-nowrap">
                        {formatDisplayDate(t.tradeDate)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <Badge
                          variant={
                            t.tradeType === 'CARRY_FORWARD' || t.tradeType === 'BACK_FORWARD'
                              ? 'flag'
                              : t.tradeType === 'SETTLEMENT'
                              ? 'success'
                              : 'category'
                          }
                        >
                          {typeLabel}
                        </Badge>
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-[#0F172A] truncate max-w-[160px]" title={t.account?.name}>
                          {t.account?.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#64748B]">{t.account?.code}</div>
                      </td>
                      <td className="py-2 px-3 font-mono text-[12px] text-[#475569]">
                        {t.broker?.code || EMPTY_PLACEHOLDER}
                      </td>
                      <td className="py-2 px-3 font-medium text-[#0F172A] max-w-[260px] truncate" title={t.securityName || t.script?.shortName}>
                        {t.securityName || t.script?.shortName}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <Badge variant={t.transactionType === 'BUY' ? 'buy' : 'sell'}>
                          {t.transactionType}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-medium">
                        {formatQty(t.quantity)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#475569]">
                        {formatRate(t.rate, { currencyCode: rowCurr, maxDecimals: 2 })}
                      </td>
                      <td className="py-2 px-3.5 text-right tabular-nums font-semibold">
                        {formatMoney(amount, rowCurr)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {filteredTrades.length > 0 && (
              <tfoot className="border-t border-[#CBD5E1] bg-[#F8FAFC] text-[12px] font-semibold text-[#0F172A] sticky bottom-0 z-10">
                <tr>
                  <td colSpan={7} className="py-2.5 px-3.5 uppercase tracking-[0.04em] text-[#475569] text-[11px]">
                    Total ({filteredTrades.length} trades)
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatQty(totals.totalQty)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#CBD5E1]">{EMPTY_PLACEHOLDER}</td>
                  <td className="py-2.5 px-3.5 text-right tabular-nums">
                    {formatMoney(totals.totalVal, primaryCurr)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
