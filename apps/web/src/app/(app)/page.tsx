import type { Metadata } from 'next';
import Link from 'next/link';
import { prisma } from '@/database';
import { safeServerFetch } from '@/utils/serverApi';
import {
  TrendingUp,
  Users,
  Briefcase,
  Activity,
  ArrowUpDown,
  Coins,
  Receipt,
  ChevronRight,
  FileSpreadsheet,
  PieChart,
  Scale,
  Plus,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { KpiCard } from '@/components/ui/KpiCard';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  formatDisplayDate,
  formatMoney,
  formatQty,
  formatRate,
  getLocalISODate,
} from '@/utils/formatters';

export const metadata: Metadata = {
  title: 'Dashboard | FinTrack',
  description:
    'Executive financial intelligence hub, real-time trades, counterparty risk, and settlement analytics.',
};

export const dynamic = 'force-dynamic';

interface ClosingRateFreshness {
  totalClosingRates: number;
  latestClosingRateDate: string | null;
  latestClosingRateDateISO: string | null;
  openPositionsCount: number;
  pricedOpenPositionsCount: number;
  missingClosingRatesCount: number;
  status: 'READY' | 'PARTIAL' | 'MISSING' | 'NO_RATES' | 'NO_OPEN_POSITIONS';
}

export default async function Dashboard() {
  let stats = {
    totalTrades: 0,
    totalClients: 0,
    totalBrokers: 0,
    totalScripts: 0,
    grossTurnover: 0,
    buyTurnover: 0,
    sellTurnover: 0,
    buyUnits: 0,
    sellUnits: 0,
    buyCount: 0,
    sellCount: 0,
    avgTradeSize: 0,
    closingRatesCount: 0,
    latestClosingRateDate: null as Date | null,
    primaryCurrency: 'USD',
  };

  let topScripts: Array<{
    shortName: string;
    fullName: string;
    exchangeCode: string;
    currencyCode: string;
    tradeCount: number;
    turnover: number;
    units: number;
    percentShare: number;
  }> = [];

  let exchangeDistribution: Array<{
    code: string;
    name: string;
    tradeCount: number;
    turnover: number;
    percentShare: number;
  }> = [];

  let recentTrades: any[] = [];
  let recentVouchers: any[] = [];
  let freshness: ClosingRateFreshness | null = null;

  try {
    const [
      totalTrades,
      totalClients,
      totalBrokers,
      totalScripts,
      allTrades,
      recentTradesData,
      vouchersData,
      closingRatesCount,
      latestClosingRate,
      freshnessResp,
    ] = await Promise.all([
      prisma.trade.count({ where: { isDeleted: false } }),
      prisma.account.count({
        where: { group: { name: 'Sundry Debtors' }, isDeleted: false },
      }),
      prisma.account.count({
        where: { group: { name: 'Sundry Creditors' }, isDeleted: false },
      }),
      prisma.script.count({ where: { isDeleted: false } }),
      prisma.trade.findMany({
        where: { isDeleted: false },
        select: {
          id: true,
          quantity: true,
          rate: true,
          transactionType: true,
          script: {
            select: {
              shortName: true,
              fullName: true,
              currency: { select: { code: true } },
            },
          },
          exchange: { select: { code: true, name: true } },
        },
      }),
      prisma.trade.findMany({
        where: { isDeleted: false },
        take: 6,
        include: {
          script: { include: { currency: true } },
          account: true,
          broker: true,
          exchange: true,
        },
        orderBy: { tradeDate: 'desc' },
      }),
      prisma.voucher.findMany({
        where: { isDeleted: false },
        take: 5,
        orderBy: { date: 'desc' },
        include: {
          lines: {
            include: {
              account: true,
            },
          },
        },
      }),
      prisma.closingRate.count({ where: { isDeleted: false } }),
      prisma.closingRate.findFirst({
        where: { isDeleted: false },
        orderBy: { rateDate: 'desc' },
        select: { rateDate: true },
      }),
      safeServerFetch('/reports/closing-rate-freshness', null as ClosingRateFreshness | null),
    ]);

    freshness = freshnessResp;

    let gross = 0;
    let buyTurn = 0;
    let sellTurn = 0;
    let buyQty = 0;
    let sellQty = 0;
    let buyTrades = 0;
    let sellTrades = 0;
    const currencyCounts: Record<string, number> = {};

    const scriptMap: Record<
      string,
      {
        shortName: string;
        fullName: string;
        exchangeCode: string;
        currencyCode: string;
        tradeCount: number;
        turnover: number;
        units: number;
      }
    > = {};

    const exchangeMap: Record<
      string,
      {
        code: string;
        name: string;
        tradeCount: number;
        turnover: number;
      }
    > = {};

    allTrades.forEach((t) => {
      const q = Math.abs(Number(t.quantity) || 0);
      const r = Number(t.rate) || 0;
      const val = q * r;
      const curr = t.script?.currency?.code || 'USD';
      currencyCounts[curr] = (currencyCounts[curr] || 0) + 1;
      gross += val;

      const isBuy = t.transactionType?.toUpperCase() === 'BUY';
      if (isBuy) {
        buyTurn += val;
        buyQty += q;
        buyTrades += 1;
      } else {
        sellTurn += val;
        sellQty += q;
        sellTrades += 1;
      }

      const sKey = t.script?.shortName || 'OTHER';
      if (!scriptMap[sKey]) {
        scriptMap[sKey] = {
          shortName: sKey,
          fullName: t.script?.fullName || sKey,
          exchangeCode: t.exchange?.code || 'EXCH',
          currencyCode: curr,
          tradeCount: 0,
          turnover: 0,
          units: 0,
        };
      }
      scriptMap[sKey].tradeCount += 1;
      scriptMap[sKey].turnover += val;
      scriptMap[sKey].units += q;

      const eKey = t.exchange?.code || 'OTHER';
      if (!exchangeMap[eKey]) {
        exchangeMap[eKey] = {
          code: eKey,
          name: t.exchange?.name || eKey,
          tradeCount: 0,
          turnover: 0,
        };
      }
      exchangeMap[eKey].tradeCount += 1;
      exchangeMap[eKey].turnover += val;
    });

    const primaryCurrency =
      Object.entries(currencyCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'INR';

    topScripts = Object.values(scriptMap)
      .sort((a, b) => b.turnover - a.turnover)
      .slice(0, 6)
      .map((s) => ({
        ...s,
        percentShare: gross > 0 ? (s.turnover / gross) * 100 : 0,
      }));

    exchangeDistribution = Object.values(exchangeMap)
      .sort((a, b) => b.turnover - a.turnover)
      .map((e) => ({
        ...e,
        percentShare: gross > 0 ? (e.turnover / gross) * 100 : 0,
      }));

    stats = {
      totalTrades,
      totalClients,
      totalBrokers,
      totalScripts,
      grossTurnover: gross,
      buyTurnover: buyTurn,
      sellTurnover: sellTurn,
      buyUnits: buyQty,
      sellUnits: sellQty,
      buyCount: buyTrades,
      sellCount: sellTrades,
      avgTradeSize: totalTrades > 0 ? gross / totalTrades : 0,
      closingRatesCount,
      latestClosingRateDate: latestClosingRate?.rateDate || null,
      primaryCurrency,
    };

    recentTrades = recentTradesData;
    recentVouchers = vouchersData;
  } catch (error) {
    console.error('Dashboard database query failed:', error);
  }

  const buyTurnPercent =
    stats.grossTurnover > 0
      ? Math.round((stats.buyTurnover / stats.grossTurnover) * 100)
      : 50;
  const sellTurnPercent = 100 - buyTurnPercent;

  // Real closing-rate freshness badge (fixes B10 — never hardcoded "Rates Ready")
  const effectiveLatestDate =
    freshness?.latestClosingRateDate ||
    (stats.latestClosingRateDate ? formatDisplayDate(stats.latestClosingRateDate) : null);

  let rateStatusBadge: {
    label: string;
    variant: 'success' | 'warning' | 'danger' | 'neutral';
    dot: boolean;
  };
  if (freshness) {
    switch (freshness.status) {
      case 'READY':
        rateStatusBadge = { label: 'Rates ready', variant: 'success', dot: true };
        break;
      case 'PARTIAL':
        rateStatusBadge = {
          label: `${freshness.missingClosingRatesCount} missing`,
          variant: 'warning',
          dot: true,
        };
        break;
      case 'MISSING':
        rateStatusBadge = {
          label: `${freshness.missingClosingRatesCount} missing`,
          variant: 'danger',
          dot: true,
        };
        break;
      case 'NO_RATES':
        rateStatusBadge = { label: 'No rates', variant: 'danger', dot: true };
        break;
      case 'NO_OPEN_POSITIONS':
        rateStatusBadge = { label: 'No open positions', variant: 'neutral', dot: false };
        break;
    }
  } else if (stats.closingRatesCount === 0) {
    rateStatusBadge = { label: 'No rates', variant: 'danger', dot: true };
  } else {
    rateStatusBadge = {
      label: effectiveLatestDate ? `Latest ${effectiveLatestDate}` : 'Check rates',
      variant: 'neutral',
      dot: false,
    };
  }

  const asOfDisplay = formatDisplayDate(getLocalISODate());

  const linkClass =
    'inline-flex items-center gap-0.5 text-[12px] font-medium text-[#2358D5] hover:text-[#1B46B0] hover:underline underline-offset-2 transition-colors whitespace-nowrap';

  return (
    <div className="p-4 sm:p-5 lg:p-6 space-y-5 pb-10">
      {/* Compact Context Bar (no duplicated H1) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#64748B]">
          <span className="tabular-nums">As of {asOfDisplay}</span>
          <span className="text-[#CBD5E1]">·</span>
          <span className="tabular-nums">
            Latest closing rates:{' '}
            <strong className="font-medium text-[#0F172A]">
              {effectiveLatestDate || 'None uploaded'}
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/closing-rates"
            className="inline-flex items-center gap-1.5"
          >
            <Badge variant={rateStatusBadge.variant} dot={rateStatusBadge.dot}>
              {rateStatusBadge.label}
            </Badge>
          </Link>
          <Link
            href="/trades?import=true"
            className="h-[32px] px-3 inline-flex items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-[12px] font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#475569]" />
            <span>Import trades</span>
          </Link>
        </div>
      </div>

      {/* 1. Flat KPI Row (neutral icon tiles, tabular numerals) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Gross turnover"
          value={formatMoney(stats.grossTurnover, stats.primaryCurrency, { decimals: 0 })}
          icon={<Coins className="w-4 h-4" />}
          subtext={
            <div className="space-y-1.5 mt-1">
              <div className="flex items-center justify-between text-[11.5px] tabular-nums">
                <span className="text-[#067647]">{buyTurnPercent}% Buy</span>
                <span className="text-[#B42318]">{sellTurnPercent}% Sell</span>
              </div>
              <div className="w-full h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden flex">
                <div
                  className="bg-[#067647] h-full"
                  style={{ width: `${buyTurnPercent}%` }}
                />
                <div
                  className="bg-[#B42318] h-full"
                  style={{ width: `${sellTurnPercent}%` }}
                />
              </div>
            </div>
          }
        />

        <KpiCard
          label="Trade executions"
          value={formatQty(stats.totalTrades)}
          icon={<Briefcase className="w-4 h-4" />}
          subtext={
            <div className="flex items-center justify-between gap-2 mt-1">
              <span className="tabular-nums">
                {formatQty(stats.buyUnits + stats.sellUnits)} qty
              </span>
              <span className="tabular-nums text-[#475569]">
                {formatQty(stats.buyCount)} buy · {formatQty(stats.sellCount)} sell
              </span>
            </div>
          }
        />

        <KpiCard
          label="Active parties"
          value={formatQty(stats.totalClients)}
          icon={<Users className="w-4 h-4" />}
          subtext={
            <div className="flex items-center justify-between gap-2 mt-1">
              <span className="tabular-nums">
                {formatQty(stats.totalBrokers)} brokers
              </span>
              <Link href="/clients" className={linkClass}>
                <span>View parties</span>
                <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          }
        />

        <KpiCard
          label="Securities & rates"
          value={formatQty(stats.totalScripts)}
          icon={<Activity className="w-4 h-4" />}
          subtext={
            <div className="flex items-center justify-between gap-2 mt-1">
              <span className="tabular-nums">
                {formatQty(stats.closingRatesCount)} rates
              </span>
              <Link href="/closing-rates" className={linkClass}>
                <span>Manage rates</span>
                <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          }
        />
      </div>

      {/* 2. Traded Securities Leaderboard (fixed justify-start — B9) & Exchange Share */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <div className="lg:col-span-2 bg-white rounded-[12px] border border-[#E2E8F0] flex flex-col overflow-clip">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <div>
              <h2 className="text-[14px] font-semibold text-[#0F172A]">
                Traded securities leaderboard
              </h2>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                Turnover and lot volume aggregated across active trade orders
              </p>
            </div>
            <Link href="/reports/net-position" className={linkClass}>
              <span>Open position</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex-1 flex flex-col justify-start">
            {topScripts.length === 0 ? (
              <EmptyState
                compact
                icon={<FileSpreadsheet className="w-5 h-5" />}
                title="No traded securities logged"
                description="Import a trade file to visualize script turnover."
                action={
                  <Link href="/trades?import=true" className={linkClass}>
                    <span>Import trades</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                    <tr>
                      <th className="py-2 px-4 w-10">#</th>
                      <th className="py-2 px-3">Script</th>
                      <th className="py-2 px-3 text-right">Trades</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Turnover</th>
                      <th className="py-2 px-4 w-44">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {topScripts.map((script, idx) => {
                      const maxTurnover = topScripts[0]?.turnover || 1;
                      const barWidth = Math.max(
                        4,
                        Math.round((script.turnover / maxTurnover) * 100)
                      );
                      return (
                        <tr
                          key={script.shortName}
                          className="h-[44px] hover:bg-[#F8FAFC] transition-colors"
                        >
                          <td className="px-4 text-[12px] text-[#64748B] tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-3">
                            <div className="font-medium text-[#0F172A] leading-tight">
                              {script.fullName}
                            </div>
                            <div className="text-[11px] text-[#64748B] font-mono leading-tight mt-0.5">
                              {script.shortName} · {script.exchangeCode}
                            </div>
                          </td>
                          <td className="px-3 text-right text-[#475569] tabular-nums">
                            {formatQty(script.tradeCount)}
                          </td>
                          <td className="px-3 text-right text-[#475569] tabular-nums">
                            {formatQty(script.units)}
                          </td>
                          <td className="px-3 text-right font-medium text-[#0F172A] tabular-nums">
                            {formatMoney(script.turnover, script.currencyCode, { decimals: 0 })}
                          </td>
                          <td className="px-4">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#2358D5] rounded-full"
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                              <span className="text-[11.5px] text-[#475569] tabular-nums w-10 text-right">
                                {script.percentShare.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right: Exchange Share */}
        <div className="bg-white rounded-[12px] border border-[#E2E8F0] flex flex-col overflow-clip">
          <div className="px-4 py-3 border-b border-[#E2E8F0]">
            <h2 className="text-[14px] font-semibold text-[#0F172A]">
              Exchange share
            </h2>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Turnover distribution across exchanges
            </p>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-start gap-4">
            {exchangeDistribution.length === 0 ? (
              <EmptyState
                compact
                title="No exchange activity"
                description="Import trades to see exchange distribution."
              />
            ) : (
              <>
                <div className="w-full h-2 rounded-full bg-[#F1F5F9] flex overflow-hidden gap-0.5">
                  {exchangeDistribution.map((ex, i) => {
                    const colors = [
                      'bg-[#2358D5]',
                      'bg-[#4F7BE3]',
                      'bg-[#7FA0EC]',
                      'bg-[#94A3B8]',
                      'bg-[#CBD5E1]',
                    ];
                    return (
                      <div
                        key={ex.code}
                        title={`${ex.code}: ${ex.percentShare.toFixed(1)}%`}
                        className={cn('h-full', colors[i % colors.length])}
                        style={{ width: `${Math.max(4, ex.percentShare)}%` }}
                      />
                    );
                  })}
                </div>

                <div className="divide-y divide-[#E2E8F0]">
                  {exchangeDistribution.map((ex, idx) => {
                    const dotColors = [
                      'bg-[#2358D5]',
                      'bg-[#4F7BE3]',
                      'bg-[#7FA0EC]',
                      'bg-[#94A3B8]',
                      'bg-[#CBD5E1]',
                    ];
                    return (
                      <div
                        key={ex.code}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={cn(
                              'w-2 h-2 rounded-full shrink-0',
                              dotColors[idx % dotColors.length]
                            )}
                          />
                          <div className="min-w-0">
                            <span className="font-mono text-[12.5px] font-medium text-[#0F172A]">
                              {ex.code}
                            </span>
                            <span className="block text-[11.5px] text-[#64748B] tabular-nums">
                              {formatQty(ex.tradeCount)} trades
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-[13px] font-medium text-[#0F172A]">
                            {formatMoney(ex.turnover, stats.primaryCurrency, { decimals: 0 })}
                          </div>
                          <div className="text-[11.5px] text-[#64748B]">
                            {ex.percentShare.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. Recent Activity Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Recent Trades */}
        <div className="bg-white rounded-[12px] border border-[#E2E8F0] overflow-clip flex flex-col">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-[#475569]" />
              <h2 className="text-[14px] font-semibold text-[#0F172A]">
                Recent trades
              </h2>
            </div>
            <Link href="/trades" className={linkClass}>
              <span>All trades ({formatQty(stats.totalTrades)})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            {recentTrades.length === 0 ? (
              <EmptyState
                compact
                icon={<FileSpreadsheet className="w-5 h-5" />}
                title="No trades recorded"
                description="Import your broker trade file to view recent activity."
              />
            ) : (
              <table className="w-full text-left text-[12.5px] border-collapse">
                <thead className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                  <tr>
                    <th className="py-2 px-4">Date</th>
                    <th className="py-2 px-3">Script</th>
                    <th className="py-2 px-3">Party</th>
                    <th className="py-2 px-3">Side</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-4 text-right">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {recentTrades.map((t, idx) => {
                    const isBuy = t.transactionType?.toUpperCase() === 'BUY';
                    const currCode = t.script?.currency?.code || 'USD';
                    return (
                      <tr key={t.id ?? idx} className="h-[42px] hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 text-[#475569] tabular-nums whitespace-nowrap">
                          {formatDisplayDate(t.tradeDate)}
                        </td>
                        <td className="px-3">
                          <div className="font-medium text-[#0F172A] truncate max-w-[140px]">
                            {t.script?.shortName || '—'}
                          </div>
                          <div className="text-[11px] text-[#64748B] font-mono">
                            {t.exchange?.code || '—'}
                          </div>
                        </td>
                        <td className="px-3">
                          <div className="text-[#0F172A] truncate max-w-[140px]">
                            {t.account?.name || '—'}
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate max-w-[140px]">
                            {t.broker?.name || t.broker?.code || '—'}
                          </div>
                        </td>
                        <td className="px-3">
                          <Badge variant={isBuy ? 'buy' : 'sell'} uppercase>
                            {isBuy ? 'BUY' : 'SELL'}
                          </Badge>
                        </td>
                        <td className="px-3 text-right text-[#0F172A] tabular-nums">
                          {formatQty(Math.abs(Number(t.quantity) || 0))}
                        </td>
                        <td className="px-4 text-right font-medium text-[#0F172A] tabular-nums whitespace-nowrap">
                          {formatRate(t.rate, { currencyCode: currCode })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Recent Vouchers */}
        <div className="bg-white rounded-[12px] border border-[#E2E8F0] overflow-clip flex flex-col">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#475569]" />
              <h2 className="text-[14px] font-semibold text-[#0F172A]">
                Recent vouchers
              </h2>
            </div>
            <Link href="/vouchers" className={linkClass}>
              <span>All vouchers</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            {recentVouchers.length === 0 ? (
              <EmptyState
                compact
                icon={<Receipt className="w-5 h-5" />}
                title="No vouchers recorded"
                description="Post client payments, receipts, or journal vouchers."
              />
            ) : (
              <table className="w-full text-left text-[12.5px] border-collapse">
                <thead className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                  <tr>
                    <th className="py-2 px-4">Voucher</th>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Account</th>
                    <th className="py-2 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {recentVouchers.map((v, idx) => {
                    const line = v.lines?.[0];
                    const amount = line ? line.amount : 0;
                    const accountName = line?.account?.name ?? 'General Suspense';
                    return (
                      <tr key={v.id ?? idx} className="h-[42px] hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 font-mono font-medium text-[#0F172A] whitespace-nowrap">
                          {v.voucherNumber ?? `VCH-${100 + idx}`}
                        </td>
                        <td className="px-3 text-[#475569] tabular-nums whitespace-nowrap">
                          {formatDisplayDate(v.date)}
                        </td>
                        <td className="px-3">
                          <Badge variant="category" uppercase>
                            {v.type}
                          </Badge>
                        </td>
                        <td className="px-3 max-w-[180px] truncate text-[#0F172A]">
                          {accountName}
                        </td>
                        <td className="px-4 text-right font-medium text-[#0F172A] tabular-nums whitespace-nowrap">
                          {formatMoney(amount, stats.primaryCurrency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* 4. Quick Workflows */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Import trades',
            description: 'Bulk CSV or Excel trade mapping with validation checks',
            icon: FileSpreadsheet,
            href: '/trades?import=true',
          },
          {
            title: 'Daily closing rates',
            description: 'Upload settlement prices for mark-to-market valuation',
            icon: TrendingUp,
            href: '/closing-rates?import=true',
          },
          {
            title: 'Open position report',
            description: 'Live open exposures, quantities, and unrealized P&L',
            icon: PieChart,
            href: '/reports/net-position',
          },
          {
            title: 'Trial balance',
            description: 'Double-entry ledger check across all accounts',
            icon: Scale,
            href: '/trial-balance',
          },
        ].map((op) => {
          const Icon = op.icon;
          return (
            <Link
              key={op.href}
              href={op.href}
              className="group p-4 bg-white rounded-[12px] border border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-[#F8FAFC] transition-colors flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[13.5px] font-semibold text-[#0F172A] group-hover:text-[#2358D5] transition-colors">
                    {op.title}
                  </h3>
                  <p className="text-[12px] text-[#64748B] mt-0.5 leading-snug">
                    {op.description}
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-0.5 text-[12px] font-medium text-[#2358D5]">
                <span>Open</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
