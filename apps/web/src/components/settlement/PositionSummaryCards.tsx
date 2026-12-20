'use client';

import React from 'react';
import { TrendingUp, TrendingDown, Briefcase, Clock, Scale } from 'lucide-react';
import { KpiCard } from '@/components/ui/KpiCard';
import { Badge } from '@/components/ui/badge';
import { formatQty } from '@/utils/formatters';
import { cn } from '@/utils/cn';

export interface PositionSummaryCardsProps {
  tradeCount?: number;
  totalVolume: number;
  buyOrdersCount?: number;
  sellOrdersCount?: number;
  pnlDisplayStr: string;
  netTotalPnL: number;
  isPnlPending?: boolean;
  realizedPnLStr?: string;
  unrealizedPnLStr?: string;
  profitableLegsCount?: number;
  lossLegsCount?: number;
  openPositionsCount: number;
  totalOpenLots?: number;
  longPositionsCount?: number;
  shortPositionsCount?: number;
  totalLegsCount: number;
  ratesAvailableCount?: number;
  missingRatesCount?: number;
  cycleStatus?: string;
}

export function PositionSummaryCards({
  tradeCount = 0,
  totalVolume = 0,
  buyOrdersCount = 0,
  sellOrdersCount = 0,
  pnlDisplayStr,
  netTotalPnL,
  isPnlPending = false,
  realizedPnLStr,
  unrealizedPnLStr,
  profitableLegsCount = 0,
  lossLegsCount = 0,
  openPositionsCount,
  totalOpenLots = 0,
  longPositionsCount = 0,
  shortPositionsCount = 0,
  totalLegsCount,
  ratesAvailableCount = 0,
  missingRatesCount = 0,
  cycleStatus = 'Live Session',
}: PositionSummaryCardsProps) {
  const isPnlPositive = !isPnlPending && netTotalPnL > 0;
  const isPnlNegative = !isPnlPending && netTotalPnL < 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      <KpiCard
        label="Trade Executions"
        value={
          <span className="inline-flex items-baseline gap-1.5 tabular-nums">
            <span>{formatQty(tradeCount > 0 ? tradeCount : totalLegsCount)}</span>
            <span className="text-[12px] font-medium text-[#64748B]">orders</span>
          </span>
        }
        icon={<Briefcase className="w-4 h-4" />}
        subtext={
          /* Fix B2: removed fabricated 65%/35% fallback split */
          <span className="tabular-nums">
            {formatQty(totalVolume)} lots ·{' '}
            <span className="text-[#067647] font-medium">{buyOrdersCount} Buy</span>
            {' · '}
            <span className="text-[#B42318] font-medium">{sellOrdersCount} Sell</span>
          </span>
        }
      />

      <KpiCard
        label="Net Settlement P&L"
        value={
          isPnlPending ? (
            <span className="inline-flex items-center gap-2">
              <span className="text-[#64748B]">{pnlDisplayStr}</span>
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
              {pnlDisplayStr}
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
          realizedPnLStr ? (
            <span className="tabular-nums">
              Realized {realizedPnLStr}
              {unrealizedPnLStr ? ` · MTM ${unrealizedPnLStr}` : ''}
              {` · +${profitableLegsCount}/−${lossLegsCount}`}
            </span>
          ) : (
            'Realized + open contract MTM'
          )
        }
      />

      <KpiCard
        label="Open Positions"
        value={
          <span className="inline-flex items-baseline gap-1.5 tabular-nums">
            <span>{formatQty(openPositionsCount)}</span>
            <span className="text-[12px] font-medium text-[#64748B]">contracts</span>
          </span>
        }
        icon={<Clock className="w-4 h-4" />}
        subtext={
          <span className="tabular-nums">
            {formatQty(totalOpenLots)} lots ·{' '}
            <span className="text-[#067647] font-medium">{longPositionsCount} Long</span>
            {' · '}
            <span className="text-[#B42318] font-medium">{shortPositionsCount} Short</span>
          </span>
        }
      />

      <KpiCard
        label="Cycle Status"
        value={<span>{cycleStatus}</span>}
        icon={<Scale className="w-4 h-4" />}
        subtext={
          <span className="inline-flex items-center gap-2 tabular-nums">
            <span className="text-[#067647] font-medium">{ratesAvailableCount} ready</span>
            {missingRatesCount > 0 ? (
              <span className="text-[#93370D] font-medium">· {missingRatesCount} pending</span>
            ) : (
              <span className="text-[#64748B]">· {totalLegsCount} legs</span>
            )}
          </span>
        }
      />
    </div>
  );
}
