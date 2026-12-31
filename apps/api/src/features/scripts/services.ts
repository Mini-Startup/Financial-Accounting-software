import { NotFoundException, BadRequestException } from '../../errors';
import { prisma, Prisma } from '../../database';
import { TtlCache } from '../../utils/ttlCache';

const scriptOptionsCache = new TtlCache(60_000, 10);

export class ScriptsService {
  async create(data: {
    shortName: string;
    fullName: string;
    isin?: string | null;
    lotSize: number;
    exchangeId?: string | null;
    currencyId?: string | null;
    isActive?: boolean;
  }) {
    const sName = data.shortName.trim();
    const fName = data.fullName.trim();
    const exId = data.exchangeId || null;

    if (exId) {
      const existingScript = await prisma.script.findFirst({
        where: {
          exchangeId: exId,
          OR: [
            { shortName: { equals: sName, mode: 'insensitive' } },
            { fullName: { equals: fName, mode: 'insensitive' } },
          ],
        },
        include: { exchange: true },
      });

      if (existingScript) {
        const exName = existingScript.exchange?.code || 'this exchange';
        throw new BadRequestException(
          `A script with symbol '${sName}' or name '${fName}' already exists on ${exName}`
        );
      }
    }

    const created = await prisma.script.create({
      data: {
        shortName: sName,
        fullName: fName,
        isin: data.isin?.trim() || null,
        lotSize: Number(data.lotSize),
        exchangeId: exId,
        currencyId: data.currencyId || null,
        isActive: data.isActive ?? true,
      },
      include: {
        exchange: true,
        currency: true,
      },
    });
    scriptOptionsCache.invalidate();
    return created;
  }

  async findAll(search?: string, query?: Record<string, any>) {
    const { parsePaginationQuery, buildPaginatedResponse, parseMultiParam } = await import('../../utils/pagination');
    const q = query || {};
    const { limit, offset } = parsePaginationQuery(q);
    const where: Prisma.ScriptWhereInput = { isDeleted: false };

    if (search) {
      const s = search.trim();
      where.OR = [
        { shortName: { contains: s, mode: 'insensitive' } },
        { fullName: { contains: s, mode: 'insensitive' } },
        { exchange: { code: { contains: s, mode: 'insensitive' } } },
        { currency: { code: { contains: s, mode: 'insensitive' } } },
      ];
    }

    const exchangeIds = parseMultiParam(q.exchangeIds);
    if (exchangeIds.length > 0) where.exchangeId = { in: exchangeIds };

    const currencyIds = parseMultiParam(q.currencyIds);
    if (currencyIds.length > 0) where.currencyId = { in: currencyIds };

    const sortKey = String(q.sortKey || 'shortName');
    const sortDir: 'asc' | 'desc' = String(q.sortDir || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc';
    let orderBy: Prisma.ScriptOrderByWithRelationInput[] = [{ shortName: sortDir }];
    switch (sortKey) {
      case 'fullName': orderBy = [{ fullName: sortDir }]; break;
      case 'lotSize':
      case 'marketLot': orderBy = [{ lotSize: sortDir }]; break;
      case 'exchange.code': orderBy = [{ exchange: { code: sortDir } }, { shortName: 'asc' }]; break;
      case 'currency.code': orderBy = [{ currency: { code: sortDir } }, { shortName: 'asc' }]; break;
      case 'createdAt': orderBy = [{ createdAt: sortDir }]; break;
      default: orderBy = [{ shortName: sortDir }]; break;
    }

    const [rows, total, agg] = await Promise.all([
      prisma.script.findMany({
        where,
        orderBy,
        take: limit,
        skip: offset,
        include: { exchange: true, currency: true },
      }),
      prisma.script.count({ where }),
      prisma.script.aggregate({ where, _sum: { lotSize: true } }),
    ]);

    return buildPaginatedResponse(rows, total, limit, offset, {
      totalMarketLot: agg._sum?.lotSize ?? 0,
    });
  }

  async getOptions() {
    const cached = scriptOptionsCache.get('all');
    if (cached) return cached;

    const rows = await prisma.script.findMany({
      where: { isDeleted: false },
      orderBy: [{ shortName: 'asc' }],
      select: {
        id: true,
        shortName: true,
        fullName: true,
        lotSize: true,
        exchangeId: true,
        currencyId: true,
        isActive: true,
        exchange: { select: { id: true, code: true } },
        currency: { select: { id: true, code: true, symbol: true } },
      },
    });
    const payload = {
      data: rows,
      meta: { total: rows.length, limit: rows.length, offset: 0, hasMore: false },
    };
    scriptOptionsCache.set('all', payload);
    return payload;
  }

  async findOne(id: string) {
    const script = await prisma.script.findUnique({
      where: { id },
      include: {
        exchange: true,
        currency: true,
      },
    });
    if (!script || script.isDeleted) throw new NotFoundException(`Script ${id} not found`);
    return script;
  }

  async update(
    id: string,
    data: {
      shortName?: string;
      fullName?: string;
      isin?: string | null;
      lotSize?: number;
      exchangeId?: string | null;
      currencyId?: string | null;
      isActive?: boolean;
    },
  ) {
    const existing = await this.findOne(id); // ensure exists

    const targetExchangeId = data.exchangeId !== undefined ? (data.exchangeId || null) : existing.exchangeId;
    const targetShortName = data.shortName !== undefined ? data.shortName.trim() : existing.shortName;
    const targetFullName = data.fullName !== undefined ? data.fullName.trim() : existing.fullName;

    if (targetExchangeId && (targetShortName || targetFullName)) {
      const duplicate = await prisma.script.findFirst({
        where: {
          id: { not: id },
          exchangeId: targetExchangeId,
          OR: [
            ...(targetShortName ? [{ shortName: { equals: targetShortName, mode: 'insensitive' as const } }] : []),
            ...(targetFullName ? [{ fullName: { equals: targetFullName, mode: 'insensitive' as const } }] : []),
          ],
        },
        include: { exchange: true },
      });

      if (duplicate) {
        const exName = duplicate.exchange?.code || 'this exchange';
        throw new BadRequestException(
          `A script with symbol '${targetShortName}' or name '${targetFullName}' already exists on ${exName}`
        );
      }
    }

    const updated = await prisma.script.update({
      where: { id },
      data: {
        ...(data.shortName !== undefined && { shortName: data.shortName.trim() }),
        ...(data.fullName !== undefined && { fullName: data.fullName.trim() }),
        ...(data.isin !== undefined && { isin: data.isin?.trim() || null }),
        ...(data.lotSize !== undefined && { lotSize: Number(data.lotSize) }),
        ...(data.exchangeId !== undefined && { exchangeId: data.exchangeId || null }),
        ...(data.currencyId !== undefined && { currencyId: data.currencyId || null }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
      include: {
        exchange: true,
        currency: true,
      },
    });
    scriptOptionsCache.invalidate();
    return updated;
  }

  async remove(id: string) {
    await this.findOne(id);

    const activeTradesCount = await prisma.trade.count({
      where: {
        scriptId: id,
        isDeleted: false,
      },
    });

    if (activeTradesCount > 0) {
      throw new BadRequestException(
        `Cannot delete Script: ${activeTradesCount} active trades are currently linked to this script.`
      );
    }

    const deleted = await prisma.script.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        isActive: false,
      },
    });
    scriptOptionsCache.invalidate();
    return deleted;
  }
}

export const scriptsService = new ScriptsService();
