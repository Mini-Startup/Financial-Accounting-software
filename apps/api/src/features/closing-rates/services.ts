import { NotFoundException, BadRequestException } from '../../errors';
import { prisma, Prisma } from '../../database';
import { deriveSecurityName } from '../settlement/utils';
import { parseFlexibleDate } from '../Trade_FnO/services';

export interface ClosingRateQueryParams {
  search?: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  scriptId?: string;
  exchangeId?: string;
}

export class ClosingRatesService {
  async create(data: {
    exchangeId?: string;
    scriptId?: string | null;
    securityName?: string;
    rateDate: string | Date;
    rate: number;
    expiry?: string | null;
    delMonth?: string | null;
    callPut?: string | null;
    strikePrice?: number | null;
    bloombergCode?: string | null;
    currencyCode?: string | null;
  }) {
    let resolvedExchangeId = data.exchangeId;
    let resolvedSecurityName = data.securityName?.trim() || '';

    let script: any = null;
    if (data.scriptId) {
      script = await prisma.script.findUnique({
        where: { id: data.scriptId },
        include: { currency: true, exchange: true },
      });
      if (script && !resolvedExchangeId) {
        resolvedExchangeId = script.exchangeId;
      }
    }

    if (!resolvedExchangeId) {
      throw new BadRequestException('Exchange is required (or script with linked exchange)');
    }

    if (!resolvedSecurityName) {
      if (script) {
        resolvedSecurityName = deriveSecurityName(
          '',
          script.shortName,
          script.fullName,
          data.expiry,
          data.callPut,
          data.strikePrice
        );
      } else {
        throw new BadRequestException('Security Name is required when script is not selected');
      }
    }

    const rateDate = parseFlexibleDate(data.rateDate);
    const rateYear = rateDate.getFullYear();
    if (rateYear < 2000 || rateYear > 2099) {
      throw new BadRequestException('Rate Date year must be a valid 4-digit year (between 2000 and 2099)');
    }
    rateDate.setUTCHours(0, 0, 0, 0);

    if (data.expiry) {
      const expDate = parseFlexibleDate(data.expiry);
      const expYear = expDate.getFullYear();
      if (expYear < 2000 || expYear > 2099) {
        throw new BadRequestException('Expiry Date year must be a valid 4-digit year (between 2000 and 2099)');
      }
      const rDateUtc = Date.UTC(rateDate.getFullYear(), rateDate.getMonth(), rateDate.getDate());
      const eDateUtc = Date.UTC(expDate.getFullYear(), expDate.getMonth(), expDate.getDate());
      if (eDateUtc < rDateUtc) {
        throw new BadRequestException('Expiry date cannot be before rate date');
      }
    }

    const currencyCode = data.currencyCode || script?.currency?.code || null;

    const existingBySecurityAndDate = await prisma.closingRate.findFirst({
      where: {
        securityName: { equals: resolvedSecurityName, mode: 'insensitive' },
        rateDate,
        isDeleted: false,
      },
      select: { id: true },
    });

    if (existingBySecurityAndDate) {
      throw new BadRequestException(
        'A closing rate for this security name and rate date already exists. Either the security name or rate date must be different.'
      );
    }

    const existing = await prisma.closingRate.findUnique({
      where: {
        exchangeId_securityName_rateDate: {
          exchangeId: resolvedExchangeId,
          securityName: resolvedSecurityName,
          rateDate,
        },
      },
    });

    if (existing) {
      if (!existing.isDeleted) {
        throw new BadRequestException('A closing rate for this exchange, security and date already exists');
      }
      return prisma.closingRate.update({
        where: { id: existing.id },
        data: {
          exchangeId: resolvedExchangeId,
          scriptId: data.scriptId || null,
          securityName: resolvedSecurityName,
          rateDate,
          rate: Number(data.rate),
          expiry: data.expiry || null,
          delMonth: data.delMonth || null,
          callPut: data.callPut || null,
          strikePrice: data.strikePrice ? Number(data.strikePrice) : null,
          bloombergCode: data.bloombergCode || null,
          currencyCode,
          isDeleted: false,
          deletedAt: null,
        },
        include: {
          exchange: true,
          script: {
            include: {
              currency: true,
            },
          },
        },
      });
    }

    return prisma.closingRate.create({
      data: {
        exchangeId: resolvedExchangeId,
        scriptId: data.scriptId || null,
        securityName: resolvedSecurityName,
        rateDate,
        rate: Number(data.rate),
        expiry: data.expiry || null,
        delMonth: data.delMonth || null,
        callPut: data.callPut || null,
        strikePrice: data.strikePrice ? Number(data.strikePrice) : null,
        bloombergCode: data.bloombergCode || null,
        currencyCode,
        isDeleted: false,
      },
      include: {
        exchange: true,
        script: {
          include: {
            currency: true,
          },
        },
      },
    });
  }

  async findAll(params?: string | Record<string, any>) {
    const {
      parsePaginationQuery,
      buildPaginatedResponse,
      parseMultiParam,
    } = await import('../../utils/pagination');
    const queryObj: Record<string, any> = typeof params === 'string' ? { search: params } : params || {};
    const { limit, offset } = parsePaginationQuery(queryObj);

    const where: Prisma.ClosingRateWhereInput = { isDeleted: false };
    const andClauses: Prisma.ClosingRateWhereInput[] = [];

    if (queryObj.search) {
      const s = String(queryObj.search).trim();
      if (s) {
        andClauses.push({
          OR: [
            { securityName: { contains: s, mode: 'insensitive' } },
            { expiry: { contains: s, mode: 'insensitive' } },
            { exchange: { code: { contains: s, mode: 'insensitive' } } },
            { script: { shortName: { contains: s, mode: 'insensitive' } } },
            { script: { fullName: { contains: s, mode: 'insensitive' } } },
          ],
        });
      }
    }

    const dates = parseMultiParam(queryObj.dates);
    if (dates.length > 0) {
      const dateOr = dates.map((ds) => {
        const d = parseFlexibleDate(ds);
        return {
          rateDate: {
            gte: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0)),
            lte: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999)),
          },
        };
      });
      andClauses.push({ OR: dateOr });
    } else if (queryObj.date) {
      const d = parseFlexibleDate(String(queryObj.date));
      where.rateDate = {
        gte: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0)),
        lte: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999)),
      };
    } else if (queryObj.fromDate || queryObj.toDate) {
      const dateRange: { gte?: Date; lte?: Date } = {};
      if (queryObj.fromDate) {
        const start = parseFlexibleDate(String(queryObj.fromDate));
        start.setUTCHours(0, 0, 0, 0);
        dateRange.gte = start;
      }
      if (queryObj.toDate) {
        const end = parseFlexibleDate(String(queryObj.toDate));
        end.setUTCHours(23, 59, 59, 999);
        dateRange.lte = end;
      }
      where.rateDate = dateRange;
    }

    const scriptIds = [...parseMultiParam(queryObj.scriptIds), ...parseMultiParam(queryObj.scriptId)];
    if (scriptIds.length > 0) where.scriptId = { in: scriptIds };

    const exchangeIds = [...parseMultiParam(queryObj.exchangeIds), ...parseMultiParam(queryObj.exchangeId)];
    if (exchangeIds.length > 0) where.exchangeId = { in: exchangeIds };

    const securityNames = parseMultiParam(queryObj.securityNames);
    if (securityNames.length > 0) where.securityName = { in: securityNames };

    const expiries = parseMultiParam(queryObj.expiries);
    if (expiries.length > 0) where.expiry = { in: expiries };

    if (andClauses.length > 0) where.AND = andClauses;

    const groupBy = String(queryObj.groupBy || 'DATE').toUpperCase();
    const sortKey = String(queryObj.sortKey || '');
    const sortDir: 'asc' | 'desc' = String(queryObj.sortDir || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';

    let orderBy: Prisma.ClosingRateOrderByWithRelationInput[];
    if (groupBy === 'DATE') {
      orderBy = [{ rateDate: sortKey === 'rateDate' ? sortDir : 'desc' }, { exchange: { code: 'asc' } }, { script: { shortName: 'asc' } }];
    } else if (groupBy === 'SCRIPT') {
      orderBy = [{ script: { shortName: sortKey === 'script.shortName' ? sortDir : 'asc' } }, { rateDate: 'desc' }];
    } else {
      switch (sortKey) {
        case 'exchange.code': orderBy = [{ exchange: { code: sortDir } }, { rateDate: 'desc' }]; break;
        case 'securityName': orderBy = [{ securityName: sortDir }, { rateDate: 'desc' }]; break;
        case 'script.shortName': orderBy = [{ script: { shortName: sortDir } }, { rateDate: 'desc' }]; break;
        case 'expiry': orderBy = [{ expiry: sortDir }, { rateDate: 'desc' }]; break;
        case 'rate': orderBy = [{ rate: sortDir }, { rateDate: 'desc' }]; break;
        case 'rateDate':
        default: orderBy = [{ rateDate: sortDir }, { exchange: { code: 'asc' } }, { script: { shortName: 'asc' } }]; break;
      }
    }

    const [rows, total] = await Promise.all([
      prisma.closingRate.findMany({
        where,
        orderBy,
        take: limit,
        skip: offset,
        include: {
          exchange: true,
          script: { include: { currency: true } },
        },
      }),
      prisma.closingRate.count({ where }),
    ]);

    return buildPaginatedResponse(rows, total, limit, offset);
  }

  async getFilterOptions() {
    const rows = await prisma.closingRate.findMany({
      where: { isDeleted: false },
      select: {
        rateDate: true,
        securityName: true,
        expiry: true,
        exchangeId: true,
        scriptId: true,
        exchange: { select: { id: true, code: true, name: true } },
        script: { select: { id: true, shortName: true, fullName: true } },
      },
    });
    const dates = new Set<string>();
    const exchanges = new Map<string, { id: string; code: string; name: string | null }>();
    const scripts = new Map<string, { id: string; shortName: string; fullName: string }>();
    const securityNames = new Set<string>();
    const expiries = new Set<string>();

    for (const r of rows) {
      if (r.rateDate) dates.add(r.rateDate.toISOString().split('T')[0]);
      if (r.exchange) exchanges.set(r.exchange.id, r.exchange);
      if (r.script) scripts.set(r.script.id, r.script);
      if (r.securityName) securityNames.add(r.securityName);
      if (r.expiry) expiries.add(r.expiry);
    }

    return {
      dates: Array.from(dates).sort().reverse(),
      exchanges: Array.from(exchanges.values()).sort((a, b) => a.code.localeCompare(b.code)),
      scripts: Array.from(scripts.values()).sort((a, b) => a.shortName.localeCompare(b.shortName)),
      securityNames: Array.from(securityNames).sort(),
      expiries: Array.from(expiries).sort(),
    };
  }

  async findOne(id: string) {
    const closingRate = await prisma.closingRate.findFirst({
      where: { id, isDeleted: false },
      include: {
        exchange: true,
        script: {
          include: {
            currency: true,
          },
        },
      },
    });
    if (!closingRate) throw new NotFoundException(`Closing rate ${id} not found`);
    return closingRate;
  }

  async update(
    id: string,
    data: Partial<{
      exchangeId: string;
      scriptId?: string | null;
      securityName?: string;
      rateDate: string | Date;
      rate: number;
      expiry?: string | null;
      delMonth?: string | null;
      callPut?: string | null;
      strikePrice?: number | null;
      bloombergCode?: string | null;
      currencyCode?: string | null;
    }>
  ) {
    const current = await this.findOne(id);
    const nextSecurityName = (data.securityName !== undefined ? data.securityName : current.securityName).trim();
    const nextRateDate = data.rateDate ? parseFlexibleDate(data.rateDate) : new Date(current.rateDate);
    nextRateDate.setUTCHours(0, 0, 0, 0);

    const conflict = await prisma.closingRate.findFirst({
      where: {
        id: { not: id },
        securityName: { equals: nextSecurityName, mode: 'insensitive' },
        rateDate: nextRateDate,
        isDeleted: false,
      },
      select: { id: true },
    });
    if (conflict) {
      throw new BadRequestException(
        'A closing rate for this security name and rate date already exists. Either the security name or rate date must be different.'
      );
    }

    return prisma.closingRate.update({
      where: { id },
      data: {
        ...(data.exchangeId && { exchangeId: data.exchangeId }),
        ...(data.scriptId !== undefined && { scriptId: data.scriptId || null }),
        ...(data.securityName && { securityName: nextSecurityName }),
        ...(data.rateDate && { rateDate: nextRateDate }),
        ...(data.rate !== undefined && { rate: Number(data.rate) }),
        ...(data.expiry !== undefined && { expiry: data.expiry || null }),
        ...(data.delMonth !== undefined && { delMonth: data.delMonth || null }),
        ...(data.callPut !== undefined && { callPut: data.callPut || null }),
        ...(data.strikePrice !== undefined && { strikePrice: data.strikePrice ? Number(data.strikePrice) : null }),
        ...(data.bloombergCode !== undefined && { bloombergCode: data.bloombergCode || null }),
        ...(data.currencyCode !== undefined && { currencyCode: data.currencyCode || null }),
      },
      include: {
        exchange: true,
        script: {
          include: {
            currency: true,
          },
        },
      },
    });
  }

  async remove(id: string) {
    const existing = await this.findOne(id);
    if (existing.scriptId) {
      const settledTrade = await prisma.trade.findFirst({
        where: {
          isDeleted: false,
          settlementId: { not: null },
          scriptId: existing.scriptId,
          tradeDate: { lte: existing.rateDate },
        },
        select: { id: true },
      });
      if (settledTrade) {
        throw new BadRequestException(
          'Cannot delete Closing Rate: It is referenced by settled trades. Revert or delete the settlement first.'
        );
      }
    }
    return prisma.closingRate.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
      },
    });
  }

  async bulkRemove(ids: string[]) {
    if (!ids || ids.length === 0) {
      throw new BadRequestException('ids array is required');
    }

    const targets = await prisma.closingRate.findMany({
      where: { id: { in: ids }, isDeleted: false },
      select: { id: true, scriptId: true, rateDate: true },
    });

    if (targets.length === 0) {
      return { deletedCount: 0 };
    }

    const scriptIds = Array.from(new Set(targets.map((t) => t.scriptId).filter(Boolean) as string[]));
    if (scriptIds.length > 0) {
      const maxRateDate = targets.reduce(
        (max, t) => (t.rateDate > max ? t.rateDate : max),
        targets[0].rateDate
      );
      const settledTrades = await prisma.trade.findMany({
        where: {
          isDeleted: false,
          settlementId: { not: null },
          scriptId: { in: scriptIds },
          tradeDate: { lte: maxRateDate },
        },
        select: { scriptId: true, tradeDate: true },
      });

      const hasBlocked = targets.some(
        (t) =>
          t.scriptId &&
          settledTrades.some((st) => st.scriptId === t.scriptId && st.tradeDate <= t.rateDate)
      );
      if (hasBlocked) {
        throw new BadRequestException(
          'Cannot delete Closing Rate(s): Referenced by settled trades. Revert or delete the settlement first.'
        );
      }
    }

    const res = await prisma.closingRate.updateMany({
      where: { id: { in: targets.map((t) => t.id) }, isDeleted: false },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
      },
    });

    return { deletedCount: res.count };
  }

  async bulkUpsert(
    rates: Array<{
      exchangeId: string;
      scriptId?: string | null;
      securityName?: string | null;
      rateDate: string | Date;
      rate: number;
      expiry?: string | null;
      delMonth?: string | null;
      callPut?: string | null;
      strikePrice?: number | null;
      bloombergCode?: string | null;
      currencyCode?: string | null;
    }>
  ) {
    let imported = 0;

    const allScriptIds = Array.from(
      new Set(rates.filter((r) => r.scriptId).map((r) => r.scriptId!))
    );

    const scriptMap = new Map<string, string>();
    const scriptCurrencyMap = new Map<string, string>();

    if (allScriptIds.length > 0) {
      const fetchedScripts = await prisma.script.findMany({
        where: { id: { in: allScriptIds } },
        select: {
          id: true,
          fullName: true,
          shortName: true,
          currency: { select: { code: true } },
        },
      });
      for (const s of fetchedScripts) {
        scriptMap.set(s.id, s.fullName || s.shortName || '');
        if (s.currency?.code) {
          scriptCurrencyMap.set(s.id, s.currency.code);
        }
      }
    }

    for (const r of rates) {
      if (!r.exchangeId || r.rate == null) continue;

      const rateDate = new Date(r.rateDate);
      rateDate.setUTCHours(0, 0, 0, 0);

      let secName = (r.securityName || '').trim();
      if (!secName && r.scriptId) {
        secName = (scriptMap.get(r.scriptId) || '').trim();
      }

      if (!secName) continue; // Skip if no valid security name could be resolved

      const resolvedCurrencyCode =
        r.currencyCode || (r.scriptId ? scriptCurrencyMap.get(r.scriptId) : null) || null;

      await prisma.closingRate.upsert({
        where: {
          exchangeId_securityName_rateDate: {
            exchangeId: r.exchangeId,
            securityName: secName,
            rateDate,
          },
        },
        update: {
          rate: Number(r.rate),
          scriptId: r.scriptId || null,
          expiry: r.expiry || null,
          delMonth: r.delMonth || null,
          callPut: r.callPut || null,
          strikePrice: r.strikePrice ? Number(r.strikePrice) : null,
          bloombergCode: r.bloombergCode || null,
          currencyCode: resolvedCurrencyCode,
          isDeleted: false,
          deletedAt: null,
        },
        create: {
          exchangeId: r.exchangeId,
          scriptId: r.scriptId || null,
          securityName: secName,
          rateDate,
          rate: Number(r.rate),
          expiry: r.expiry || null,
          delMonth: r.delMonth || null,
          callPut: r.callPut || null,
          strikePrice: r.strikePrice ? Number(r.strikePrice) : null,
          bloombergCode: r.bloombergCode || null,
          currencyCode: resolvedCurrencyCode,
          isDeleted: false,
        },
      });
      imported++;
    }
    return { importedCount: imported };
  }

  async checkDuplicates(
    rates: Array<{
      exchangeId: string;
      scriptId?: string | null;
      securityName?: string | null;
      rateDate: string | Date;
      rate: number;
      expiry?: string | null;
      delMonth?: string | null;
      callPut?: string | null;
      strikePrice?: number | null;
      bloombergCode?: string | null;
      currencyCode?: string | null;
    }>
  ) {
    const allScriptIds = Array.from(
      new Set(rates.filter((r) => r.scriptId).map((r) => r.scriptId!))
    );

    const scriptMap = new Map<string, string>();
    const scriptCurrencyMap = new Map<string, string>();

    if (allScriptIds.length > 0) {
      const fetchedScripts = await prisma.script.findMany({
        where: { id: { in: allScriptIds }, isDeleted: false },
        select: {
          id: true,
          fullName: true,
          shortName: true,
          currency: { select: { code: true } },
        },
      });
      for (const s of fetchedScripts) {
        scriptMap.set(s.id, s.fullName || s.shortName || '');
        if (s.currency?.code) {
          scriptCurrencyMap.set(s.id, s.currency.code);
        }
      }
    }

    const newRates: any[] = [];
    const exactDuplicates: any[] = [];
    const conflicts: any[] = [];

    for (const r of rates) {
      if (!r.exchangeId || r.rate == null) continue;

      const rateDate = new Date(r.rateDate);
      rateDate.setUTCHours(0, 0, 0, 0);

      let secName = (r.securityName || '').trim();
      if (!secName && r.scriptId) {
        secName = (scriptMap.get(r.scriptId) || '').trim();
      }

      if (!secName) continue;

      const resolvedCurrencyCode =
        r.currencyCode || (r.scriptId ? scriptCurrencyMap.get(r.scriptId) : null) || null;

      let existing = await prisma.closingRate.findUnique({
        where: {
          exchangeId_securityName_rateDate: {
            exchangeId: r.exchangeId,
            securityName: secName,
            rateDate,
          },
        },
        include: {
          exchange: true,
          script: true,
        },
      });

      if (!existing || existing.isDeleted) {
        existing = await prisma.closingRate.findFirst({
          where: {
            securityName: { equals: secName, mode: 'insensitive' },
            rateDate,
            isDeleted: false,
          },
          include: {
            exchange: true,
            script: true,
          },
        });
      }

      const rateObj = {
        ...r,
        securityName: secName,
        currencyCode: resolvedCurrencyCode,
        rateDate: rateDate.toISOString().split('T')[0],
      };

      if (!existing || existing.isDeleted) {
        newRates.push(rateObj);
      } else {
        const diff = Math.abs(Number(existing.rate) - Number(r.rate));
        if (diff < 0.00001) {
          exactDuplicates.push({
            ...rateObj,
            existingRate: existing.rate,
            existingId: existing.id,
          });
        } else {
          conflicts.push({
            ...rateObj,
            existingRate: existing.rate,
            existingId: existing.id,
          });
        }
      }
    }

    return {
      newRates,
      exactDuplicates,
      conflicts,
      totalCount: rates.length,
    };
  }
}

export const closingRatesService = new ClosingRatesService();
