'use client';

import React from 'react';
import Link from 'next/link';
import { TrendingUp, TrendingDown, Layers, Scale, Wallet, ArrowRight } from 'lucide-react';
import { KpiCard } from '@/components/ui/KpiCard';
import { Badge } from '@/components/ui/badge';
import { formatMoney, formatQty, EMPTY_PLACEHOLDER } from '@/utils/formatters';
import { cn } from '@/utils/cn';

interface NetPositionCardsProps {
  summary: {
    totalOpenTrades: number;
    totalOpenContracts: number;
    totalLongContracts: number;
    totalShortContracts: number;
    totalNotionalMarketValue: number | null;
    totalUnrealizedPnL: number | null;
    missingClosingRatesCount: number;
    pricedOpenPositionsCount?: number;
    isValuationPending?: boolean;
  };
  currencyCode?: string;
}

export function NetPositionCards({ summary, currencyCode = 'USD' }: NetPositionCardsProps) {
  const isValuationMissingAll =
    summary.totalNotionalMarketValue === null ||
    (summary.missingClosingRatesCount > 0 && (summary.pricedOpenPositionsCount ?? 0) === 0);
  const isPnlMissingAll = summary.totalUnrealizedPnL === null || isValuationMissingAll;
  const pnlVal = summary.totalUnrealizedPnL ?? 0;
  const isPnlPositive = !isPnlMissingAll && pnlVal > 0;
  const isPnlNegative = !isPnlMissingAll && pnlVal < 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      <KpiCard
        label="Open Contracts"
        value={
          <span className="inline-flex items-baseline gap-1.5">
            <span className="tabular-nums">{formatQty(summary.totalOpenContracts, { maxDecimals: 2 })}</span>
            <span className="text-[12px] font-medium text-[#64748B]">Lots</span>
          </span>
        }
        icon={<Layers className="w-4 h-4" />}
        subtext={
          <span className="inline-flex items-center gap-2 tabular-nums">
            <span className="text-[#067647] font-medium">
              +{formatQty(summary.totalLongContracts, { maxDecimals: 2 })} Long
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className="text-[#B42318] font-medium">
              −{formatQty(summary.totalShortContracts, { maxDecimals: 2 })} Short
            </span>
          </span>
        }
      />

      <KpiCard
        label="Open Executions"
        value={
          <span className="inline-flex items-baseline gap-1.5">
            <span className="tabular-nums">{formatQty(summary.totalOpenTrades)}</span>
            <span className="text-[12px] font-medium text-[#64748B]">trades</span>
          </span>
        }
        icon={<Scale className="w-4 h-4" />}
        subtext="Unsettled trades in current scope"
      />

      <KpiCard
        label="Notional Exposure"
        value={
          isValuationMissingAll ? (
            <span className="inline-flex items-center gap-2">
              <span className="text-[#64748B]">{EMPTY_PLACEHOLDER}</span>
              <Badge variant="warning">Pending</Badge>
            </span>
          ) : (
            <span className="tabular-nums">
              {formatMoney(summary.totalNotionalMarketValue, currencyCode)}
            </span>
          )
        }
        icon={<Wallet className="w-4 h-4" />}
        subtext={
          summary.missingClosingRatesCount > 0 ? (
            <Link
              href="/closing-rates"
              className="inline-flex items-center gap-1 text-[#93370D] hover:underline font-medium"
            >
              <span>{summary.missingClosingRatesCount} missing closing rates</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          ) : (
            'Mark-to-market gross exposure'
          )
        }
      />

      <KpiCard
        label="Unrealized MTM P&L"
        value={
          isPnlMissingAll ? (
            <span className="inline-flex items-center gap-2">
              <span className="text-[#64748B]">{EMPTY_PLACEHOLDER}</span>
              <Badge variant="warning">Pending</Badge>
            </span>
          ) : (
            <span
              className={cn(
                'tabular-nums',
                isPnlPositive && 'text-[#067647]',
                isPnlNegative && 'text-[#B42318]'
              )}
            >
              {formatMoney(summary.totalUnrealizedPnL, currencyCode, { showPlus: isPnlPositive })}
            </span>
          )
        }
        icon={
          isPnlPositive ? (
            <TrendingUp className="w-4 h-4 text-[#067647]" />
          ) : isPnlNegative ? (
            <TrendingDown className="w-4 h-4 text-[#B42318]" />
          ) : (
            <Scale className="w-4 h-4" />
          )
        }
        subtext={
          summary.missingClosingRatesCount > 0
            ? isPnlMissingAll
              ? 'Waiting for closing rates'
              : `Partial · ${summary.missingClosingRatesCount} pending`
            : 'Benchmarked with closing rates'
        }
      />
    </div>
  );
}
