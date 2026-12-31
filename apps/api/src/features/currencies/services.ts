import { NotFoundException } from '../../errors';
import { prisma, Prisma } from '../../database';

export class CurrenciesService {
  async create(data: { code: string; name?: string; symbol?: string }) {
    return prisma.currency.create({
      data: {
        code: data.code.toUpperCase().trim(),
        name: data.name?.trim() || null,
        symbol: data.symbol?.trim() || null,
      },
    });
  }

  async findAll(query?: Record<string, any>) {
    const { parsePaginationQuery, buildPaginatedResponse } = await import('../../utils/pagination');
    const q = query || {};
    const { limit, offset } = parsePaginationQuery(q);
    const where: Prisma.CurrencyWhereInput = { isDeleted: false };

    if (q.search) {
      const s = String(q.search).trim();
      where.OR = [
        { code: { contains: s, mode: 'insensitive' } },
        { name: { contains: s, mode: 'insensitive' } },
        { symbol: { contains: s, mode: 'insensitive' } },
      ];
    }

    const sortKey = String(q.sortKey || 'code');
    const sortDir: 'asc' | 'desc' = String(q.sortDir || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc';
    const orderBy: Prisma.CurrencyOrderByWithRelationInput =
      sortKey === 'name' ? { name: sortDir } : sortKey === 'symbol' ? { symbol: sortDir } : { code: sortDir };

    const [rows, total] = await Promise.all([
      prisma.currency.findMany({ where, orderBy, take: limit, skip: offset }),
      prisma.currency.count({ where }),
    ]);

    return buildPaginatedResponse(rows, total, limit, offset);
  }

  async findOne(id: string) {
    const currency = await prisma.currency.findFirst({ where: { id, isDeleted: false } });
    if (!currency) throw new NotFoundException(`Currency ${id} not found`);
    return currency;
  }

  async update(id: string, data: { code?: string; name?: string; symbol?: string }) {
    await this.findOne(id); // ensure exists
    return prisma.currency.update({
      where: { id },
      data: {
        ...(data.code !== undefined && { code: data.code.toUpperCase().trim() }),
        ...(data.name !== undefined && { name: data.name.trim() || null }),
        ...(data.symbol !== undefined && { symbol: data.symbol.trim() || null }),
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id); // ensure exists
    return prisma.currency.update({
      where: { id },
      data: { isDeleted: true, deletedAt: new Date() },
    });
  }
}

export const currenciesService = new CurrenciesService();
