import { NotFoundException, BadRequestException } from '../../errors';
import { prisma, Prisma } from '../../database';
import { CreateExpiryDateInput, ExpiryDateFilter, UpdateExpiryDateInput } from './types';

function parseCanonicalExpiry(rawDate: string, normalizedDateInput?: string | Date): { canonicalDate: string; utcMidnight: Date } {
  const cleaned = String(rawDate || '').trim();
  const ymd = cleaned.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (ymd) {
    const y = parseInt(ymd[1], 10);
    const m = parseInt(ymd[2], 10);
    const d = parseInt(ymd[3], 10);
    const utcMidnight = new Date(Date.UTC(y, m - 1, d));
    const canonicalDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return { canonicalDate, utcMidnight };
  }
  const dmy = cleaned.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[T\s].*)?$/);
  if (dmy) {
    const d = parseInt(dmy[1], 10);
    const m = parseInt(dmy[2], 10);
    let y = parseInt(dmy[3], 10);
    if (y < 100) y += 2000;
    const utcMidnight = new Date(Date.UTC(y, m - 1, d));
    const canonicalDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return { canonicalDate, utcMidnight };
  }
  const mmm = cleaned.match(/^(\d{1,2})[-\s/]?([A-Za-z]{3})[-\s/]?(\d{2}|\d{4})(?:[T\s].*)?$/);
  if (mmm) {
    const monthMap: Record<string, number> = {
      JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
      JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
    };
    const m = monthMap[mmm[2].toUpperCase()];
    if (m) {
      const d = parseInt(mmm[1], 10);
      let y = parseInt(mmm[3], 10);
      if (y < 100) y += 2000;
      const utcMidnight = new Date(Date.UTC(y, m - 1, d));
      const canonicalDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      return { canonicalDate, utcMidnight };
    }
  }
  const fallback = normalizedDateInput ? new Date(normalizedDateInput) : new Date(cleaned);
  const valid = isNaN(fallback.getTime()) ? new Date() : fallback;
  const useUtc = valid.getUTCHours() === 0 && valid.getUTCMinutes() === 0 && valid.getUTCSeconds() === 0;
  const y = useUtc ? valid.getUTCFullYear() : valid.getFullYear();
  const m = (useUtc ? valid.getUTCMonth() : valid.getMonth()) + 1;
  const d = useUtc ? valid.getUTCDate() : valid.getDate();
  return {
    canonicalDate: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    utcMidnight: new Date(Date.UTC(y, m - 1, d)),
  };
}

export class ExpiryDatesService {
  async create(data: CreateExpiryDateInput) {
    return this.upsertExpiry(data.date, data.normalizedDate ? new Date(data.normalizedDate) : undefined);
  }

  async findAll(filter?: ExpiryDateFilter & Record<string, any>) {
    const { parsePaginationQuery, buildPaginatedResponse } = await import('../../utils/pagination');
    const q = filter || {};
    const { limit, offset } = parsePaginationQuery(q);
    const where: Prisma.ExpiryDateWhereInput = {};

    if (!filter?.includeDeleted) {
      where.isDeleted = false;
    }

    if (filter?.minDate) {
      const minDateObj = new Date(filter.minDate);
      if (!isNaN(minDateObj.getTime())) {
        where.normalizedDate = { gte: minDateObj };
      }
    }

    if (q.search) {
      const s = String(q.search).trim();
      where.date = { contains: s, mode: 'insensitive' };
    }

    const sortDir: 'asc' | 'desc' = String(q.sortDir || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc';
    const orderBy: Prisma.ExpiryDateOrderByWithRelationInput =
      String(q.sortKey || '') === 'date' ? { date: sortDir } : { normalizedDate: sortDir };

    const [rows, total] = await Promise.all([
      prisma.expiryDate.findMany({ where, orderBy, take: limit, skip: offset }),
      prisma.expiryDate.count({ where }),
    ]);

    return buildPaginatedResponse(rows, total, limit, offset);
  }

  async findOne(id: string) {
    const record = await prisma.expiryDate.findUnique({ where: { id } });
    if (!record || record.isDeleted) {
      throw new NotFoundException(`ExpiryDate ${id} not found`);
    }
    return record;
  }

  async findByDate(date: string) {
    return prisma.expiryDate.findUnique({ where: { date: date.trim() } });
  }

  async update(id: string, data: UpdateExpiryDateInput) {
    await this.findOne(id);
    const updateData: Prisma.ExpiryDateUpdateInput = {};

    if (data.date !== undefined) {
      updateData.date = data.date.trim();
    }
    if (data.normalizedDate !== undefined) {
      const norm = new Date(data.normalizedDate);
      updateData.normalizedDate = isNaN(norm.getTime()) ? new Date() : norm;
    }

    return prisma.expiryDate.update({
      where: { id },
      data: updateData,
    });
  }

  async remove(id: string) {
    const existing = await this.findOne(id);
    const targetCanonical = parseCanonicalExpiry(existing.date, existing.normalizedDate).canonicalDate;

    const tradesWithExpiry = await prisma.trade.findMany({
      where: { isDeleted: false, expiry: { not: null } },
      select: { expiry: true },
    });

    const usedCount = tradesWithExpiry.filter((t) => {
      if (!t.expiry) return false;
      return parseCanonicalExpiry(t.expiry).canonicalDate === targetCanonical;
    }).length;

    if (usedCount > 0) {
      throw new BadRequestException(
        `Cannot delete Expiry Date (${targetCanonical}): It is referenced by ${usedCount} trade(s) (open or settled).`
      );
    }

    return prisma.expiryDate.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
      },
    });
  }

  async upsertExpiry(dateStr: string, normalizedDate?: Date) {
    const { canonicalDate, utcMidnight } = parseCanonicalExpiry(dateStr, normalizedDate);
    const dayStart = new Date(Date.UTC(utcMidnight.getUTCFullYear(), utcMidnight.getUTCMonth(), utcMidnight.getUTCDate(), 0, 0, 0, 0));
    const dayEnd = new Date(Date.UTC(utcMidnight.getUTCFullYear(), utcMidnight.getUTCMonth(), utcMidnight.getUTCDate(), 23, 59, 59, 999));

    const existing = await prisma.expiryDate.findFirst({
      where: {
        OR: [
          { date: canonicalDate },
          { date: dateStr.trim() },
          { normalizedDate: { gte: dayStart, lte: dayEnd } },
        ],
      },
      orderBy: { isDeleted: 'asc' },
    });

    if (existing) {
      if (existing.isDeleted || existing.date !== canonicalDate) {
        return prisma.expiryDate.update({
          where: { id: existing.id },
          data: {
            normalizedDate: utcMidnight,
            isDeleted: false,
            deletedAt: null,
          },
        });
      }
      return existing;
    }

    return prisma.expiryDate.create({
      data: {
        date: canonicalDate,
        normalizedDate: utcMidnight,
      },
    });
  }
}

export const expiryDatesService = new ExpiryDatesService();
