'use client';

import React, { useState, useEffect } from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { UniversalTooltip } from '@/components/ui/UniversalTooltip';
import { ChevronDown, ChevronRight, Layers } from 'lucide-react';
import { NetPositionGroup } from './types';
import { sortOpenPositionGroups } from '@/lib/reports/openPositionExport';
import {
  formatMoney,
  formatRate,
  formatQty,
  formatDisplayDate,
  EMPTY_PLACEHOLDER,
} from '@/utils/formatters';
import { cn } from '@/utils/cn';

export interface NetPositionTableProps {
  groups: NetPositionGroup[];
  asOfDate?: string;
  openTradesMinDate?: string | null;
  openTradesMaxDate?: string | null;
  isLoading?: boolean;
}

export function NetPositionTable({
  groups,
  asOfDate,
  openTradesMinDate,
  openTradesMaxDate,
  isLoading = false,
}: NetPositionTableProps) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setOpenGroups((prev) => {
      const next: Record<string, boolean> = { ...prev };
      for (const g of groups) {
        if (next[g.id] === undefined) next[g.id] = true;
      }
      return next;
    });
  }, [groups]);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const expandAll = () => {
    const all: Record<string, boolean> = {};
    for (const g of groups) all[g.id] = true;
    setOpenGroups(all);
  };

  const collapseAll = () => {
    const all: Record<string, boolean> = {};
    for (const g of groups) all[g.id] = false;
    setOpenGroups(all);
  };

  if (isLoading && (!groups || groups.length === 0)) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 space-y-3">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    );
  }

  if (!groups || groups.length === 0) {
    const formattedAsOf = asOfDate ? formatDisplayDate(asOfDate) : '';
    const minFormatted = openTradesMinDate ? formatDisplayDate(openTradesMinDate) : '';
    const maxFormatted = openTradesMaxDate ? formatDisplayDate(openTradesMaxDate) : '';
    return (
      <EmptyState
        icon={<Layers className="w-5 h-5" />}
        title={formattedAsOf ? `No open positions on or before ${formattedAsOf}` : 'No open positions found'}
        description={
          minFormatted
            ? `Earlier trades up to ${formattedAsOf || 'this date'} are already settled. Active unsettled trades exist from ${minFormatted}${maxFormatted && maxFormatted !== minFormatted ? ` to ${maxFormatted}` : ''}.`
            : 'All positions matching your active filters are settled or closed.'
        }
      />
    );
  }

  const category = groups[0]?.category || 'CLIENT';
  const sortedGroups = sortOpenPositionGroups(groups, category);

  const renderQtyCell = (qty: number, marketLot: number, colorClass = 'text-[#0F172A]', showPlus = false) => {
    const lot = marketLot && marketLot > 0 ? marketLot : 1;
    const units = qty * lot;
    const qtyText = formatQty(qty, { maxDecimals: 2, showPlus });
    if (qty === 0) return <span className="text-[#94A3B8] tabular-nums">0</span>;
    return (
      <UniversalTooltip content={`${formatQty(units, { maxDecimals: 2 })} units (Lot ${formatQty(lot)})`}>
        <span className={cn('tabular-nums font-medium cursor-default', colorClass)}>{qtyText}</span>
      </UniversalTooltip>
    );
  };

  const grandBuyQty = sortedGroups.reduce((s, g) => s + (g.totals.buyQty || 0), 0);
  const grandSellQty = sortedGroups.reduce((s, g) => s + (g.totals.sellQty || 0), 0);
  const grandNetQty = sortedGroups.reduce((s, g) => s + (g.totals.netQty || 0), 0);
  const grandHasAnyPriced = sortedGroups.some((g) => g.totals.marketValue !== null);
  const grandHasAnyPnl = sortedGroups.some((g) => g.totals.unrealizedPnL !== null);
  const grandTotalPnl = grandHasAnyPnl
    ? sortedGroups.reduce((s, g) => s + (g.totals.unrealizedPnL ?? 0), 0)
    : null;
  const grandExposure = grandHasAnyPriced
    ? sortedGroups.reduce((s, g) => s + (g.financialSummary?.exposure ?? g.totals.marketValue ?? 0), 0)
    : null;
  const grandPosExpo = sortedGroups.reduce((s, g) => s + (g.financialSummary?.positiveExposure ?? 0), 0);
  const grandNegExpo = sortedGroups.reduce((s, g) => s + (g.financialSummary?.negativeExposure ?? 0), 0);
  const grandAccBalance = sortedGroups.reduce((s, g) => s + (g.financialSummary?.accountBalance ?? 0), 0);
  const grandOutstanding =
    grandTotalPnl === null ? null : grandAccBalance + grandTotalPnl;
  const primaryCurr = sortedGroups[0]?.positions?.[0]?.currencyCode || 'USD';

  return (
    <div className="space-y-3">
      {/* Group toolbar */}
      <div className="print:hidden px-4 py-2 bg-white border border-[#E2E8F0] rounded-[12px] flex items-center justify-between text-[12px]">
        <span className="font-medium text-[#475569]">
          <span className="font-semibold text-[#0F172A] tabular-nums">{sortedGroups.length}</span>{' '}
          {category.toLowerCase()} group{sortedGroups.length === 1 ? '' : 's'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="text-[#2358D5] hover:underline font-medium cursor-pointer"
          >
            Expand all
          </button>
          <span className="text-[#CBD5E1]">·</span>
          <button
            type="button"
            onClick={collapseAll}
            className="text-[#2358D5] hover:underline font-medium cursor-pointer"
          >
            Collapse all
          </button>
        </div>
      </div>

      {/* Groups */}
      <div className="space-y-3">
        {sortedGroups.map((group) => {
          const isOpen = openGroups[group.id] ?? true;
          const groupCurr = group.positions?.[0]?.currencyCode || 'USD';
          const groupPnl = group.totals.unrealizedPnL;
          const groupMktVal = group.totals.marketValue;
          const isGroupPnlPos = groupPnl !== null && groupPnl > 0;
          const isGroupPnlNeg = groupPnl !== null && groupPnl < 0;

          return (
            <div
              key={group.id}
              className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden"
            >
              {/* Clean unified group header */}
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="w-full text-left px-4 py-3 bg-[#F8FAFC] hover:bg-[#F1F5F9]/70 border-b border-[#E2E8F0] transition-colors flex flex-wrap items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
                  )}
                  <span className="text-[14px] font-semibold text-[#0F172A] truncate">
                    {group.name}
                  </span>
                  <span className="font-mono text-[12px] text-[#64748B] shrink-0">
                    {group.code}
                  </span>
                  {group.category === 'SCRIPT' && group.lotSize ? (
                    <span className="text-[12px] text-[#64748B] tabular-nums shrink-0">
                      · Lot {formatQty(group.lotSize)}
                    </span>
                  ) : null}
                  <span className="text-[12px] text-[#64748B] tabular-nums shrink-0">
                    · {group.positions.length} pos
                  </span>
                </div>

                <div className="flex items-center gap-5 text-[12px] tabular-nums shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#64748B]">Net Qty</span>
                    <span
                      className={cn(
                        'font-semibold',
                        group.totals.netQty > 0 && 'text-[#067647]',
                        group.totals.netQty < 0 && 'text-[#B42318]',
                        group.totals.netQty === 0 && 'text-[#475569]'
                      )}
                    >
                      {formatQty(group.totals.netQty, { maxDecimals: 2, showPlus: true })}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[#64748B]">Exposure</span>
                    <span className="font-semibold text-[#0F172A]">
                      {groupMktVal === null ? EMPTY_PLACEHOLDER : formatMoney(groupMktVal, groupCurr)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[#64748B]">P&amp;L</span>
                    {groupPnl === null ? (
                      <Badge variant="warning">Pending</Badge>
                    ) : (
                      <span
                        className={cn(
                          'font-semibold',
                          isGroupPnlPos && 'text-[#067647]',
                          isGroupPnlNeg && 'text-[#B42318]',
                          !isGroupPnlPos && !isGroupPnlNeg && 'text-[#475569]'
                        )}
                      >
                        {formatMoney(groupPnl, groupCurr, { showPlus: isGroupPnlPos })}
                      </span>
                    )}
                  </div>
                </div>
              </button>

              {isOpen && (
                <div className="bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[13px] border-collapse">
                      <thead>
                        <tr className="bg-[#F8FAFC] text-[#475569] text-[11px] font-semibold uppercase tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
                          <th className="py-2.5 px-4">
                            {group.category === 'SCRIPT' ? 'Client' : 'Script'}
                          </th>
                          <th className="py-2.5 px-3">Expiry</th>
                          <th className="py-2.5 px-3 text-right">Lot</th>
                          <th className="py-2.5 px-3 text-right">Buy Qty</th>
                          <th className="py-2.5 px-3 text-right">Buy Avg</th>
                          <th className="py-2.5 px-3 text-right">Sell Qty</th>
                          <th className="py-2.5 px-3 text-right">Sell Avg</th>
                          <th className="py-2.5 px-3 text-right">Net Qty</th>
                          <th className="py-2.5 px-3 text-right">Net Rate</th>
                          <th className="py-2.5 px-3 text-right">Closing Rate</th>
                          <th className="py-2.5 px-4 text-right">Profit / Loss</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] text-[#0F172A]">
                        {group.positions.map((pos, pIdx) => {
                          const lot = pos.marketLot && pos.marketLot > 0 ? pos.marketLot : 1;
                          const rowCurr = pos.currencyCode || groupCurr;
                          const isPending = Boolean(
                            pos.isValuationPending || (pos.isMissingRate && pos.netQty !== 0)
                          );
                          const pnlVal = isPending ? null : pos.unrealizedPnL;
                          const isPnlPos = pnlVal !== null && pnlVal > 0;
                          const isPnlNeg = pnlVal !== null && pnlVal < 0;

                          return (
                            <tr key={pIdx} className="hover:bg-[#F1F5F9]/60 transition-colors">
                              <td className="py-2 px-4 max-w-[260px]">
                                {group.category === 'SCRIPT' ? (
                                  <div className="min-w-0">
                                    <div className="font-medium text-[#0F172A] truncate">
                                      {pos.clientName || pos.clientCode || 'Unnamed'}
                                    </div>
                                    {pos.clientCode && (
                                      <div className="font-mono text-[11px] text-[#64748B]">
                                        {pos.clientCode}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="min-w-0">
                                    <div
                                      className="font-medium text-[#0F172A] truncate"
                                      title={pos.scriptFullName || pos.scriptShortName}
                                    >
                                      {pos.scriptFullName || pos.scriptShortName}
                                    </div>
                                    <div className="text-[11px] text-[#64748B] truncate">
                                      <span className="font-mono">{pos.scriptShortName}</span>
                                      {pos.exchangeCode ? ` · ${pos.exchangeCode}` : ''}
                                      {pos.currencyCode ? ` · ${pos.currencyCode}` : ''}
                                    </div>
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-3 tabular-nums text-[#475569] whitespace-nowrap">
                                {formatDisplayDate(pos.expiry || pos.expiryFormatted)}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums text-[#64748B]">
                                {formatQty(lot)}
                              </td>
                              <td className="py-2 px-3 text-right">
                                {renderQtyCell(pos.buyQty, lot, 'text-[#067647]')}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums text-[#475569]">
                                {pos.buyAvgRate > 0 ? formatRate(pos.buyAvgRate, { currencyCode: rowCurr }) : EMPTY_PLACEHOLDER}
                              </td>
                              <td className="py-2 px-3 text-right">
                                {renderQtyCell(pos.sellQty, lot, 'text-[#B42318]')}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums text-[#475569]">
                                {pos.sellAvgRate > 0 ? formatRate(pos.sellAvgRate, { currencyCode: rowCurr }) : EMPTY_PLACEHOLDER}
                              </td>
                              <td className="py-2 px-3 text-right">
                                {renderQtyCell(
                                  pos.netQty,
                                  lot,
                                  pos.netQty > 0
                                    ? 'text-[#067647]'
                                    : pos.netQty < 0
                                    ? 'text-[#B42318]'
                                    : 'text-[#64748B]',
                                  true
                                )}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums font-medium text-[#0F172A]">
                                {pos.netAvgRate > 0 ? formatRate(pos.netAvgRate, { currencyCode: rowCurr }) : EMPTY_PLACEHOLDER}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums">
                                {pos.closingRate != null ? (
                                  <span className="text-[#0F172A]">
                                    {formatRate(pos.closingRate, { currencyCode: rowCurr })}
                                  </span>
                                ) : (
                                  <Badge variant="warning">Pending</Badge>
                                )}
                              </td>
                              <td className="py-2 px-4 text-right tabular-nums font-semibold">
                                {pnlVal === null ? (
                                  <span className="inline-flex items-center justify-end gap-1.5 text-[#64748B]">
                                    <span>{EMPTY_PLACEHOLDER}</span>
                                    <span className="text-[11px] font-medium text-[#93370D]">Pending</span>
                                  </span>
                                ) : (
                                  <span
                                    className={cn(
                                      isPnlPos && 'text-[#067647]',
                                      isPnlNeg && 'text-[#B42318]',
                                      !isPnlPos && !isPnlNeg && 'text-[#475569]'
                                    )}
                                  >
                                    {formatMoney(pnlVal, rowCurr, { showPlus: isPnlPos })}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {group.financialSummary && (
                    <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-[12px] tabular-nums text-[#475569]">
                      <div className="flex items-center gap-4 flex-wrap">
                        <span>
                          Exposure:{' '}
                          <strong className="text-[#0F172A]">
                            {group.financialSummary.exposure === null
                              ? EMPTY_PLACEHOLDER
                              : formatMoney(group.financialSummary.exposure, groupCurr)}
                          </strong>
                        </span>
                        <span>
                          +Expo:{' '}
                          <strong className="text-[#067647]">
                            {formatMoney(group.financialSummary.positiveExposure, groupCurr)}
                          </strong>
                        </span>
                        <span>
                          −Expo:{' '}
                          <strong className="text-[#B42318]">
                            {formatMoney(group.financialSummary.negativeExposure, groupCurr)}
                          </strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-4 flex-wrap">
                        <span>
                          Total P&amp;L:{' '}
                          {group.financialSummary.totalMtm === null ? (
                            <strong className="text-[#93370D]">Pending</strong>
                          ) : (
                            <strong
                              className={cn(
                                group.financialSummary.totalMtm > 0 && 'text-[#067647]',
                                group.financialSummary.totalMtm < 0 && 'text-[#B42318]',
                                group.financialSummary.totalMtm === 0 && 'text-[#475569]'
                              )}
                            >
                              {formatMoney(group.financialSummary.totalMtm, groupCurr, {
                                showPlus: group.financialSummary.totalMtm > 0,
                              })}
                            </strong>
                          )}
                        </span>
                        {group.category !== 'SCRIPT' && (
                          <>
                            <span>
                              A/c Balance:{' '}
                              <strong className="text-[#0F172A]">
                                {formatMoney(group.financialSummary.accountBalance, groupCurr)}
                              </strong>
                            </span>
                            <span>
                              Outstanding:{' '}
                              <strong className="text-[#2358D5]">
                                {group.financialSummary.outstanding === null
                                  ? EMPTY_PLACEHOLDER
                                  : formatMoney(group.financialSummary.outstanding, groupCurr)}
                              </strong>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Flat Grand Total Summary Bar */}
      <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-[12px] px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-[12px] tabular-nums">
        <div className="font-semibold text-[#0F172A] uppercase tracking-[0.04em] text-[11px]">
          Grand Total · {sortedGroups.length} group{sortedGroups.length === 1 ? '' : 's'}
        </div>
        <div className="flex items-center gap-5 flex-wrap text-[#475569]">
          <span>
            Exposure:{' '}
            <strong className="text-[#0F172A]">
              {grandExposure === null ? EMPTY_PLACEHOLDER : formatMoney(grandExposure, primaryCurr)}
            </strong>
          </span>
          <span>
            +Expo:{' '}
            <strong className="text-[#067647]">{formatMoney(grandPosExpo, primaryCurr)}</strong>
          </span>
          <span>
            −Expo:{' '}
            <strong className="text-[#B42318]">{formatMoney(grandNegExpo, primaryCurr)}</strong>
          </span>
          <span>
            Buy / Sell / Net:{' '}
            <strong className="text-[#0F172A]">
              {formatQty(grandBuyQty)} / {formatQty(grandSellQty)} /{' '}
              {formatQty(grandNetQty, { showPlus: true })}
            </strong>
          </span>
          <span>
            P&amp;L:{' '}
            {grandTotalPnl === null ? (
              <strong className="text-[#93370D]">Pending</strong>
            ) : (
              <strong
                className={cn(
                  grandTotalPnl > 0 && 'text-[#067647]',
                  grandTotalPnl < 0 && 'text-[#B42318]',
                  grandTotalPnl === 0 && 'text-[#0F172A]'
                )}
              >
                {formatMoney(grandTotalPnl, primaryCurr, { showPlus: grandTotalPnl > 0 })}
              </strong>
            )}
          </span>
          {category !== 'SCRIPT' && (
            <>
              <span>
                A/c Balance:{' '}
                <strong className="text-[#0F172A]">{formatMoney(grandAccBalance, primaryCurr)}</strong>
              </span>
              <span>
                Outstanding:{' '}
                <strong className="text-[#2358D5]">
                  {grandOutstanding === null
                    ? EMPTY_PLACEHOLDER
                    : formatMoney(grandOutstanding, primaryCurr)}
                </strong>
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
