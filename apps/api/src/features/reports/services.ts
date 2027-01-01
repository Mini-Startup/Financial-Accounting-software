import { prisma } from '../../database';
import {
  GroupByDimension,
  NetPositionItem,
  NetPositionGroup,
  NetPositionReportQuery,
  NetPositionReportResponse,
  SettlementAuditTrade,
  SettlementClientAuditGroup,
  SettlementDetailAuditQuery,
  SettlementDetailAuditResponse,
  SettlementSummaryReportQuery,
  SettlementSummaryReportResponse,
  SettlementSummaryClientRow,
  SettlementSummaryBrokerRow,
  SettlementSummaryReconciliation,
  TradeClassification,
  InvoiceReportQuery,
  InvoiceReportResponse,
  InvoiceEntityGroup,
  InvoiceScriptGroup,
  InvoiceTradeLeg,
} from './types';
import {
  formatDateToDDMMYY,
  parseDateBoundary,
  getEffectiveMarketLot,
  resolveMarketLotWithFallback,
  roundTo,
  determineBalanceType,
} from './utils';
import { deriveSecurityName } from '../settlement/utils';

/**
 * Ensures 'REPORTS:VIEW' and 'REPORTS:EXPORT' permissions exist in the permissions table.
 */
export async function ensureReportPermissions(): Promise<void> {
  try {
    await prisma.permission.upsert({
      where: { uq_feature_action: { feature: 'REPORTS', action: 'VIEW' } },
      update: {},
      create: {
        feature: 'REPORTS',
        action: 'VIEW',
        name: 'View Financial Reports',
        description: 'Access to Net Position, Settlement Audit, and Settlement Summary reports',
      },
    });

    await prisma.permission.upsert({
      where: { uq_feature_action: { feature: 'REPORTS', action: 'EXPORT' } },
      update: {},
      create: {
        feature: 'REPORTS',
        action: 'EXPORT',
        name: 'Export Financial Reports',
        description: 'Export reports as CSV spreadsheet or print accounting statements',
      },
    });
  } catch (err) {
    // Non-blocking: if table doesn't exist or concurrent write, continue
    console.warn('[ReportsService] Permission upsert notice:', (err as Error)?.message);
  }
}

export class ReportsService {
  /**
   * REPORT 1: Net Position Report (Open Positions)
   * Fetches unsettled trades (settlementId IS NULL) and aggregates exposure by Client, Broker, or Script.
   */
  static async getNetPosition(query: NetPositionReportQuery): Promise<NetPositionReportResponse> {
    const groupBy: GroupByDimension = query.groupBy || 'CLIENT';
    const asOfBoundary = parseDateBoundary(query.asOfDate, true) || new Date();
    const asOfStart = new Date(asOfBoundary);
    asOfStart.setUTCHours(0, 0, 0, 0);

    const whereClause: any = {
      settlementId: null,
      isDeleted: false,
      NOT: {
        AND: [
          { source: 'SYSTEM' },
          { tradeType: 'SETTLEMENT' },
        ],
      },
      tradeDate: { lte: asOfBoundary },
    };

    if (query.accountId) whereClause.accountId = query.accountId;
    if (query.brokerId) whereClause.brokerId = query.brokerId;
    if (query.scriptId) whereClause.scriptId = query.scriptId;

    // 1. Concurrently fetch unsettled trades (narrow select to minimize Neon transfer) and closing rates
    const [allTrades, closingRates] = await Promise.all([
      prisma.trade.findMany({
        where: whereClause,
        select: {
          id: true,
          accountId: true,
          brokerId: true,
          scriptId: true,
          exchangeId: true,
          tradeDate: true,
          securityName: true,
          expiry: true,
          callPut: true,
          strikePrice: true,
          transactionType: true,
          quantity: true,
          marketLot: true,
          rate: true,
          clientRate: true,
          brokerRate: true,
          account: { select: { id: true, code: true, name: true, openingBalance: true } },
          broker: { select: { id: true, code: true, name: true, openingBalance: true } },
          script: {
            select: {
              id: true,
              shortName: true,
              fullName: true,
              lotSize: true,
              currency: { select: { id: true, code: true, symbol: true } },
            },
          },
          exchange: { select: { id: true, code: true, name: true } },
        },
        orderBy: { tradeDate: 'asc' },
      }),
      prisma.closingRate.findMany({
        where: { rateDate: { gte: asOfStart }, isDeleted: false },
        select: {
          id: true,
          rateDate: true,
          rate: true,
          securityName: true,
          expiry: true,
          scriptId: true,
          exchangeId: true,
        },
        orderBy: { rateDate: 'asc' },
      }),
    ]);

    const parseExpiryTimestamp = (expiryStr?: string | null): number => {
      if (!expiryStr) return 0;
      const cleaned = expiryStr.trim().split(' ')[0];
      if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
        return new Date(cleaned).getTime() || 0;
      }
      const ddmmyy = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
      if (ddmmyy) {
        let y = parseInt(ddmmyy[3], 10);
        if (y < 100) y += 2000;
        return new Date(Date.UTC(y, parseInt(ddmmyy[2], 10) - 1, parseInt(ddmmyy[1], 10))).getTime() || 0;
      }
      const t = new Date(cleaned).getTime();
      return Number.isNaN(t) ? 0 : t;
    };

    // Collect available expiry dates before applying expiry filter (sorted descending)
    const availableExpiryMap = new Map<string, number>();
    for (const t of allTrades) {
      if (t.expiry) {
        const formatted = formatDateToDDMMYY(t.expiry);
        if (formatted && !availableExpiryMap.has(formatted)) {
          availableExpiryMap.set(formatted, parseExpiryTimestamp(t.expiry));
        }
      }
    }
    const availableExpiryDates = Array.from(availableExpiryMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([formatted]) => formatted);

    const normalizedExpiryFilter = query.expiry ? formatDateToDDMMYY(query.expiry) : '';
    const trades = normalizedExpiryFilter
      ? allTrades.filter((t) => formatDateToDDMMYY(t.expiry) === normalizedExpiryFilter)
      : allTrades;

    // Build fast lookup map for closing rates
    // Key priority: `${exchangeId}_${securityNameUpper}` -> `${securityNameUpper}`
    const closingRateMap = new Map<string, { rate: number; rateDate: Date }>();
    for (const cr of closingRates) {
      if (cr.securityName) {
        const secUpper = cr.securityName.trim().toUpperCase();
        const exKey = `${cr.exchangeId}_${secUpper}`;
        if (!closingRateMap.has(exKey)) {
          closingRateMap.set(exKey, { rate: cr.rate, rateDate: cr.rateDate });
        }
        if (!closingRateMap.has(secUpper)) {
          closingRateMap.set(secUpper, { rate: cr.rate, rateDate: cr.rateDate });
        }
      }
    }
    const closingRateDatesUsed = new Set<string>();

    // 2. Group trades according to selected dimension
    // GroupKey -> { id, code, name, category, trades }
    interface GroupContainer {
      id: string;
      code: string;
      name: string;
      category: GroupByDimension;
      trades: typeof trades;
    }

    const groupMap = new Map<string, GroupContainer>();

    for (const t of trades) {
      let groupKey = '';
      let id = '';
      let code = '';
      let name = '';

      if (groupBy === 'CLIENT') {
        groupKey = t.accountId;
        id = t.accountId;
        code = t.account?.code || 'N/A';
        name = t.account?.name || 'Unnamed Client';
      } else if (groupBy === 'BROKER') {
        groupKey = t.brokerId || 'DIRECT';
        id = t.brokerId || 'DIRECT';
        code = t.broker?.code || 'DIRECT';
        name = t.broker?.name || 'Direct / No Broker';
      } else {
        // SCRIPT
        groupKey = t.scriptId;
        id = t.scriptId;
        code = t.script?.shortName || 'N/A';
        name = t.script?.fullName || t.script?.shortName || 'Unnamed Script';
      }

      let grp = groupMap.get(groupKey);
      if (!grp) {
        grp = { id, code, name, category: groupBy, trades: [] };
        groupMap.set(groupKey, grp);
      }
      grp.trades.push(t);
    }

    const missingClosingRatesCount_placeholder = 0;
    let missingClosingRatesCount = missingClosingRatesCount_placeholder;
    const resultGroups: NetPositionGroup[] = [];
    const lotFallbackScripts = new Set<string>();

    // Pre-fetch pending ledger balances for all Client/Broker party groups up to asOfBoundary
    const partyLedgerMap = new Map<string, number>();
    if (groupBy === 'CLIENT' || groupBy === 'BROKER') {
      const partyIds = Array.from(groupMap.keys()).filter((id) => id && id !== 'DIRECT');
      if (partyIds.length > 0) {
        const ledgerSums = await prisma.ledger.groupBy({
          by: ['accountId'],
          where: {
            accountId: { in: partyIds },
            isDeleted: false,
            date: { lte: asOfBoundary },
          },
          _sum: { amount: true },
        });
        for (const row of ledgerSums) {
          partyLedgerMap.set(row.accountId, Number(row._sum.amount || 0));
        }
      }
    }

    // 3. For each group, aggregate positions
    for (const grp of Array.from(groupMap.values())) {
      const positionMap = new Map<string, typeof trades>();

      for (const t of grp.trades) {
        // When grouped by SCRIPT, separate rows by client and expiry so each client is a row
        const secKey = groupBy === 'SCRIPT'
          ? `${t.accountId}_${t.expiry || ''}_${t.securityName || t.script?.shortName || ''}`.trim()
          : (t.securityName || `${t.script?.shortName || 'SEC'}_${t.expiry || ''}`).trim();

        let posTrades = positionMap.get(secKey);
        if (!posTrades) {
          posTrades = [];
          positionMap.set(secKey, posTrades);
        }
        posTrades.push(t);
      }

      const positions: NetPositionItem[] = [];
      let grpBuyQty = 0;
      let grpSellQty = 0;
      let grpNetQty = 0;
      let grpTotalUnits = 0;
      let grpMarketValue = 0;
      let grpUnrealizedPnL = 0;

      for (const [secKeyStr, pTrades] of Array.from(positionMap.entries())) {
        const sampleTrade = pTrades[0];
        const script = sampleTrade.script;
        const exchange = sampleTrade.exchange;
        const sampleAccount = sampleTrade.account;
        const marketLot = getEffectiveMarketLot(sampleTrade.marketLot, script?.lotSize);

        let buyQty = 0;
        let buyValue = 0;
        let sellQty = 0;
        let sellValue = 0;

        for (const t of pTrades) {
          const { lot, usedDefaultOne } = resolveMarketLotWithFallback(t.marketLot, script?.lotSize);
          if (usedDefaultOne) {
            lotFallbackScripts.add(script?.shortName || script?.fullName || t.securityName || 'Unknown Script');
          }
          const effectiveRate = t.clientRate ?? t.rate;
          const units = Math.abs(t.quantity) * lot;
          const val = units * effectiveRate;

          if (t.transactionType === 'BUY') {
            buyQty += t.quantity;
            buyValue += val;
          } else {
            sellQty += t.quantity;
            sellValue += val;
          }
        }

        const netQty = roundTo(buyQty - sellQty, 2);
        const totalUnits = roundTo(Math.abs(netQty) * marketLot, 2);

        const buyAvgRate = buyQty * marketLot > 0 ? roundTo(buyValue / (buyQty * marketLot), 4) : 0;
        const sellAvgRate = sellQty * marketLot > 0 ? roundTo(sellValue / (sellQty * marketLot), 4) : 0;

        // Net Average Rate calculation: cost basis of remaining net position
        let netAvgRate = 0;
        if (netQty > 0) {
          const netCostBasis = buyValue - sellValue;
          netAvgRate = netCostBasis > 0 && totalUnits > 0
            ? roundTo(netCostBasis / totalUnits, 4)
            : buyAvgRate;
        } else if (netQty < 0) {
          const netCostBasis = sellValue - buyValue;
          netAvgRate = netCostBasis > 0 && totalUnits > 0
            ? roundTo(netCostBasis / totalUnits, 4)
            : sellAvgRate;
        }

        // Closing Rate lookup based on canonical security name
        const rawSecName = (sampleTrade.securityName || `${script?.shortName || 'SEC'}_${sampleTrade.expiry || ''}`).trim();
        const secUpper = rawSecName.toUpperCase();
        const exKey = `${sampleTrade.exchangeId}_${secUpper}`;
        const matchedRate = closingRateMap.get(exKey) || closingRateMap.get(secUpper) || null;
        let closingRate: number | null = matchedRate ? matchedRate.rate : null;
        if (matchedRate) {
          const formattedRateDate = formatDateToDDMMYY(matchedRate.rateDate);
          if (formattedRateDate) closingRateDatesUsed.add(formattedRateDate);
        }

        const isMissingRate = closingRate === null || closingRate === undefined;
        if (isMissingRate && netQty !== 0) {
          missingClosingRatesCount++;
        }

        // Market Value (Exposure) & Total Profit/Loss
        // - Flat positions (netQty === 0) contribute 0 to Exposure/+Expo/-Expo,
        //   but still realize Profit/Loss = sellValue - buyValue!
        // - Open positions with closing rate use universal P&L: (sellValue - buyValue) + (netQty * marketLot * closingRate).
        let marketValue = 0;
        let unrealizedPnL = 0;

        if (netQty === 0) {
          marketValue = 0;
          unrealizedPnL = roundTo(sellValue - buyValue, 2);
        } else if (!isMissingRate && closingRate !== null) {
          marketValue = roundTo(totalUnits * closingRate, 2);
          unrealizedPnL = roundTo(sellValue - buyValue + netQty * marketLot * closingRate, 2);
        }

        const mtmDiff = closingRate !== null ? roundTo(closingRate - netAvgRate, 4) : 0;

        positions.push({
          securityName: rawSecName,
          scriptId: sampleTrade.scriptId,
          scriptShortName: script?.shortName || '',
          scriptFullName: script?.fullName || script?.shortName || '',
          exchangeId: sampleTrade.exchangeId,
          exchangeCode: exchange?.name || exchange?.code || '',
          currencyCode: script?.currency?.code || 'USD',
          currencySymbol: script?.currency?.symbol || '$',
          expiry: sampleTrade.expiry || null,
          expiryFormatted: formatDateToDDMMYY(sampleTrade.expiry),
          marketLot,
          lotSize: script?.lotSize || marketLot,
          netLot: netQty,
          buyQty: roundTo(buyQty, 2),
          buyAvgRate,
          sellQty: roundTo(sellQty, 2),
          sellAvgRate,
          netQty,
          totalUnits,
          netAvgRate,
          closingRate: isMissingRate ? null : roundTo(closingRate!, 4),
          mtmDiff,
          marketValue,
          unrealizedPnL,
          isMissingRate,
          clientId: sampleTrade.accountId,
          clientCode: sampleAccount?.code || 'N/A',
          clientName: sampleAccount?.name || 'Unnamed Client',
        });

        grpBuyQty += buyQty;
        grpSellQty += sellQty;
        grpNetQty += netQty;
        grpTotalUnits += totalUnits;
        grpMarketValue += marketValue;
        grpUnrealizedPnL += unrealizedPnL;
      }

      // Sort positions:
      // - For SCRIPT: ONLY descending by expiry date so all same-expiry rows stay adjacent.
      // - For CLIENT / BROKER: primary script name ascending, then expiry descending.
      positions.sort((a, b) => {
        if (grp.category === 'SCRIPT') {
          return parseExpiryTimestamp(b.expiry) - parseExpiryTimestamp(a.expiry);
        }
        const scriptCmp = (a.scriptFullName || a.scriptShortName || a.securityName || '').localeCompare(
          b.scriptFullName || b.scriptShortName || b.securityName || '',
          undefined,
          { sensitivity: 'base', numeric: true }
        );
        if (scriptCmp !== 0) return scriptCmp;
        return parseExpiryTimestamp(b.expiry) - parseExpiryTimestamp(a.expiry);
      });

      // Compute financial summary:
      // +Expo = sum(marketValue) where netQty > 0; -Expo = sum(marketValue) where netQty < 0;
      // netQty === 0 contributes 0 to Expo. Exposure = +Expo + -Expo.
      const partyAccount = grp.category === 'BROKER' ? grp.trades[0]?.broker : grp.trades[0]?.account;
      const baseOpeningBal = Number(partyAccount?.openingBalance || 0);
      const ledgerNet = grp.category === 'SCRIPT' ? 0 : (partyLedgerMap.get(grp.id) ?? 0);
      const accountBal = grp.category === 'SCRIPT' ? 0 : roundTo(baseOpeningBal + ledgerNet, 2);

      const positiveExposure = positions
        .filter((p) => p.netQty > 0)
        .reduce((sum, p) => sum + p.marketValue, 0);
      const negativeExposure = positions
        .filter((p) => p.netQty < 0)
        .reduce((sum, p) => sum + p.marketValue, 0);
      const totalExposure = positiveExposure + negativeExposure;

      const groupLotSize = grp.category === 'SCRIPT' ? (grp.trades[0]?.script?.lotSize || 1) : undefined;

      resultGroups.push({
        id: grp.id,
        code: grp.code,
        name: grp.name,
        category: grp.category,
        lotSize: groupLotSize,
        totals: {
          buyQty: roundTo(grpBuyQty, 2),
          sellQty: roundTo(grpSellQty, 2),
          netQty: roundTo(grpNetQty, 2),
          netLot: roundTo(grpNetQty, 2),
          totalUnits: roundTo(grpTotalUnits, 2),
          marketValue: roundTo(totalExposure, 2),
          unrealizedPnL: roundTo(grpUnrealizedPnL, 2),
        },
        positions,
        financialSummary: {
          exposure: roundTo(totalExposure, 2),
          positiveExposure: roundTo(positiveExposure, 2),
          negativeExposure: roundTo(negativeExposure, 2),
          netQ: roundTo(grpNetQty, 2),
          totalMtm: roundTo(grpUnrealizedPnL, 2),
          totalMargin: 0,
          accountBalance: accountBal,
          outstanding: grp.category === 'SCRIPT'
            ? roundTo(grpUnrealizedPnL, 2)
            : roundTo(accountBal + grpUnrealizedPnL, 2),
        },
      });
    }

    // Sort groups alphabetically by name then code
    resultGroups.sort(
      (a, b) =>
        (a.name || a.code || '').localeCompare(b.name || b.code || '', undefined, {
          sensitivity: 'base',
          numeric: true,
        }) || (a.code || '').localeCompare(b.code || '', undefined, { sensitivity: 'base', numeric: true })
    );

    // Summary calculation across all groups
    let totalOpenContracts = 0;
    let totalLongContracts = 0;
    let totalShortContracts = 0;
    let totalNotionalMarketValue = 0;
    let totalUnrealizedPnL = 0;

    for (const g of resultGroups) {
      for (const p of g.positions) {
        totalOpenContracts += Math.abs(p.netQty);
        if (p.netQty > 0) totalLongContracts += p.netQty;
        if (p.netQty < 0) totalShortContracts += Math.abs(p.netQty);
        totalNotionalMarketValue += p.marketValue;
        totalUnrealizedPnL += p.unrealizedPnL;
      }
    }

    let openTradesMinDate: string | null = null;
    let openTradesMaxDate: string | null = null;
    if (trades.length === 0) {
      const agg = await prisma.trade.aggregate({
        _min: { tradeDate: true },
        _max: { tradeDate: true },
        where: {
          settlementId: null,
          isDeleted: false,
          NOT: {
            AND: [
              { source: 'SYSTEM' },
              { tradeType: 'SETTLEMENT' },
            ],
          },
        },
      });
      if (agg._min.tradeDate) openTradesMinDate = formatDateToDDMMYY(agg._min.tradeDate);
      if (agg._max.tradeDate) openTradesMaxDate = formatDateToDDMMYY(agg._max.tradeDate);
    }

    const availableClosingRateDates = Array.from(
      new Set(closingRates.map((cr) => formatDateToDDMMYY(cr.rateDate)).filter(Boolean))
    );

    return {
      asOfDate: formatDateToDDMMYY(asOfBoundary),
      groupBy,
      summary: {
        totalOpenTrades: trades.length,
        totalOpenContracts: roundTo(totalOpenContracts, 2),
        totalLongContracts: roundTo(totalLongContracts, 2),
        totalShortContracts: roundTo(totalShortContracts, 2),
        totalNotionalMarketValue: roundTo(totalNotionalMarketValue, 2),
        totalUnrealizedPnL: roundTo(totalUnrealizedPnL, 2),
        missingClosingRatesCount,
      },
      groups: resultGroups,
      lotFallbackScripts: Array.from(lotFallbackScripts),
      closingRateDatesUsed: Array.from(closingRateDatesUsed),
      availableClosingRateDates,
      availableExpiryDates,
      openTradesMinDate,
      openTradesMaxDate,
    };
  }

  /**
   * REPORT 3: Final Settlement Summary Report (Financial Clearing Sheet)
   * Calculates Client net clearing, Broker net clearing, and double-entry equilibrium check.
   */
  static async getSettlementSummary(
    query: SettlementSummaryReportQuery
  ): Promise<SettlementSummaryReportResponse> {
    let settlement: any = null;
    const whereClause: any = {
      isDeleted: false,
    };

    if (query.settlementId && query.settlementId !== 'LIVE') {
      settlement = await prisma.settlement.findFirst({
        where: { id: query.settlementId, isDeleted: false },
      });
      if (settlement) {
        whereClause.settlementId = settlement.id;
      } else {
        whereClause.id = '__NO_SETTLEMENT__';
      }
    } else if (query.settlementId === 'LIVE') {
      whereClause.settlementId = null;
      whereClause.tradeType = { not: 'SETTLEMENT' };
      if (query.fromDate || query.toDate) {
        const fromBoundary = parseDateBoundary(query.fromDate, false);
        const toBoundary = parseDateBoundary(query.toDate, true);
        whereClause.tradeDate = {};
        if (fromBoundary) whereClause.tradeDate.gte = fromBoundary;
        if (toBoundary) whereClause.tradeDate.lte = toBoundary;
      }
    } else if (query.fromDate || query.toDate) {
      const fromBoundary = parseDateBoundary(query.fromDate, false);
      const toBoundary = parseDateBoundary(query.toDate, true);
      whereClause.tradeDate = {};
      if (fromBoundary) whereClause.tradeDate.gte = fromBoundary;
      if (toBoundary) whereClause.tradeDate.lte = toBoundary;
    } else {
      // Only show already-settled trades (most recent non-deleted settlement); never open or deleted settlements
      settlement = await prisma.settlement.findFirst({
        where: { isDeleted: false },
        orderBy: [{ toDate: 'desc' }, { createdAt: 'desc' }],
      });
      if (settlement) {
        whereClause.settlementId = settlement.id;
      } else {
        whereClause.id = '__NO_SETTLEMENT__';
      }
    }

    // Parallel fetch: Trades and Ledger Entries for ledger cross-check
    const [trades, ledgerEntries] = await Promise.all([
      prisma.trade.findMany({
        where: whereClause,
        include: {
          account: true,
          broker: true,
          script: true,
        },
      }),
      settlement?.id
        ? prisma.ledger.findMany({
            where: { settlementId: settlement.id, isDeleted: false },
          })
        : Promise.resolve([]),
    ]);

    // Fast map of ledger entries by accountId
    const ledgerMap = new Map<string, number>();
    for (const le of ledgerEntries) {
      ledgerMap.set(le.accountId, le.amount);
    }

    // ─── 1. Client Clearing Aggregations ────────────────────────────────────
    interface ClientAccumulator {
      accountId: string;
      accountCode: string;
      accountName: string;
      buyQty: number;
      sellQty: number;
      buyValue: number;
      sellValue: number;
      brokerage: number;
    }

    const clientAcc = new Map<string, ClientAccumulator>();

    // ─── 2. Broker Clearing Aggregations ────────────────────────────────────
    interface BrokerAccumulator {
      brokerId: string;
      brokerCode: string;
      brokerName: string;
      buyQty: number;
      sellQty: number;
      buyValue: number;
      sellValue: number;
      charges: number;
    }

    const brokerAcc = new Map<string, BrokerAccumulator>();
    const lotFallbackScripts = new Set<string>();

    for (const t of trades) {
      const { lot, usedDefaultOne } = resolveMarketLotWithFallback(t.marketLot, t.script?.lotSize);
      if (usedDefaultOne) {
        lotFallbackScripts.add(t.script?.shortName || t.script?.fullName || t.securityName || 'Unknown Script');
      }
      const units = Math.abs(t.quantity) * lot;

      const clientRate = t.clientRate ?? t.rate;
      const brokerRate = t.brokerRate ?? t.rate;

      const clientVal = roundTo(units * clientRate, 2);
      const brokerVal = roundTo(units * brokerRate, 2);

      const clientBrok = t.clientBrokerage ?? 0;
      const brokerBrok = t.brokerBrokerage ?? 0;

      // Accumulate for Client
      let ca = clientAcc.get(t.accountId);
      if (!ca) {
        ca = {
          accountId: t.accountId,
          accountCode: t.account?.code || 'N/A',
          accountName: t.account?.name || 'Unnamed Client',
          buyQty: 0,
          sellQty: 0,
          buyValue: 0,
          sellValue: 0,
          brokerage: 0,
        };
        clientAcc.set(t.accountId, ca);
      }

      if (t.transactionType === 'BUY') {
        ca.buyQty += t.quantity;
        ca.buyValue += clientVal;
      } else {
        ca.sellQty += t.quantity;
        ca.sellValue += clientVal;
      }
      ca.brokerage += clientBrok;

      // Accumulate for Broker (if trade has an assigned broker)
      if (t.brokerId) {
        let ba = brokerAcc.get(t.brokerId);
        if (!ba) {
          ba = {
            brokerId: t.brokerId,
            brokerCode: t.broker?.code || 'N/A',
            brokerName: t.broker?.name || 'Unnamed Broker',
            buyQty: 0,
            sellQty: 0,
            buyValue: 0,
            sellValue: 0,
            charges: 0,
          };
          brokerAcc.set(t.brokerId, ba);
        }

        if (t.transactionType === 'BUY') {
          ba.buyQty += t.quantity;
          ba.buyValue += brokerVal;
        } else {
          ba.sellQty += t.quantity;
          ba.sellValue += brokerVal;
        }
        ba.charges += brokerBrok;
      }
    }

    // Process Client Summary Rows
    let clientTotalBuyVal = 0;
    let clientTotalSellVal = 0;
    let clientGrossTradingPnL = 0;
    let clientTotalBrokerage = 0;
    let clientNetReceivable = 0; // Dr total
    let clientNetPayable = 0;    // Cr total
    let clientNetTotal = 0;

    const clientRows: SettlementSummaryClientRow[] = [];

    for (const ca of Array.from(clientAcc.values())) {
      const grossPnL = roundTo(ca.sellValue - ca.buyValue, 2);
      const brokerage = roundTo(ca.brokerage, 2);
      const netAmount = roundTo(grossPnL - brokerage, 2);
      const type = determineBalanceType(netAmount);

      clientTotalBuyVal += ca.buyValue;
      clientTotalSellVal += ca.sellValue;
      clientGrossTradingPnL += grossPnL;
      clientTotalBrokerage += brokerage;
      clientNetTotal += netAmount;

      if (netAmount > 0.005) {
        clientNetPayable += netAmount;
      } else if (netAmount < -0.005) {
        clientNetReceivable += Math.abs(netAmount);
      }

      // Ledger status verification
      let ledgerStatus: 'POSTED' | 'UNPOSTED' | 'DISCREPANCY' = 'UNPOSTED';
      let ledgerAmount: number | undefined;

      if (ledgerMap.has(ca.accountId)) {
        ledgerAmount = ledgerMap.get(ca.accountId)!;
        if (Math.abs(netAmount - ledgerAmount) < 0.01) {
          ledgerStatus = 'POSTED';
        } else {
          ledgerStatus = 'DISCREPANCY';
        }
      }

      clientRows.push({
        accountId: ca.accountId,
        accountCode: ca.accountCode,
        accountName: ca.accountName,
        buyQty: roundTo(ca.buyQty, 2),
        sellQty: roundTo(ca.sellQty, 2),
        buyValue: roundTo(ca.buyValue, 2),
        sellValue: roundTo(ca.sellValue, 2),
        grossPnL,
        brokerage,
        netAmount,
        type,
        ledgerStatus,
        ledgerAmount,
      });
    }

    clientRows.sort(
      (a, b) =>
        a.accountName.localeCompare(b.accountName, undefined, { sensitivity: 'base', numeric: true }) ||
        a.accountCode.localeCompare(b.accountCode, undefined, { sensitivity: 'base', numeric: true })
    );

    // Process Broker Summary Rows
    let brokerTotalBuyVal = 0;
    let brokerTotalSellVal = 0;
    let brokerTotalNetTrading = 0;
    let brokerTotalCharges = 0;
    let brokerNetPayable = 0;
    let brokerNetReceivable = 0;
    let brokerNetTotal = 0;

    const brokerRows: SettlementSummaryBrokerRow[] = [];

    for (const ba of Array.from(brokerAcc.values())) {
      // Exchange clearing position: BUY is positive (Firm owes broker), SELL is negative
      const netTradingAmount = roundTo(ba.buyValue - ba.sellValue, 2);
      const charges = roundTo(ba.charges, 2);
      const netAmount = roundTo(netTradingAmount - charges, 2);
      const type = determineBalanceType(netAmount);

      brokerTotalBuyVal += ba.buyValue;
      brokerTotalSellVal += ba.sellValue;
      brokerTotalNetTrading += netTradingAmount;
      brokerTotalCharges += charges;
      brokerNetTotal += netAmount;

      if (netAmount > 0.005) {
        brokerNetPayable += netAmount;
      } else if (netAmount < -0.005) {
        brokerNetReceivable += Math.abs(netAmount);
      }

      let ledgerStatus: 'POSTED' | 'UNPOSTED' | 'DISCREPANCY' = 'UNPOSTED';
      let ledgerAmount: number | undefined;

      if (ledgerMap.has(ba.brokerId)) {
        ledgerAmount = ledgerMap.get(ba.brokerId)!;
        if (Math.abs(netAmount - ledgerAmount) < 0.01) {
          ledgerStatus = 'POSTED';
        } else {
          ledgerStatus = 'DISCREPANCY';
        }
      }

      brokerRows.push({
        brokerId: ba.brokerId,
        brokerCode: ba.brokerCode,
        brokerName: ba.brokerName,
        buyQty: roundTo(ba.buyQty, 2),
        sellQty: roundTo(ba.sellQty, 2),
        buyValue: roundTo(ba.buyValue, 2),
        sellValue: roundTo(ba.sellValue, 2),
        netTradingAmount,
        charges,
        netAmount,
        type,
        ledgerStatus,
        ledgerAmount,
      });
    }

    brokerRows.sort(
      (a, b) =>
        a.brokerName.localeCompare(b.brokerName, undefined, { sensitivity: 'base', numeric: true }) ||
        a.brokerCode.localeCompare(b.brokerCode, undefined, { sensitivity: 'base', numeric: true })
    );

    // Determine all party IDs for cumulative Option A ledger balance (strictly BEFORE settlement.fromDate)
    const partyIdSet = new Set<string>();
    const openingBalMap = new Map<string, number>();
    for (const t of trades) {
      if (t.accountId) {
        partyIdSet.add(t.accountId);
        openingBalMap.set(t.accountId, t.account?.openingBalance ?? 0);
      }
      if (t.brokerId) {
        partyIdSet.add(t.brokerId);
        openingBalMap.set(t.brokerId, t.broker?.openingBalance ?? 0);
      }
    }
    const priorLedgerMap = new Map<string, number>();
    if (partyIdSet.size > 0 && settlement?.fromDate) {
      const priorAgg = await prisma.ledger.groupBy({
        by: ['accountId'],
        where: {
          accountId: { in: Array.from(partyIdSet) },
          isDeleted: false,
          date: { lt: settlement.fromDate },
          ...(settlement.id ? { OR: [{ settlementId: null }, { settlementId: { not: settlement.id } }] } : {}),
        },
        _sum: { amount: true },
      });
      priorAgg.forEach((row) => priorLedgerMap.set(row.accountId, row._sum.amount ?? 0));
    }
    const getPriorBalance = (accId: string) =>
      roundTo((openingBalMap.get(accId) ?? 0) + (priorLedgerMap.get(accId) ?? 0), 2);

    // Attach Option A ledgerBalance & finalAmount to each client & broker row
    const clientRowsWithBal = clientRows.map((r) => {
      const lb = getPriorBalance(r.accountId);
      const finalAmt = roundTo(lb + r.netAmount, 2);
      return { ...r, ledgerBalance: lb, finalAmount: finalAmt };
    });
    const brokerRowsWithBal = brokerRows.map((r) => {
      const lb = getPriorBalance(r.brokerId);
      const finalAmt = roundTo(lb + r.netAmount, 2);
      return { ...r, ledgerBalance: lb, finalAmount: finalAmt };
    });

    // Firm Brokerage Margin = Client Brokerage Collected - Broker Charges Paid
    const firmBrokerageSpread = roundTo(clientTotalBrokerage - brokerTotalCharges, 2);

    // Firm Trading Margin = Spread between Client execution prices and Broker clearing prices
    const firmTradingMargin = roundTo(-(clientGrossTradingPnL + brokerTotalNetTrading), 2);

    // ZZZ (Brokerage Account) = difference between final Client Net and final Broker Net (including brokerage)
    // Keeping existing broker row formula unchanged; guarantees exact double-entry equilibrium (0.00).
    const firmNetRealizedProfit = roundTo(-(clientNetTotal + brokerNetTotal), 2);

    // Double-entry equilibrium check across signed settlement nets
    const imbalanceDelta = roundTo(clientNetTotal + brokerNetTotal + firmNetRealizedProfit, 2);
    const isBalanced = Math.abs(imbalanceDelta) < 0.01;

    const fromDateStr = settlement?.fromDate
      ? formatDateToDDMMYY(settlement.fromDate)
      : query.fromDate
      ? formatDateToDDMMYY(query.fromDate)
      : formatDateToDDMMYY(new Date());

    const toDateStr = settlement?.toDate
      ? formatDateToDDMMYY(settlement.toDate)
      : query.toDate
      ? formatDateToDDMMYY(query.toDate)
      : formatDateToDDMMYY(new Date());

    const brokerageAccountRow = {
      code: 'ZZZ',
      name: 'Brokerage Account',
      netAmount: firmNetRealizedProfit,
      debit: firmNetRealizedProfit < -0.005 ? Math.abs(firmNetRealizedProfit) : 0,
      credit: firmNetRealizedProfit > 0.005 ? firmNetRealizedProfit : 0,
    };

    return {
      settlement: {
        id: settlement?.id || null,
        name: settlement?.name || (query.settlementId === 'LIVE' ? 'Live Unsettled Cycle' : 'Settlement Period'),
        fromDate: fromDateStr,
        toDate: toDateStr,
        isSettled: Boolean(settlement),
      },
      clientSummary: {
        totals: {
          totalBuyValue: roundTo(clientTotalBuyVal, 2),
          totalSellValue: roundTo(clientTotalSellVal, 2),
          grossTradingPnL: roundTo(clientGrossTradingPnL, 2),
          totalBrokerage: roundTo(clientTotalBrokerage, 2),
          netReceivable: roundTo(clientNetReceivable, 2),
          netPayable: roundTo(clientNetPayable, 2),
          netSettlementAmount: roundTo(clientNetTotal, 2),
          totalLedgerBalance: roundTo(clientRowsWithBal.reduce((s, r) => s + r.ledgerBalance, 0), 2),
          totalFinalAmount: roundTo(clientRowsWithBal.reduce((s, r) => s + r.finalAmount, 0), 2),
        },
        rows: clientRowsWithBal,
      },
      brokerSummary: {
        totals: {
          totalBuyValue: roundTo(brokerTotalBuyVal, 2),
          totalSellValue: roundTo(brokerTotalSellVal, 2),
          netTradingAmount: roundTo(brokerTotalNetTrading, 2),
          totalCharges: roundTo(brokerTotalCharges, 2),
          netPayable: roundTo(brokerNetPayable, 2),
          netReceivable: roundTo(brokerNetReceivable, 2),
          netSettlementAmount: roundTo(brokerNetTotal, 2),
          totalLedgerBalance: roundTo(brokerRowsWithBal.reduce((s, r) => s + r.ledgerBalance, 0), 2),
          totalFinalAmount: roundTo(brokerRowsWithBal.reduce((s, r) => s + r.finalAmount, 0), 2),
        },
        rows: brokerRowsWithBal,
      },
      brokerageAccountRow,
      reconciliation: {
        totalClientNet: roundTo(clientNetTotal, 2),
        totalBrokerNet: roundTo(brokerNetTotal, 2),
        firmBrokerageSpread,
        firmTradingMargin,
        firmNetRealizedProfit,
        imbalanceDelta,
        isBalanced,
      },
      lotFallbackScripts: Array.from(lotFallbackScripts),
    } as any;
  }

  /**
   * REPORT 4: Invoice Report (Futures Bill)
   * Bilateral settlement invoice strictly for settled trades (Net = 0 per security).
   * Grouped by Entity (Client or Broker) and sub-grouped by Script (Security Name).
   */
  static async getInvoice(query: InvoiceReportQuery): Promise<InvoiceReportResponse> {
    const entityType: 'CLIENT' | 'BROKER' = query.entityType === 'BROKER' ? 'BROKER' : 'CLIENT';

    // 1. Resolve Target Settlement (now supports 'ALL' across all non-deleted settlements!)
    const isAllSettlements = query.settlementId === 'ALL';
    let settlement: any = null;
    if (isAllSettlements) {
      settlement = null;
    } else if (query.settlementId && query.settlementId !== 'LATEST' && query.settlementId !== 'LIVE') {
      settlement = await prisma.settlement.findFirst({
        where: { id: query.settlementId, isDeleted: false },
      });
    } else if (query.settlementId === 'LIVE') {
      settlement = null;
    } else {
      // Latest completed non-deleted settlement by default (with createdAt tiebreaker)
      settlement = await prisma.settlement.findFirst({
        where: { isDeleted: false },
        orderBy: [{ toDate: 'desc' }, { createdAt: 'desc' }],
      });
    }

    // Determine query date range or settlement ID
    const whereClause: any = {
      isDeleted: false,
    };

    if (isAllSettlements) {
      whereClause.settlementId = { not: null };
    } else if (settlement) {
      whereClause.settlementId = settlement.id;
    } else if (query.fromDate && query.toDate) {
      const start = new Date(query.fromDate);
      start.setUTCHours(0, 0, 0, 0);
      const end = new Date(query.toDate);
      end.setUTCHours(23, 59, 59, 999);
      whereClause.tradeDate = { gte: start, lte: end };
      whereClause.settlementId = null;
    } else {
      whereClause.settlementId = null; // Live
      whereClause.tradeType = { not: 'SETTLEMENT' };
    }

    // Filter by specific entity if requested
    if (query.entityId && query.entityId !== 'ALL') {
      if (entityType === 'CLIENT') {
        whereClause.accountId = query.entityId;
      } else {
        whereClause.brokerId = query.entityId;
      }
    } else {
      if (entityType === 'BROKER') {
        whereClause.brokerId = { not: null };
      }
    }

    // Fetch trades (include settlement so ALL settlements groups cleanly per cycle)
    const trades = await prisma.trade.findMany({
      where: whereClause,
      include: {
        account: true,
        broker: true,
        script: { include: { currency: true } },
        exchange: true,
        settlement: true,
      },
      orderBy: [
        { tradeDate: 'asc' },
        { createdAt: 'asc' },
      ],
    });

    // 2. Group trades by Entity (and by Settlement when viewing ALL settlements)
    const entityTradesMap = new Map<string, {
      entityId: string;
      entityCode: string;
      entityName: string;
      settlementId: string | null;
      settlementName: string;
      settlementFromDate: string;
      settlementToDate: string;
      settlementSortTime: number;
      trades: typeof trades;
    }>();

    const defaultSettlementName = isAllSettlements
      ? 'All Settlements'
      : settlement?.name || (whereClause.settlementId ? 'Settlement' : 'Live Cycle');
    const defaultSettlementFromDate = settlement?.fromDate
      ? formatDateToDDMMYY(settlement.fromDate)
      : query.fromDate
      ? formatDateToDDMMYY(query.fromDate)
      : formatDateToDDMMYY(new Date());
    const defaultSettlementToDate = settlement?.toDate
      ? formatDateToDDMMYY(settlement.toDate)
      : query.toDate
      ? formatDateToDDMMYY(query.toDate)
      : formatDateToDDMMYY(new Date());

    for (const trade of trades) {
      const entityId = entityType === 'CLIENT' ? trade.accountId : trade.brokerId;
      if (!entityId) continue;

      const entityCode = entityType === 'CLIENT' ? trade.account.code : (trade.broker?.code || 'UNKNOWN');
      const entityName = entityType === 'CLIENT' ? trade.account.name : (trade.broker?.name || 'Unknown Broker');

      const tradeSettlement = isAllSettlements ? trade.settlement : settlement;
      const groupSettlementId = isAllSettlements ? (trade.settlementId || 'LIVE') : (settlement?.id || null);
      const mapKey = isAllSettlements ? `${entityId}::${groupSettlementId}` : entityId;

      if (!entityTradesMap.has(mapKey)) {
        entityTradesMap.set(mapKey, {
          entityId,
          entityCode,
          entityName,
          settlementId: groupSettlementId,
          settlementName: tradeSettlement?.name || defaultSettlementName,
          settlementFromDate: tradeSettlement?.fromDate
            ? formatDateToDDMMYY(tradeSettlement.fromDate)
            : defaultSettlementFromDate,
          settlementToDate: tradeSettlement?.toDate
            ? formatDateToDDMMYY(tradeSettlement.toDate)
            : defaultSettlementToDate,
          settlementSortTime: tradeSettlement?.toDate ? new Date(tradeSettlement.toDate).getTime() : 0,
          trades: [],
        });
      }
      entityTradesMap.get(mapKey)!.trades.push(trade);
    }

    // 3. For each (entity, settlement) group, group trades by Security Name
    const invoiceEntities: (InvoiceEntityGroup & { _sortTime?: number })[] = [];
    const lotFallbackScripts = new Set<string>();

    const settlementName = defaultSettlementName;
    const settlementFromDate = defaultSettlementFromDate;
    const settlementToDate = defaultSettlementToDate;

    for (const entity of Array.from(entityTradesMap.values())) {
      // Group by Security Name
      const securityMap = new Map<string, typeof trades>();

      for (const t of entity.trades) {
        const secName = deriveSecurityName(
          t.securityName,
          t.script.shortName,
          t.script.fullName,
          t.expiry,
          t.callPut,
          t.strikePrice
        );
        if (!securityMap.has(secName)) {
          securityMap.set(secName, []);
        }
        securityMap.get(secName)!.push(t);
      }

      const scriptGroups: InvoiceScriptGroup[] = [];
      let entityTotalBuyQty = 0;
      let entityTotalSellQty = 0;
      let entityTotalBuyAmount = 0;
      let entityTotalSellAmount = 0;
      let entityTotalBrokerage = 0;
      let entityTotalNetAmount = 0;

      for (const [secName, secTrades] of Array.from(securityMap.entries())) {
        let secBuyQty = 0;
        let secSellQty = 0;
        let secBuyAmount = 0;
        let secSellAmount = 0;
        let secBrokerage = 0;
        const tradeLegs: InvoiceTradeLeg[] = [];

        for (const t of secTrades) {
          const isBuy = t.transactionType === 'BUY';
          const qty = t.quantity;
          const { lot: marketLot, usedDefaultOne } = resolveMarketLotWithFallback(t.marketLot, t.script?.lotSize);
          if (usedDefaultOne) {
            lotFallbackScripts.add(t.script?.shortName || t.script?.fullName || secName || 'Unknown Script');
          }
          // Display & aggregate final quantity = trade quantity * market lot
          const finalQty = roundTo(qty * marketLot, 4);
          const rate = entityType === 'CLIENT' ? (t.clientRate ?? t.rate) : (t.brokerRate ?? t.rate);
          const grossAmt = roundTo(finalQty * rate, 4);
          const brokerage = roundTo(
            entityType === 'CLIENT' ? (t.clientBrokerage ?? 0) : (t.brokerBrokerage ?? 0),
            4
          );
          // CLIENT: clientRate already has clientBrokerage baked in (BUY: rate + perUnit, SELL: rate - perUnit),
          // so do NOT double-add it to tradeAmt.
          // BROKER: brokerRate is the clean exchange rate, so apply brokerBrokerage from the file:
          // BUY -> +(grossAmt + brokerage), SELL -> -(grossAmt + brokerage) (magnitude always increases).
          const tradeAmt =
            entityType === 'BROKER'
              ? roundTo(isBuy ? grossAmt + brokerage : -(grossAmt + brokerage), 4)
              : roundTo(isBuy ? grossAmt : -grossAmt, 4);
          secBrokerage += brokerage;

          if (isBuy) {
            secBuyQty += finalQty;
            secBuyAmount += grossAmt;
          } else {
            secSellQty += finalQty;
            secSellAmount += grossAmt;
          }

          // Trade classification flag
          let flag: 'B' | 'C' | '' = '';
          if (t.tradeType === 'BACK_FORWARD') flag = 'B';
          else if (t.tradeType === 'CARRY_FORWARD') flag = 'C';

          tradeLegs.push({
            id: t.id,
            exchangeCode: t.exchange.code,
            expiryFormatted: formatDateToDDMMYY(t.expiry) || t.expiry || '',
            scripName: t.script.shortName,
            securityName: secName,
            tradeDateFormatted: formatDateToDDMMYY(t.tradeDate),
            tradeType: t.tradeType as TradeClassification,
            tradeTypeFlag: flag,
            marketLot,
            buyQty: isBuy ? finalQty : null,
            buyRate: isBuy ? rate : null,
            buyAmount: isBuy ? grossAmt : null,
            sellQty: !isBuy ? finalQty : null,
            sellRate: !isBuy ? rate : null,
            sellAmount: !isBuy ? grossAmt : null,
            netRate: rate,
            brokerage,
            amount: tradeAmt,
          });
        }

        const netQty = roundTo(secBuyQty - secSellQty, 4);
        const isNetZero = Math.abs(netQty) < 0.001;

        // In an invoice, we only show scripts that were settled (Net = 0)
        if (isNetZero || whereClause.settlementId !== null) {
          const scriptNetAmount = roundTo(
            tradeLegs.reduce((sum, leg) => sum + leg.amount, 0),
            4
          );
          const roundedBuyQty = roundTo(secBuyQty, 4);
          const roundedSellQty = roundTo(secSellQty, 4);
          const roundedBuyAmt = roundTo(secBuyAmount, 4);
          const roundedSellAmt = roundTo(secSellAmount, 4);
          const roundedBrokerage = roundTo(secBrokerage, 4);

          scriptGroups.push({
            securityName: secName,
            exchangeCode: secTrades[0]?.exchange.code || 'NSE',
            trades: tradeLegs,
            totalBuyQty: roundedBuyQty,
            totalSellQty: roundedSellQty,
            netQty,
            buyAvgRate: roundedBuyQty > 0 ? roundTo(roundedBuyAmt / roundedBuyQty, 4) : 0,
            sellAvgRate: roundedSellQty > 0 ? roundTo(roundedSellAmt / roundedSellQty, 4) : 0,
            totalBuyAmount: roundedBuyAmt,
            totalSellAmount: roundedSellAmt,
            totalBrokerage: roundedBrokerage,
            netAmount: scriptNetAmount,
            isNetZero,
          });

          entityTotalBuyQty += roundedBuyQty;
          entityTotalSellQty += roundedSellQty;
          entityTotalBuyAmount += roundedBuyAmt;
          entityTotalSellAmount += roundedSellAmt;
          entityTotalBrokerage = roundTo(entityTotalBrokerage + roundedBrokerage, 4);
          entityTotalNetAmount = roundTo(entityTotalNetAmount + scriptNetAmount, 4);
        }
      }

      if (scriptGroups.length > 0) {
        scriptGroups.sort((a, b) =>
          a.securityName.localeCompare(b.securityName, undefined, { sensitivity: 'base', numeric: true })
        );
        const eBuyQty = roundTo(entityTotalBuyQty, 4);
        const eSellQty = roundTo(entityTotalSellQty, 4);
        const eBuyAmt = roundTo(entityTotalBuyAmount, 4);
        const eSellAmt = roundTo(entityTotalSellAmount, 4);

        invoiceEntities.push({
          entityId: entity.entityId,
          entityCode: entity.entityCode,
          entityName: entity.entityName,
          entityRole: entityType,
          settlementId: entity.settlementId,
          settlementName: entity.settlementName,
          settlementFromDate: entity.settlementFromDate,
          settlementToDate: entity.settlementToDate,
          _sortTime: entity.settlementSortTime,
          scripts: scriptGroups,
          totalBuyQty: eBuyQty,
          totalSellQty: eSellQty,
          netQty: roundTo(eBuyQty - eSellQty, 4),
          buyAvgRate: eBuyQty > 0 ? roundTo(eBuyAmt / eBuyQty, 4) : 0,
          sellAvgRate: eSellQty > 0 ? roundTo(eSellAmt / eSellQty, 4) : 0,
          totalBuyAmount: eBuyAmt,
          totalSellAmount: eSellAmt,
          totalBrokerage: entityTotalBrokerage,
          totalNetAmount: entityTotalNetAmount,
          netPayableOrReceivable: Math.abs(entityTotalNetAmount),
          balanceType: entityTotalNetAmount >= 0 ? 'Dr' : 'Cr',
        });
      }
    }

    // Sort by Settlement (newest first when viewing ALL), then Entity Name & Code
    invoiceEntities.sort(
      (a, b) =>
        (isAllSettlements ? (b._sortTime || 0) - (a._sortTime || 0) : 0) ||
        a.entityName.localeCompare(b.entityName, undefined, { sensitivity: 'base', numeric: true }) ||
        a.entityCode.localeCompare(b.entityCode, undefined, { sensitivity: 'base', numeric: true })
    );

    const cleanedInvoices: InvoiceEntityGroup[] = invoiceEntities.map(({ _sortTime, ...rest }) => rest);

    return {
      settlementId: isAllSettlements ? 'ALL' : settlement?.id || 'LIVE',
      settlementName,
      settlementFromDate,
      settlementToDate,
      entityType,
      selectedEntityId: query.entityId,
      invoices: cleanedInvoices,
      lotFallbackScripts: Array.from(lotFallbackScripts),
    };
  }
}
