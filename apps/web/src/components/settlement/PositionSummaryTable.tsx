'use client';

import { useState, useMemo } from 'react';
import { Search, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/utils/cn';
import {
  formatMoney,
  formatRate,
  formatQty,
  formatDisplayDate,
  EMPTY_PLACEHOLDER,
} from '@/utils/formatters';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { FilterBar } from '@/components/ui/FilterBar';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { SettlementItem } from './types';

interface PositionSummaryTableProps {
  summaryData: SettlementItem[];
  loading: boolean;
  hasGenerated: boolean;
}

export function PositionSummaryTable({
  summaryData,
  loading,
  hasGenerated,
}: PositionSummaryTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'CLIENT' | 'BROKER'>('ALL');
  const [positionFilter, setPositionFilter] = useState<'ALL' | 'OPEN' | 'CLOSED'>('OPEN');
  const [sortField, setSortField] = useState<keyof SettlementItem | 'finalPnL'>('accountName');
  const [sortAsc, setSortAsc] = useState(true);

  const calculatedRows = useMemo(() => {
    return summaryData.map((item) => {
      const lot = item.marketLot && Number(item.marketLot) > 0 ? Number(item.marketLot) : 1;
      const isPending =
        item.netQty !== 0 && (item.closingRate === null || item.closingRate === undefined);
      const finalPnL: number | null =
        item.netQty === 0
          ? item.realizedPnL ?? 0
          : !isPending
          ? item.netQty * (Number(item.closingRate) - item.netAvgRate) * lot
          : null;
      return {
        ...item,
        marketLot: lot,
        isPending,
        finalPnL,
      };
    });
  }, [summaryData]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return calculatedRows.filter((item) => {
      const matchesSearch =
        !q ||
        item.accountName.toLowerCase().includes(q) ||
        item.accountCode.toLowerCase().includes(q) ||
        item.scriptShortName.toLowerCase().includes(q) ||
        item.scriptFullName.toLowerCase().includes(q) ||
        item.exchangeCode.toLowerCase().includes(q) ||
        (item.securityName || '').toLowerCase().includes(q);

      const matchesRole = roleFilter === 'ALL' || item.role === roleFilter;
      const matchesPosition =
        positionFilter === 'ALL'
          ? true
          : positionFilter === 'OPEN'
          ? item.netQty !== 0
          : item.netQty === 0;

      return matchesSearch && matchesRole && matchesPosition;
    });
  }, [calculatedRows, searchTerm, roleFilter, positionFilter]);

  const sortedRows = useMemo(() => {
    const list = [...filteredRows];
    list.sort((a, b) => {
      const aVal = (a as any)[sortField];
      const bVal = (b as any)[sortField];

      if (typeof aVal === 'string') {
        const cmp = aVal.localeCompare(String(bVal || ''));
        return sortAsc ? cmp : -cmp;
      }
      if (typeof aVal === 'number' || typeof bVal === 'number') {
        return sortAsc
          ? Number(aVal ?? 0) - Number(bVal ?? 0)
          : Number(bVal ?? 0) - Number(aVal ?? 0);
      }
      return 0;
    });
    return list;
  }, [filteredRows, sortField, sortAsc]);

  const handleSort = (field: keyof SettlementItem | 'finalPnL') => {
    if (sortField === field) setSortAsc(!sortAsc);
    else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const totals = useMemo(() => {
    let buyQty = 0;
    let sellQty = 0;
    let netQty = 0;
    let totalPnL = 0;
    let hasPriced = false;

    for (const r of filteredRows) {
      buyQty += r.buyQty;
      sellQty += r.sellQty;
      netQty += r.netQty;
      if (r.finalPnL !== null) {
        totalPnL += r.finalPnL;
        hasPriced = true;
      }
    }

    return {
      buyQty,
      sellQty,
      netQty,
      totalPnL: hasPriced ? totalPnL : null,
    };
  }, [filteredRows]);

  const primaryCurr = filteredRows[0]?.currencyCode || 'USD';

  const renderSortIndicator = (field: keyof SettlementItem | 'finalPnL') => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-[#94A3B8] opacity-0 group-hover:opacity-100 inline ml-1 transition-opacity" />;
    }
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 text-[#2358D5] inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#2358D5] inline ml-1" />
    );
  };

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

        <div className="w-40">
          <UniversalDropdown
            prefix="Role"
            value={roleFilter}
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'CLIENT', label: 'Clients' },
              { value: 'BROKER', label: 'Brokers' },
            ]}
            onChange={(val) => setRoleFilter(val as any)}
            placeholder="All"
          />
        </div>

        <div className="w-44">
          <UniversalDropdown
            prefix="Status"
            value={positionFilter}
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'OPEN', label: 'Open (Net ≠ 0)' },
              { value: 'CLOSED', label: 'Closed (Net = 0)' },
            ]}
            onChange={(val) => setPositionFilter(val as any)}
            placeholder="Open"
          />
        </div>

        <span className="ml-auto text-[12px] text-[#64748B] tabular-nums">
          {filteredRows.length} row{filteredRows.length === 1 ? '' : 's'}
        </span>
      </FilterBar>

      <div className="border border-[#E2E8F0] rounded-[12px] bg-white overflow-hidden">
        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full text-[13px] text-left border-collapse" style={{ minWidth: '1240px' }}>
            <thead className="sticky top-0 z-10">
              <tr className="whitespace-nowrap bg-[#F8FAFC] border-b border-[#CBD5E1] text-[#475569] font-semibold uppercase tracking-[0.04em] text-[11px] select-none">
                <th onClick={() => handleSort('accountCode')} className="group cursor-pointer py-2.5 px-3.5">
                  Party {renderSortIndicator('accountCode')}
                </th>
                <th onClick={() => handleSort('role')} className="group cursor-pointer py-2.5 px-3">
                  Role {renderSortIndicator('role')}
                </th>
                <th onClick={() => handleSort('exchangeCode')} className="group cursor-pointer py-2.5 px-3">
                  Exchange {renderSortIndicator('exchangeCode')}
                </th>
                <th onClick={() => handleSort('scriptShortName')} className="group cursor-pointer py-2.5 px-3 min-w-[200px]">
                  Script {renderSortIndicator('scriptShortName')}
                </th>
                <th className="py-2.5 px-3">Expiry</th>
                <th onClick={() => handleSort('marketLot' as any)} className="group text-right cursor-pointer py-2.5 px-3">
                  Lot {renderSortIndicator('marketLot' as any)}
                </th>
                <th onClick={() => handleSort('buyQty')} className="group text-right cursor-pointer py-2.5 px-3 text-[#067647]">
                  Buy Qty {renderSortIndicator('buyQty')}
                </th>
                <th className="text-right py-2.5 px-3">Buy Avg</th>
                <th onClick={() => handleSort('sellQty')} className="group text-right cursor-pointer py-2.5 px-3 text-[#B42318]">
                  Sell Qty {renderSortIndicator('sellQty')}
                </th>
                <th className="text-right py-2.5 px-3">Sell Avg</th>
                <th onClick={() => handleSort('netQty')} className="group text-right cursor-pointer py-2.5 px-3">
                  Net Qty {renderSortIndicator('netQty')}
                </th>
                <th className="text-right py-2.5 px-3">Net Avg</th>
                <th className="text-right py-2.5 px-3">Closing Rate</th>
                <th onClick={() => handleSort('finalPnL')} className="group text-right cursor-pointer py-2.5 px-3.5">
                  Final P&amp;L {renderSortIndicator('finalPnL')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-[#0F172A]">
              {loading ? (
                <tr>
                  <td colSpan={14} className="py-12 text-center text-[#64748B]">
                    Loading position summary…
                  </td>
                </tr>
              ) : !hasGenerated && sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-12 text-center text-[#64748B]">
                    Select a cutoff date and click &quot;Generate Summary&quot; to review positions.
                  </td>
                </tr>
              ) : sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-12 text-center text-[#64748B]">
                    {positionFilter === 'OPEN'
                      ? 'No open positions found. Switch Status to "All" to view closed contracts.'
                      : 'No position records matching active filters.'}
                  </td>
                </tr>
              ) : (
                sortedRows.map((item, idx) => {
                  const rowCurr = item.currencyCode || 'USD';
                  const isNetOpen = item.netQty !== 0;

                  return (
                    <tr
                      key={`${item.accountId}_${item.scriptId}_${idx}`}
                      className={cn(
                        'transition-colors',
                        item.isSettling
                          ? 'bg-[#FEF3E2]/45 hover:bg-[#FEF3E2]/70'
                          : 'hover:bg-[#F1F5F9]/60'
                      )}
                    >
                      <td className="py-2 px-3.5">
                        <div className="font-medium text-[#0F172A] truncate max-w-[180px]" title={item.accountName}>
                          {item.accountName}
                        </div>
                        <div className="font-mono text-[11px] text-[#64748B]">{item.accountCode}</div>
                      </td>

                      <td className="py-2 px-3">
                        <Badge variant={item.role === 'CLIENT' ? 'info' : 'category'}>
                          {item.role === 'CLIENT' ? 'Client' : 'Broker'}
                        </Badge>
                      </td>

                      <td className="py-2 px-3 font-mono text-[12px] text-[#475569]">
                        {item.exchangeCode}
                      </td>

                      <td className="py-2 px-3 max-w-[230px]">
                        <div className="font-medium text-[#0F172A] truncate" title={item.securityName || item.scriptFullName}>
                          {item.scriptShortName}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate" title={item.securityName || item.scriptFullName}>
                          {item.securityName || item.scriptFullName}
                        </div>
                      </td>

                      <td className="py-2 px-3 tabular-nums text-[12px] text-[#475569] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span>{formatDisplayDate(item.expiry)}</span>
                          {item.isSettling && <Badge variant="warning">ST</Badge>}
                        </span>
                      </td>

                      <td className="py-2 px-3 text-right tabular-nums text-[#64748B]">
                        {formatQty(item.marketLot || 1)}
                      </td>

                      <td className="py-2 px-3 text-right tabular-nums font-medium text-[#067647]">
                        {item.buyQty > 0 ? formatQty(item.buyQty) : EMPTY_PLACEHOLDER}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#475569]">
                        {item.buyQty > 0
                          ? formatRate(item.buyAvgRate, { currencyCode: rowCurr, maxDecimals: 2 })
                          : EMPTY_PLACEHOLDER}
                      </td>

                      <td className="py-2 px-3 text-right tabular-nums font-medium text-[#B42318]">
                        {item.sellQty > 0 ? formatQty(item.sellQty) : EMPTY_PLACEHOLDER}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#475569]">
                        {item.sellQty > 0
                          ? formatRate(item.sellAvgRate, { currencyCode: rowCurr, maxDecimals: 2 })
                          : EMPTY_PLACEHOLDER}
                      </td>

                      <td
                        className={cn(
                          'py-2 px-3 text-right tabular-nums font-semibold',
                          item.netQty > 0 && 'text-[#067647]',
                          item.netQty < 0 && 'text-[#B42318]',
                          item.netQty === 0 && 'text-[#64748B]'
                        )}
                      >
                        {item.netQty !== 0 ? formatQty(item.netQty, { showPlus: true }) : '0'}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-[#475569]">
                        {isNetOpen
                          ? formatRate(item.netAvgRate, { currencyCode: rowCurr, maxDecimals: 2 })
                          : EMPTY_PLACEHOLDER}
                      </td>

                      <td className="py-2 px-3 text-right tabular-nums">
                        {item.closingRate !== null ? (
                          formatRate(item.closingRate, { currencyCode: rowCurr, maxDecimals: 2 })
                        ) : isNetOpen ? (
                          <Badge variant="warning">Pending</Badge>
                        ) : (
                          EMPTY_PLACEHOLDER
                        )}
                      </td>

                      <td className="py-2 px-3.5 text-right tabular-nums font-semibold">
                        {item.finalPnL === null ? (
                          <span className="inline-flex items-center justify-end gap-1.5 text-[#64748B]">
                            <span>{EMPTY_PLACEHOLDER}</span>
                            <span className="text-[11px] font-medium text-[#93370D]">Pending</span>
                          </span>
                        ) : (
                          <span
                            className={cn(
                              item.finalPnL > 0 && 'text-[#067647]',
                              item.finalPnL < 0 && 'text-[#B42318]',
                              item.finalPnL === 0 && 'text-[#475569]'
                            )}
                          >
                            {formatMoney(item.finalPnL, rowCurr, { showPlus: item.finalPnL > 0 })}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {sortedRows.length > 0 && (
              <tfoot className="border-t border-[#CBD5E1] bg-[#F8FAFC] text-[12px] font-semibold text-[#0F172A] sticky bottom-0 z-10">
                <tr>
                  <td colSpan={6} className="py-2.5 px-3.5 uppercase tracking-[0.04em] text-[#475569] text-[11px]">
                    Total ({filteredRows.length} rows)
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#067647]">
                    {formatQty(totals.buyQty)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#CBD5E1]">{EMPTY_PLACEHOLDER}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#B42318]">
                    {formatQty(totals.sellQty)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#CBD5E1]">{EMPTY_PLACEHOLDER}</td>
                  <td
                    className={cn(
                      'py-2.5 px-3 text-right tabular-nums',
                      totals.netQty > 0 && 'text-[#067647]',
                      totals.netQty < 0 && 'text-[#B42318]'
                    )}
                  >
                    {formatQty(totals.netQty, { showPlus: true })}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#CBD5E1]">{EMPTY_PLACEHOLDER}</td>
                  <td className="py-2.5 px-3 text-right text-[#CBD5E1]">{EMPTY_PLACEHOLDER}</td>
                  <td
                    className={cn(
                      'py-2.5 px-3.5 text-right tabular-nums',
                      totals.totalPnL !== null && totals.totalPnL > 0 && 'text-[#067647]',
                      totals.totalPnL !== null && totals.totalPnL < 0 && 'text-[#B42318]'
                    )}
                  >
                    {totals.totalPnL === null
                      ? 'Pending'
                      : formatMoney(totals.totalPnL, primaryCurr, { showPlus: totals.totalPnL > 0 })}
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
