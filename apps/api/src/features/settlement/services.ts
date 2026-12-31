import { prisma } from '../../database';
import { settlementEngine, parseExpiryDateString } from './engine';
import { deriveSecurityName } from './utils';

export class SettlementService {
  async listSettlements() {
    return prisma.settlement.findMany({
      where: { isDeleted: false },
      orderBy: [{ toDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        _count: {
          select: { trades: true },
        },
      },
    });
  }

  async getSettlement(id: string) {
    return prisma.settlement.findFirst({
      where: { id, isDeleted: false },
      include: {
        trades: {
          where: { isDeleted: false },
          include: {
            account: true,
            broker: true,
            script: { include: { currency: true } },
            exchange: true,
          },
        },
      },
    });
  }

  async previewSettlement(closingRateDate: string, manualExpiryRates?: Record<string, number>) {
    return settlementEngine.computeSettlement(closingRateDate, manualExpiryRates);
  }

  async executeSettlement(closingRateDate: string, manualExpiryRates?: Record<string, number>) {
    return settlementEngine.executeSettlement(closingRateDate, manualExpiryRates);
  }

  async getClosingRateDates(): Promise<string[]> {
    const rows = await prisma.closingRate.findMany({
      where: { isDeleted: false },
      select: { rateDate: true },
      distinct: ['rateDate'],
      orderBy: { rateDate: 'desc' },
    });
    return Array.from(
      new Set(rows.map((r) => r.rateDate.toISOString().split('T')[0]))
    ).sort((a, b) => b.localeCompare(a));
  }

  async generateSummary(fromDate?: string, toDate?: string, settlementId?: string | null) {
    let whereClause: any = {
      isDeleted: false,
    };

    if (settlementId === 'UNSETTLED' || settlementId === 'LIVE') {
      whereClause.settlementId = null;
      whereClause.tradeType = { not: 'SETTLEMENT' };
      if (toDate) {
        const end = new Date(toDate);
        end.setUTCHours(23, 59, 59, 999);
        whereClause.tradeDate = { lte: end };
      }
    } else if (settlementId) {
      whereClause.settlementId = settlementId;
    } else if (fromDate && toDate) {
      const start = new Date(fromDate);
      start.setUTCHours(0, 0, 0, 0);

      const end = new Date(toDate);
      end.setUTCHours(23, 59, 59, 999);

      whereClause.tradeDate = {
        gte: start,
        lte: end,
      };
    } else if (toDate) {
      const end = new Date(toDate);
      end.setUTCHours(23, 59, 59, 999);
      whereClause.tradeDate = { lte: end };
    }

    // Fetch matching trades and currency map in parallel
    const [trades, currencies] = await Promise.all([
      prisma.trade.findMany({
        where: whereClause,
        include: {
          account: true,
          broker: true,
          script: {
            include: { currency: true },
          },
          exchange: true,
        },
        orderBy: {
          tradeDate: 'asc',
        },
      }),
      prisma.currency.findMany(),
    ]);

    const resolveCurrencySymbol = (symbol?: string | null, code?: string | null): string => {
      const cleanCode = (code || '').toUpperCase().trim();
      const cleanSym = (symbol || '').trim();
      if (cleanSym && cleanSym !== cleanCode && cleanSym !== 'USD' && cleanSym !== 'INR') {
        return cleanSym;
      }
      if (cleanCode === 'USD' || cleanSym === 'USD') return '$';
      if (cleanCode === 'INR' || cleanSym === 'INR') return '₹';
      if (cleanCode === 'AED' || cleanSym === 'AED') return 'AED ';
      if (cleanCode === 'EUR' || cleanSym === 'EUR') return '€';
      if (cleanCode === 'GBP' || cleanSym === 'GBP') return '£';
      return cleanSym || (cleanCode ? `${cleanCode} ` : '$');
    };

    const currencySymbolMap = new Map<string, string>();
    for (const c of currencies) {
      currencySymbolMap.set(c.code.toUpperCase(), resolveCurrencySymbol(c.symbol, c.code));
    }

    // Generate legs for both clients and brokers
    const legs: Array<{
      accountId: string;
      accountCode: string;
      accountName: string;
      role: 'CLIENT' | 'BROKER';
      securityName: string;
      scriptId: string;
      scriptShortName: string;
      scriptFullName: string;
      exchangeId: string;
      exchangeCode: string;
      currencyCode: string;
      currencySymbol: string;
      expiry: string | null;
      type: 'BUY' | 'SELL';
      qty: number;
      rate: number;
      marketLot: number;
    }> = [];

    for (const trade of trades) {
      const qty = trade.quantity;
      const clientRate = trade.clientRate ?? trade.rate;
      const brokerRate = trade.brokerRate ?? trade.rate;

      const currencyCode = (trade.currencyCode || trade.script.currency?.code || 'USD').toUpperCase();
      const currencySymbol =
        currencySymbolMap.get(currencyCode) ||
        resolveCurrencySymbol(trade.script.currency?.symbol, currencyCode);

      const derivedSecurityName = deriveSecurityName(
        trade.securityName,
        trade.script.shortName,
        trade.script.fullName,
        trade.expiry,
        trade.callPut,
        trade.strikePrice
      );

      const lot = (trade.marketLot && trade.marketLot > 0) ? trade.marketLot : (trade.script?.lotSize || 1);

      // 1. Client leg
      legs.push({
        accountId: trade.accountId,
        accountCode: trade.account.code,
        accountName: trade.account.name,
        role: 'CLIENT',
        securityName: derivedSecurityName,
        scriptId: trade.scriptId,
        scriptShortName: trade.script.shortName,
        scriptFullName: trade.script.fullName,
        exchangeId: trade.exchangeId,
        exchangeCode: trade.exchange.code,
        currencyCode,
        currencySymbol,
        expiry: trade.expiry,
        type: trade.transactionType as 'BUY' | 'SELL',
        qty,
        rate: clientRate,
        marketLot: lot,
      });

      // 2. Broker leg (if broker is present)
      if (trade.brokerId && trade.broker) {
        legs.push({
          accountId: trade.brokerId,
          accountCode: trade.broker.code,
          accountName: trade.broker.name,
          role: 'BROKER',
          securityName: derivedSecurityName,
          scriptId: trade.scriptId,
          scriptShortName: trade.script.shortName,
          scriptFullName: trade.script.fullName,
          exchangeId: trade.exchangeId,
          exchangeCode: trade.exchange.code,
          currencyCode,
          currencySymbol,
          expiry: trade.expiry,
          type: trade.transactionType === 'BUY' ? 'SELL' : 'BUY',
          qty,
          rate: brokerRate,
          marketLot: lot,
        });
      }
    }

    // Group legs by (AccountId + SecurityName)
    const groups = new Map<string, typeof legs>();
    for (const leg of legs) {
      const key = `${leg.accountId}_${leg.securityName.toUpperCase()}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(leg);
    }

    // If viewing a past settlement and no toDate is supplied, get the settlement's toDate
    let effectiveToDate = toDate;
    if (settlementId && settlementId !== 'LIVE' && settlementId !== 'UNSETTLED' && !effectiveToDate) {
      const sett = await prisma.settlement.findUnique({ where: { id: settlementId } });
      if (sett?.toDate) {
        effectiveToDate = sett.toDate.toISOString().split('T')[0];
      }
    }

    // Fetch closing rates on the toDate (or latest date)
    const rateDateTarget = effectiveToDate ? new Date(effectiveToDate) : new Date();
    const rateDateStart = new Date(rateDateTarget);
    rateDateStart.setUTCHours(0, 0, 0, 0);
    const rateDateEnd = new Date(rateDateTarget);
    rateDateEnd.setUTCHours(23, 59, 59, 999);

    let closingRates = await prisma.closingRate.findMany({
      where: {
        isDeleted: false,
        rateDate: {
          gte: rateDateStart,
          lte: rateDateEnd,
        },
      },
    });

    if (closingRates.length === 0) {
      closingRates = await prisma.closingRate.findMany({
        where: {
          rateDate: {
            gte: rateDateStart,
          },
          isDeleted: false,
        },
        orderBy: {
          rateDate: 'asc',
        },
      });
    }

    const closingRateMap = new Map<string, number>();
    for (const cr of closingRates) {
      if (cr.securityName) {
        const secUpper = cr.securityName.trim().toUpperCase();
        const exKey = `${cr.exchangeId}_${secUpper}`;
        if (!closingRateMap.has(exKey)) {
          closingRateMap.set(exKey, cr.rate);
        }
        if (!closingRateMap.has(secUpper)) {
          closingRateMap.set(secUpper, cr.rate);
        }
      }
    }

    const cutoffDateStr = effectiveToDate
      ? effectiveToDate.split('T')[0]
      : new Date().toISOString().split('T')[0];

    const summary: Array<{
      accountId: string;
      accountCode: string;
      accountName: string;
      role: 'CLIENT' | 'BROKER';
      securityName: string;
      scriptId: string;
      scriptShortName: string;
      scriptFullName: string | null;
      exchangeId: string;
      exchangeCode: string;
      currencyCode: string;
      currencySymbol: string;
      expiry: string | null;
      isSettling: boolean;
      marketLot: number;
      buyQty: number;
      buyAvgRate: number;
      buyTotalAmount: number;
      sellQty: number;
      sellAvgRate: number;
      sellTotalAmount: number;
      netQty: number;
      netAvgRate: number;
      closingRate: number | null;
      realizedPnL: number;
      unrealizedPnL: number;
      grossPnL: number;
    }> = [];

    for (const legGroup of Array.from(groups.values())) {
      const firstLeg = legGroup[0];
      const marketLot = firstLeg.marketLot || 1;

      let buyQty = 0;
      let buyVal = 0;
      let sellQty = 0;
      let sellVal = 0;

      for (const leg of legGroup) {
        if (leg.type === 'BUY') {
          buyQty += leg.qty;
          buyVal += leg.qty * leg.rate * (leg.marketLot || marketLot);
        } else {
          sellQty += leg.qty;
          sellVal += leg.qty * leg.rate * (leg.marketLot || marketLot);
        }
      }

      const totalBuyUnits = buyQty * marketLot;
      const totalSellUnits = sellQty * marketLot;

      const buyAvgRate = totalBuyUnits > 0 ? buyVal / totalBuyUnits : 0;
      const sellAvgRate = totalSellUnits > 0 ? sellVal / totalSellUnits : 0;

      const netQty = buyQty - sellQty;
      const netVal = buyVal - sellVal;

      let realizedPnL = 0;
      if (buyQty >= sellQty) {
        realizedPnL = (sellAvgRate - buyAvgRate) * sellQty * marketLot;
      } else {
        realizedPnL = (sellAvgRate - buyAvgRate) * buyQty * marketLot;
      }

      let netAvgRate = 0;
      if (netQty !== 0) {
        netAvgRate = Math.abs(netVal / (netQty * marketLot));
      }

      const secUpper = firstLeg.securityName.trim().toUpperCase();
      const closingRate =
        closingRateMap.get(`${firstLeg.exchangeId}_${secUpper}`) ??
        closingRateMap.get(secUpper) ??
        null;

      const unrealizedPnL = closingRate && netQty !== 0 ? netQty * (closingRate - netAvgRate) * marketLot : 0;
      const grossPnL = realizedPnL + unrealizedPnL;

      const parsedExpiry = parseExpiryDateString(firstLeg.expiry);
      const isSettling = Boolean(parsedExpiry && parsedExpiry <= cutoffDateStr);

      summary.push({
        accountId: firstLeg.accountId,
        accountCode: firstLeg.accountCode,
        accountName: firstLeg.accountName,
        role: firstLeg.role,
        securityName: firstLeg.securityName,
        scriptId: firstLeg.scriptId,
        scriptShortName: firstLeg.scriptShortName,
        scriptFullName: firstLeg.scriptFullName,
        exchangeId: firstLeg.exchangeId,
        exchangeCode: firstLeg.exchangeCode,
        currencyCode: firstLeg.currencyCode,
        currencySymbol: firstLeg.currencySymbol,
        expiry: firstLeg.expiry,
        isSettling,
        marketLot,
        buyQty,
        buyAvgRate: Number(buyAvgRate.toFixed(4)),
        buyTotalAmount: Number(buyVal.toFixed(2)),
        sellQty,
        sellAvgRate: Number(sellAvgRate.toFixed(4)),
        sellTotalAmount: Number(sellVal.toFixed(2)),
        netQty,
        netAvgRate: Number(netAvgRate.toFixed(4)),
        closingRate,
        realizedPnL: Number(realizedPnL.toFixed(4)),
        unrealizedPnL: Number(unrealizedPnL.toFixed(4)),
        grossPnL: Number(grossPnL.toFixed(4)),
      });
    }

    return summary;
  }

  async adjustTrades(data: {
    reportDate: string;
    adjustments: Array<{
      accountId: string;
      scriptId: string;
      exchangeId: string;
      netQty: number;
      closingRate: number;
      securityName?: string;
      expiry?: string | null;
    }>;
  }) {
    return settlementEngine.executeSettlement(data.reportDate);
  }

  async deleteSettlement(settlementId: string) {
    // 1. Verify it is the newest settlement (LIFO: only the latest can be deleted)
    const allSettlements = await prisma.settlement.findMany({
      where: { isDeleted: false },
      orderBy: [{ toDate: 'desc' }, { createdAt: 'desc' }],
      take: 1,
    });

    if (allSettlements.length === 0) {
      throw new Error('No settlements found.');
    }

    const newest = allSettlements[0];
    if (newest.id !== settlementId) {
      throw new Error(
        `Only the most recent settlement can be deleted. The newest settlement is "${newest.name}". Please delete it first.`
      );
    }

    const settlement = await prisma.settlement.findFirst({
      where: { id: settlementId, isDeleted: false },
    });

    if (!settlement) {
      throw new Error('Settlement not found.');
    }

    // 2. Forward Dependency Check: Ensure no BF trades created by this settlement have been settled in a subsequent cycle
    const forwardSettledCount = await prisma.trade.count({
      where: {
        originSettlementId: settlementId,
        tradeType: 'BACK_FORWARD',
        settlementId: { not: null },
        isDeleted: false,
      },
    });

    if (forwardSettledCount > 0) {
      throw new Error(
        `Cannot delete "${settlement.name}" because its carry-forward positions have already been settled in a subsequent settlement. Please delete that settlement first.`
      );
    }

    return await prisma.$transaction(
      async (tx) => {
        const now = new Date();
        // 3. Soft delete ONLY system-generated trades created by this settlement (originSettlementId === settlementId)
        const deletedGenerated = await tx.trade.updateMany({
          where: {
            isDeleted: false,
            originSettlementId: settlementId,
          },
          data: {
            isDeleted: true,
            deletedAt: now,
          },
        });

        // 4. Un-tag all remaining trades settled in this cycle (including prior-cycle BF & manual trades)
        const untagged = await tx.trade.updateMany({
          where: {
            settlementId: settlementId,
            isDeleted: false,
          },
          data: {
            settlementId: null,
          },
        });

        // 5. Soft delete all ledger entries linked by settlementId or referenceId
        const deletedLedger = await tx.ledger.updateMany({
          where: {
            isDeleted: false,
            OR: [
              { settlementId: settlementId },
              { referenceId: settlementId },
            ],
          },
          data: {
            isDeleted: true,
            deletedAt: now,
          },
        });

        // 6. Soft delete the settlement record itself
        await tx.settlement.update({
          where: { id: settlementId },
          data: {
            isDeleted: true,
            deletedAt: now,
          },
        });

        return {
          deletedGeneratedCount: deletedGenerated.count,
          untaggedTradesCount: untagged.count,
          deletedLedgerCount: deletedLedger.count,
          settlementName: settlement.name,
        };
      },
      { maxWait: 15000, timeout: 60000 }
    );
  }
}

export const settlementService = new SettlementService();

