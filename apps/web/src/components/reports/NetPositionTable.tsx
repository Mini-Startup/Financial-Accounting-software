'use client';

import React, { useState } from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import { ChevronDown, ChevronRight, AlertCircle, Layers, TrendingUp, User, FileCode, Briefcase } from 'lucide-react';
import { NetPositionGroup, NetPositionItem } from './types';
import { sortOpenPositionGroups, groupPositionsByExpiry } from '@/lib/reports/openPositionExport';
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
  // State tracking open group keys; all open by default
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of groups) {
      initial[g.id] = true;
    }
    return initial;
  });

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAll = () => {
    const all: Record<string, boolean> = {};
    for (const g of groups) all[g.id] = true;
    setOpenGroups(all);
  };

  const collapseAll = () => {
    setOpenGroups({});
  };

  if (isLoading && (!groups || groups.length === 0)) {
    return (
      <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-2xs space-y-3">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
      </div>
    );
  }

  if (!groups || groups.length === 0) {
    return (
      <div className="bg-white border border-slate-200/90 rounded-2xl py-8 px-6 text-center shadow-2xs">
        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200/80 flex items-center justify-center text-[#2652C8] mx-auto mb-2.5 shadow-2xs">
          <Layers className="w-5 h-5" />
        </div>
        <p className="text-sm font-bold text-slate-800">
          No Open Positions {asOfDate ? `on or before ${asOfDate}` : 'Found'}
        </p>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
          {openTradesMinDate
            ? `Earlier trades up to ${asOfDate || 'this date'} are already settled. Active unsettled trades exist from ${openTradesMinDate}${openTradesMaxDate && openTradesMaxDate !== openTradesMinDate ? ` to ${openTradesMaxDate}` : ''}.`
            : 'All positions matching your active filters are settled or closed.'}
        </p>
      </div>
    );
  }

  const category = groups[0]?.category || 'CLIENT';
  const sortedGroups = sortOpenPositionGroups(groups, category);

  const renderQtyWithUnits = (qty: number, marketLot: number, colorClass = 'text-slate-800', showPlus = false) => {
    const lot = marketLot && marketLot > 0 ? marketLot : 1;
    const units = qty * lot;
    const qtyText = showPlus && qty > 0 ? `+${qty.toLocaleString('en-IN')}` : qty.toLocaleString('en-IN');
    return (
      <div className="inline-flex items-baseline gap-1 justify-end whitespace-nowrap">
        <span className={cn('font-mono font-bold', colorClass)}>{qtyText}</span>
        <span className="font-mono text-[10px] font-normal text-slate-400">
          ({units.toLocaleString('en-IN')})
        </span>
      </div>
    );
  };

  const grandBuyQty = sortedGroups.reduce((s, g) => s + (g.totals.buyQty || 0), 0);
  const grandSellQty = sortedGroups.reduce((s, g) => s + (g.totals.sellQty || 0), 0);
  const grandNetQty = sortedGroups.reduce((s, g) => s + (g.totals.netQty || 0), 0);
  const grandTotalPnl = sortedGroups.reduce((s, g) => s + (g.totals.unrealizedPnL || 0), 0);
  const grandExposure = sortedGroups.reduce((s, g) => s + (g.financialSummary?.exposure ?? g.totals.marketValue ?? 0), 0);
  const grandPosExpo = sortedGroups.reduce((s, g) => s + (g.financialSummary?.positiveExposure ?? 0), 0);
  const grandNegExpo = sortedGroups.reduce((s, g) => s + (g.financialSummary?.negativeExposure ?? 0), 0);
  const grandAccBalance = sortedGroups.reduce((s, g) => s + (g.financialSummary?.accountBalance ?? 0), 0);
  const grandOutstanding = sortedGroups.reduce((s, g) => s + (g.financialSummary?.outstanding ?? (g.financialSummary?.accountBalance ?? 0) + (g.totals.unrealizedPnL || 0)), 0);

  return (
    <div className="space-y-4">
      {/* ── Control Header ────────────────────────────────────────────── */}
      <div className="print:hidden px-4 py-2.5 bg-white border border-slate-200/90 rounded-xl flex items-center justify-between text-xs shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-blue-600" />
          <span className="font-semibold text-slate-900">
            {sortedGroups.length} {category.toLowerCase()} group{sortedGroups.length > 1 ? 's' : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="text-xs text-[#2652C8] hover:underline font-semibold cursor-pointer"
          >
            Expand All
          </button>
          <span className="text-slate-300">|</span>
          <button
            type="button"
            onClick={collapseAll}
            className="text-xs text-[#2652C8] hover:underline font-semibold cursor-pointer"
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* ── Groups List ───────────────────────────────────────────────── */}
      <div className="space-y-4">
        {sortedGroups.map((group) => {
          const isOpen = openGroups[group.id] ?? true;
          const isGroupPnlPositive = group.totals.unrealizedPnL > 0;
          const isGroupPnlNegative = group.totals.unrealizedPnL < 0;

          return (
            <div 
              key={group.id} 
              className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden transition-all"
            >
              {/* Group Accordion Header */}
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="w-full text-left px-5 py-3.5 bg-slate-50/70 hover:bg-slate-50 border-b border-slate-200/80 transition-colors flex flex-wrap items-center justify-between gap-3 cursor-pointer"
              >
                {/* Left: Dimension-specific title info */}
                <div className="flex items-center gap-3 min-w-[240px]">
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  )}

                  {group.category === 'SCRIPT' ? (
                    <div className="flex items-center gap-3 text-xs flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-500 uppercase tracking-wide">Name :</span>
                        <span className="font-bold text-slate-900 text-sm">{group.name}</span>
                      </div>
                      <span className="text-slate-300">|</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-500 uppercase tracking-wide">LotSize :</span>
                        <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {group.lotSize || 1}
                        </span>
                      </div>
                      <span className="text-slate-300">|</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-500 uppercase tracking-wide">Code :</span>
                        <span className="font-mono font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                          {group.code}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-xs flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-500 uppercase tracking-wide">Name :</span>
                        <span className="font-bold text-slate-900 text-sm">{group.name}</span>
                      </div>
                      <span className="text-slate-300">|</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-500 uppercase tracking-wide">Code :</span>
                        <span className="font-mono font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                          {group.code}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400 font-medium">
                        ({group.positions.length} position{group.positions.length > 1 ? 's' : ''})
                      </span>
                    </div>
                  )}
                </div>

                {/* Right: Summary badges */}
                <div className="flex items-center gap-4 text-xs font-mono">
                  <div>
                    <span className="text-slate-500 mr-1.5 font-sans font-medium">Net Qty:</span>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-md font-bold text-xs font-mono',
                        group.totals.netQty > 0 && 'bg-emerald-50 text-emerald-700 border border-emerald-200',
                        group.totals.netQty < 0 && 'bg-rose-50 text-rose-700 border border-rose-200',
                        group.totals.netQty === 0 && 'bg-slate-100 text-slate-600 border border-slate-200'
                      )}
                    >
                      {group.totals.netQty > 0 
                        ? `+${group.totals.netQty.toLocaleString('en-IN')}` 
                        : group.totals.netQty.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div>
                    <span className="text-slate-500 mr-1 font-sans font-medium">Mkt Val:</span>
                    <span className="font-bold text-slate-900">
                      {group.positions?.[0]?.currencySymbol || '$'}{group.totals.marketValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div>
                    <span className="text-slate-500 mr-1 font-sans font-medium">Total:</span>
                    <span
                      className={cn(
                        'font-bold',
                        isGroupPnlPositive && 'text-emerald-700',
                        isGroupPnlNegative && 'text-rose-700',
                        !isGroupPnlPositive && !isGroupPnlNegative && 'text-slate-600'
                      )}
                    >
                      {isGroupPnlPositive ? '+' : ''}
                      {group.positions?.[0]?.currencySymbol || '$'}{group.totals.unrealizedPnL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </button>

              {/* Group Positions Table (Unified 10-column layout for Client, Broker, & Script) */}
              {isOpen && (
                <div className="bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50/90 text-slate-600 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200 whitespace-nowrap">
                          <th className="py-2.5 px-4">
                            {group.category === 'SCRIPT' ? 'Client / Broker Name' : 'Script Name'}
                          </th>
                          <th className="py-2.5 px-3">Expiry Date</th>
                          <th className="py-2.5 px-3 text-right">Buy Qty</th>
                          <th className="py-2.5 px-3 text-right">Buy Average</th>
                          <th className="py-2.5 px-3 text-right">Sell Qty</th>
                          <th className="py-2.5 px-3 text-right">Sell Average</th>
                          <th className="py-2.5 px-3 text-right">Net Qty</th>
                          <th className="py-2.5 px-3 text-right">Net Rate</th>
                          <th className="py-2.5 px-3 text-right">Closing Rate</th>
                          <th className="py-2.5 px-4 text-right">Profit / Loss</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                        {(() => {
                          const renderPositionRow = (pos: NetPositionItem, key: React.Key) => {
                            const isPositive = pos.netQty > 0;
                            const isNegative = pos.netQty < 0;
                            const isPnlPositive = pos.unrealizedPnL > 0;
                            const isPnlNegative = pos.unrealizedPnL < 0;
                            const lot = pos.marketLot && pos.marketLot > 0 ? pos.marketLot : 1;

                            return (
                              <tr key={key} className="hover:bg-blue-50/30 transition-colors">
                                <td className="py-2.5 px-4">
                                  {group.category === 'SCRIPT' ? (
                                    <div className="flex items-center gap-2">
                                      <span className="font-semibold text-slate-900">
                                        {pos.clientName || pos.clientCode || 'Unnamed'}
                                      </span>
                                      {pos.clientCode && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                          {pos.clientCode}
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <>
                                      <div className="font-semibold text-slate-900">
                                        {pos.scriptFullName || pos.scriptShortName}
                                      </div>
                                      <div className="text-[11px] font-mono text-slate-400">
                                        {pos.scriptShortName} • Lot {lot}
                                      </div>
                                    </>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono font-medium text-slate-700 whitespace-nowrap">
                                  {pos.expiryFormatted || '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {renderQtyWithUnits(pos.buyQty, lot, 'text-emerald-700')}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                                  {pos.buyAvgRate > 0
                                    ? pos.buyAvgRate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                                    : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {renderQtyWithUnits(pos.sellQty, lot, 'text-rose-700')}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                                  {pos.sellAvgRate > 0
                                    ? pos.sellAvgRate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                                    : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {renderQtyWithUnits(
                                    pos.netQty,
                                    lot,
                                    isPositive ? 'text-emerald-700' : isNegative ? 'text-rose-700' : 'text-slate-600',
                                    true
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                                  {pos.netAvgRate > 0
                                    ? pos.netAvgRate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                                    : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-slate-900">
                                  {pos.closingRate != null ? (
                                    pos.closingRate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                                  ) : (
                                    <span className="text-amber-600 font-semibold text-[11px]">Pending</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono font-bold">
                                  <span
                                    className={cn(
                                      isPnlPositive && 'text-emerald-700',
                                      isPnlNegative && 'text-rose-700',
                                      !isPnlPositive && !isPnlNegative && 'text-slate-600'
                                    )}
                                  >
                                    {isPnlPositive ? '+' : ''}
                                    {pos.unrealizedPnL.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </span>
                                </td>
                              </tr>
                            );
                          };

                          if (group.category !== 'SCRIPT') {
                            return group.positions.map((pos, pIdx) => renderPositionRow(pos, pIdx));
                          }

                          const expiryGroups = groupPositionsByExpiry(group.positions);
                          return expiryGroups.map((eg, egIdx) => {
                            const t = eg.totals;
                            const isNetPos = t.netQty > 0;
                            const isNetNeg = t.netQty < 0;
                            const isPnlPos = t.unrealizedPnL > 0;
                            const isPnlNeg = t.unrealizedPnL < 0;

                            return (
                              <React.Fragment key={`exp-${eg.expiryLabel}-${egIdx}`}>
                                {eg.positions.map((pos, pIdx) =>
                                  renderPositionRow(pos, `${egIdx}-${pIdx}`)
                                )}
                                <tr className="bg-blue-50/70 border-t border-b border-blue-200/90 font-bold text-slate-900">
                                  <td className="py-2 px-4 text-xs text-blue-900 font-bold">
                                    Total ({eg.expiryLabel})
                                  </td>
                                  <td className="py-2 px-3 font-mono text-xs text-blue-900 whitespace-nowrap">
                                    {eg.expiryLabel}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <div className="inline-flex items-baseline gap-1 justify-end whitespace-nowrap">
                                      <span className="font-mono font-bold text-emerald-700">
                                        {t.buyQty.toLocaleString('en-IN')}
                                      </span>
                                      <span className="font-mono text-[10px] font-normal text-slate-500">
                                        ({t.buyUnits.toLocaleString('en-IN')})
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-slate-800">
                                    {t.buyAvgRate > 0
                                      ? t.buyAvgRate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                                      : '—'}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <div className="inline-flex items-baseline gap-1 justify-end whitespace-nowrap">
                                      <span className="font-mono font-bold text-rose-700">
                                        {t.sellQty.toLocaleString('en-IN')}
                                      </span>
                                      <span className="font-mono text-[10px] font-normal text-slate-500">
                                        ({t.sellUnits.toLocaleString('en-IN')})
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-slate-800">
                                    {t.sellAvgRate > 0
                                      ? t.sellAvgRate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                                      : '—'}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <div className="inline-flex items-baseline gap-1 justify-end whitespace-nowrap">
                                      <span
                                        className={cn(
                                          'font-mono font-bold',
                                          isNetPos ? 'text-emerald-700' : isNetNeg ? 'text-rose-700' : 'text-slate-700'
                                        )}
                                      >
                                        {isNetPos ? `+${t.netQty.toLocaleString('en-IN')}` : t.netQty.toLocaleString('en-IN')}
                                      </span>
                                      <span className="font-mono text-[10px] font-normal text-slate-500">
                                        ({t.netUnits.toLocaleString('en-IN')})
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                                    {t.netAvgRate > 0
                                      ? t.netAvgRate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                                      : '—'}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-slate-900">
                                    {t.closingRate != null
                                      ? t.closingRate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                                      : '—'}
                                  </td>
                                  <td className="py-2 px-4 text-right font-mono font-bold">
                                    <span
                                      className={cn(
                                        isPnlPos && 'text-emerald-700',
                                        isPnlNeg && 'text-rose-700',
                                        !isPnlPos && !isPnlNeg && 'text-slate-700'
                                      )}
                                    >
                                      {isPnlPos ? '+' : ''}
                                      {t.unrealizedPnL.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                  </td>
                                </tr>
                              </React.Fragment>
                            );
                          });
                        })()}
                      </tbody>
                    </table>
                  </div>

                  {/* Group Financial Summary Strip */}
                  {group.financialSummary && (() => {
                    const groupCurrSym = group.positions?.[0]?.currencySymbol || '$';
                    return (
                      <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs font-mono font-bold text-slate-700">
                        <div className="flex items-center gap-4 flex-wrap">
                          <div>
                            <span className="text-slate-500 font-sans font-medium mr-1">Exposure:</span>
                            <span className="text-slate-900">{groupCurrSym}{group.financialSummary.exposure.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                          <span className="text-slate-300">|</span>
                          <div>
                            <span className="text-slate-500 font-sans font-medium mr-1">+ Expo:</span>
                            <span className="text-emerald-700">{groupCurrSym}{group.financialSummary.positiveExposure.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                          <span className="text-slate-300">|</span>
                          <div>
                            <span className="text-slate-500 font-sans font-medium mr-1">- Expo:</span>
                            <span className="text-rose-700">{groupCurrSym}{group.financialSummary.negativeExposure.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                          <span className="text-slate-300">|</span>
                          <div>
                            <span className="text-slate-500 font-sans font-medium mr-1">NetQ:</span>
                            <span className="text-slate-900">{group.financialSummary.netQ}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 flex-wrap">
                          <div>
                            <span className="text-slate-500 font-sans font-medium mr-1">Total:</span>
                            <span className={cn(group.financialSummary.totalMtm >= 0 ? 'text-emerald-700' : 'text-rose-700')}>
                              {groupCurrSym}{group.financialSummary.totalMtm.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                          {group.category !== 'SCRIPT' && (
                            <>
                              <span className="text-slate-300">|</span>
                              <div>
                                <span className="text-slate-500 font-sans font-medium mr-1">A/c Balance:</span>
                                <span className="text-slate-900">{groupCurrSym}{group.financialSummary.accountBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                              <span className="text-slate-300">|</span>
                              <div>
                                <span className="text-slate-500 font-sans font-medium mr-1">Outstanding:</span>
                                <span className="text-[#2652C8]">{groupCurrSym}{group.financialSummary.outstanding.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Grand Total Bar */}
      <div className="bg-slate-900 text-white rounded-2xl px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4 text-xs font-mono font-bold">
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase tracking-wider font-sans text-blue-300">Grand Total</span>
          <span className="text-slate-400 font-sans font-normal">({sortedGroups.length} groups)</span>
        </div>
        <div className="flex items-center gap-5 flex-wrap">
          <div>
            <span className="text-slate-400 font-sans font-medium mr-1">Exposure:</span>
            <span>{grandExposure.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div>
            <span className="text-slate-400 font-sans font-medium mr-1">+Expo:</span>
            <span className="text-emerald-400">{grandPosExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div>
            <span className="text-slate-400 font-sans font-medium mr-1">-Expo:</span>
            <span className="text-rose-400">{grandNegExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div>
            <span className="text-slate-400 font-sans font-medium mr-1">Buy / Sell / NetQ:</span>
            <span>{grandBuyQty} / {grandSellQty} / {grandNetQty}</span>
          </div>
          <div>
            <span className="text-slate-400 font-sans font-medium mr-1">Grand Total P/L:</span>
            <span className={cn(grandTotalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400')}>
              {grandTotalPnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          {category !== 'SCRIPT' && (
            <>
              <div>
                <span className="text-slate-400 font-sans font-medium mr-1">A/c Balance:</span>
                <span>{grandAccBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              <div>
                <span className="text-slate-400 font-sans font-medium mr-1">Outstanding:</span>
                <span className="text-blue-300">{grandOutstanding.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
