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

  async findAll(params?: string | ClosingRateQueryParams) {
    const where: Prisma.ClosingRateWhereInput = {
      isDeleted: false,
    };

    if (typeof params === 'string') {
      if (params) {
        where.OR = [
          { securityName: { contains: params, mode: 'insensitive' } },
          { exchange: { code: { contains: params, mode: 'insensitive' } } },
          { script: { shortName: { contains: params, mode: 'insensitive' } } },
          { script: { fullName: { contains: params, mode: 'insensitive' } } },
        ];
      }
    } else if (params) {
      if (params.search) {
        where.OR = [
          { securityName: { contains: params.search, mode: 'insensitive' } },
          { exchange: { code: { contains: params.search, mode: 'insensitive' } } },
          { script: { shortName: { contains: params.search, mode: 'insensitive' } } },
          { script: { fullName: { contains: params.search, mode: 'insensitive' } } },
        ];
      }

      if (params.date) {
        const d = parseFlexibleDate(params.date);
        const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
        const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
        where.rateDate = { gte: start, lte: end };
      } else if (params.fromDate || params.toDate) {
        const dateRange: { gte?: Date; lte?: Date } = {};
        if (params.fromDate) {
          const start = parseFlexibleDate(params.fromDate);
          start.setUTCHours(0, 0, 0, 0);
          dateRange.gte = start;
        }
        if (params.toDate) {
          const end = parseFlexibleDate(params.toDate);
          end.setUTCHours(23, 59, 59, 999);
          dateRange.lte = end;
        }
        where.rateDate = dateRange;
      }

      if (params.scriptId) {
        where.scriptId = params.scriptId;
      }

      if (params.exchangeId) {
        where.exchangeId = params.exchangeId;
      }
    }

    const rows = await prisma.closingRate.findMany({
      where,
      orderBy: { rateDate: 'desc' },
      include: {
        exchange: true,
        script: {
          include: {
            currency: true,
          },
        },
      },
    });

    if (rows.length === 0) return [];

    // Fetch latest prior closing rate per (exchangeId, securityName) to compute prev-day Δ / Δ%
    const exchangeIds = Array.from(new Set(rows.map((r) => r.exchangeId)));
    const maxDate = rows.reduce(
      (max, r) => (r.rateDate > max ? r.rateDate : max),
      rows[0].rateDate
    );

    const historyCandidates = await prisma.closingRate.findMany({
      where: {
        isDeleted: false,
        exchangeId: { in: exchangeIds },
        rateDate: { lt: maxDate },
      },
      select: {
        exchangeId: true,
        securityName: true,
        rateDate: true,
        rate: true,
      },
      orderBy: { rateDate: 'desc' },
    });

    const historyMap = new Map<string, Array<{ dateMs: number; rate: number }>>();
    for (const h of historyCandidates) {
      if (!h.securityName) continue;
      const key = `${h.exchangeId}__${h.securityName.trim().toUpperCase()}`;
      let list = historyMap.get(key);
      if (!list) {
        list = [];
        historyMap.set(key, list);
      }
      list.push({ dateMs: h.rateDate.getTime(), rate: Number(h.rate) });
    }

    return rows.map((row) => {
      const key = `${row.exchangeId}__${(row.securityName || '').trim().toUpperCase()}`;
      const list = historyMap.get(key);
      const rowMs = row.rateDate.getTime();
      const prior = list ? list.find((entry) => entry.dateMs < rowMs) : undefined;

      if (!prior) {
        return {
          ...row,
          prevRate: null as number | null,
          delta: null as number | null,
          deltaPct: null as number | null,
        };
      }

      const prevRate = prior.rate;
      const delta = Number((Number(row.rate) - prevRate).toFixed(6));
      const deltaPct =
        prevRate !== 0 ? Number(((delta / prevRate) * 100).toFixed(4)) : null;

      return {
        ...row,
        prevRate,
        delta,
        deltaPct,
      };
    });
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
