import { NotFoundException, BadRequestException } from '../../errors';
import { prisma, Prisma } from '../../database';
import { TtlCache } from '../../utils/ttlCache';

const accountOptionsCache = new TtlCache(60_000, 50);

async function sanitizeAndPrepareAccountData(rawData: any, isUpdate = false) {
  const data = { ...rawData };

  // Resolve groupName -> groupId if groupName is provided
  if (data.groupName) {
    const trimmedGroupName = String(data.groupName).trim();
    if (trimmedGroupName) {
      const group = await prisma.group.upsert({
        where: { name: trimmedGroupName },
        update: {},
        create: { name: trimmedGroupName },
      });
      data.groupId = group.id;
    }
  }

  const clean: any = {};

  if (data.code !== undefined && data.code !== null) {
    clean.code = String(data.code).trim();
  }
  if (data.name !== undefined && data.name !== null) {
    clean.name = String(data.name).trim();
  }
  if (data.groupId !== undefined && data.groupId !== null && data.groupId !== '') {
    clean.groupId = Number(data.groupId);
  }

  // Opening Balance normalization
  if (data.openingBalance !== undefined) {
    if (data.openingBalance === null || data.openingBalance === '' || isNaN(Number(data.openingBalance))) {
      clean.openingBalance = 0;
    } else {
      clean.openingBalance = Number(Number(data.openingBalance).toFixed(4));
    }
  } else if (!isUpdate) {
    clean.openingBalance = 0;
  }

  // Booleans
  if (data.isActive !== undefined) {
    clean.isActive = data.isActive === true || data.isActive === 'true';
  }
  if (data.isDirectClient !== undefined) {
    clean.isDirectClient = data.isDirectClient === true || data.isDirectClient === 'true';
  }

  // Direct client dealer code rule
  if (clean.isDirectClient) {
    clean.dealerCode = clean.code || (data.code ? String(data.code).trim() : null);
  } else if (data.dealerCode !== undefined) {
    clean.dealerCode = data.dealerCode ? String(data.dealerCode).trim() : null;
  }

  // Nullable string fields
  const stringFields = [
    'address',
    'mobileNumber',
    'officeNumber',
    'whatsappNumber',
    'email',
    'contactPersonName',
    'contactPersonMobile',
    'contactPersonEmail',
    'referenceName',
    'referenceMobile',
    'referenceEmail',
    'bankName',
    'bankBranch',
    'ifscCode',
    'micrCode',
    'bankAccountNumber',
    'upiId',
  ];

  for (const field of stringFields) {
    if (data[field] !== undefined) {
      clean[field] = data[field] ? String(data[field]).trim() : null;
    }
  }

  return clean;
}

const groupCache = new Map<string, number>();

export class AccountMastersService {
  async create(data: any) {
    const cleanData = await sanitizeAndPrepareAccountData(data, false);

    if (!cleanData.code) {
      throw new BadRequestException('Account Code is required');
    }
    if (!cleanData.name) {
      throw new BadRequestException('Account Name is required');
    }
    if (!cleanData.groupId) {
      throw new BadRequestException('Account Group is required');
    }

    const existingCode = await prisma.account.findFirst({
      where: {
        code: { equals: cleanData.code, mode: 'insensitive' },
      },
    });
    if (existingCode) {
      throw new BadRequestException(`An account with code '${cleanData.code}' already exists`);
    }

    const existingName = await prisma.account.findFirst({
      where: {
        name: { equals: cleanData.name, mode: 'insensitive' },
        groupId: cleanData.groupId,
      },
    });
    if (existingName) {
      throw new BadRequestException(`An account with name '${cleanData.name}' already exists in this group`);
    }

    const created = await prisma.account.create({
      data: cleanData as Prisma.AccountUncheckedCreateInput,
      include: {
        group: true,
      },
    });
    accountOptionsCache.invalidate();
    return created;
  }

  async findAll(
    groupName?: string,
    search?: string,
    excludeGroups?: string,
    directOnly?: boolean,
    query?: Record<string, any>
  ) {
    const { parsePaginationQuery, buildPaginatedResponse, parseMultiParam } = await import('../../utils/pagination');
    const q = query || {};
    const { limit, offset } = parsePaginationQuery(q);
    const where: Prisma.AccountWhereInput = { isDeleted: false };

    if (groupName) {
      const lower = groupName.trim().toLowerCase();
      let gId = groupCache.get(lower);
      if (gId === undefined) {
        const grp = await prisma.group.findFirst({
          where: { name: { equals: groupName.trim(), mode: 'insensitive' } },
          select: { id: true },
        });
        gId = grp ? grp.id : -1;
        groupCache.set(lower, gId);
      }
      where.groupId = gId > 0 ? gId : -1;
    }

    const groupIds = parseMultiParam(q.groupIds).map((x) => parseInt(x, 10)).filter((n) => !isNaN(n));
    if (groupIds.length > 0) where.groupId = { in: groupIds };

    if (excludeGroups) {
      const excludedList = excludeGroups.split(',').map((g) => g.trim());
      where.group = { name: { notIn: excludedList, mode: 'insensitive' } };
    }

    const isActiveVals = parseMultiParam(q.isActive).map((s) => s.toLowerCase());
    if (isActiveVals.length === 1) {
      if (isActiveVals[0] === 'true') where.isActive = true;
      else if (isActiveVals[0] === 'false') where.isActive = false;
    }

    if (search) {
      const s = search.trim();
      where.OR = [
        { code: { contains: s, mode: 'insensitive' } },
        { name: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
        { mobileNumber: { contains: s, mode: 'insensitive' } },
        { officeNumber: { contains: s, mode: 'insensitive' } },
        { contactPersonName: { contains: s, mode: 'insensitive' } },
        { bankName: { contains: s, mode: 'insensitive' } },
      ];
    }

    if (directOnly) where.isDirectClient = true;

    const sortKey = String(q.sortKey || 'name');
    const sortDir: 'asc' | 'desc' = String(q.sortDir || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc';
    let orderBy: Prisma.AccountOrderByWithRelationInput[] = [{ name: sortDir }];
    switch (sortKey) {
      case 'code': orderBy = [{ code: sortDir }]; break;
      case 'openingBalance': orderBy = [{ openingBalance: sortDir }]; break;
      case 'group.name': orderBy = [{ group: { name: sortDir } }, { name: 'asc' }]; break;
      case 'isActive': orderBy = [{ isActive: sortDir }, { name: 'asc' }]; break;
      case 'createdAt': orderBy = [{ createdAt: sortDir }]; break;
      default: orderBy = [{ name: sortDir }]; break;
    }

    const [rows, total, agg] = await Promise.all([
      prisma.account.findMany({
        where,
        orderBy,
        take: limit,
        skip: offset,
        include: { group: true },
      }),
      prisma.account.count({ where }),
      prisma.account.aggregate({ where, _sum: { openingBalance: true } }),
    ]);

    return buildPaginatedResponse(rows, total, limit, offset, {
      totalOpeningBalance: agg._sum.openingBalance ?? 0,
    });
  }

  async getOptions(params?: { group?: string; excludeGroups?: string }) {
    const cacheKey = `${params?.group?.trim().toLowerCase() || '*'}::${params?.excludeGroups?.trim().toLowerCase() || '*'}`;
    const cached = accountOptionsCache.get(cacheKey);
    if (cached) return cached;

    const where: Prisma.AccountWhereInput = { isDeleted: false };
    if (params?.group) {
      where.group = { name: { equals: params.group.trim(), mode: 'insensitive' } };
    } else if (params?.excludeGroups) {
      where.group = {
        name: {
          notIn: params.excludeGroups.split(',').map((g) => g.trim()),
          mode: 'insensitive',
        },
      };
    }
    const rows = await prisma.account.findMany({
      where,
      orderBy: [{ name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        groupId: true,
        isActive: true,
        group: { select: { id: true, name: true } },
      },
    });
    const payload = {
      data: rows,
      meta: { total: rows.length, limit: rows.length, offset: 0, hasMore: false },
    };
    accountOptionsCache.set(cacheKey, payload);
    return payload;
  }

  async findOne(id: string) {
    const account = await prisma.account.findUnique({
      where: { id },
      include: {
        group: true,
      },
    });
    if (!account || account.isDeleted) throw new NotFoundException(`Account ${id} not found`);
    return account;
  }

  async update(id: string, data: any) {
    const existing = await this.findOne(id);
    const cleanData = await sanitizeAndPrepareAccountData(data, true);

    if (cleanData.code) {
      const duplicateCode = await prisma.account.findFirst({
        where: {
          id: { not: id },
          code: { equals: cleanData.code, mode: 'insensitive' },
        },
      });
      if (duplicateCode) {
        throw new BadRequestException(`An account with code '${cleanData.code}' already exists`);
      }
    }

    if (cleanData.name) {
      const targetGroupId = cleanData.groupId !== undefined ? cleanData.groupId : existing.groupId;
      const duplicateName = await prisma.account.findFirst({
        where: {
          id: { not: id },
          groupId: targetGroupId,
          name: { equals: cleanData.name, mode: 'insensitive' },
        },
      });
      if (duplicateName) {
        throw new BadRequestException(`An account with name '${cleanData.name}' already exists in this group`);
      }
    }

    const updated = await prisma.account.update({
      where: { id },
      data: cleanData as Prisma.AccountUpdateInput,
      include: {
        group: true,
      },
    });
    accountOptionsCache.invalidate();
    return updated;
  }

  async remove(id: string) {
    const account = await this.findOne(id);
    const activeTradesCount = await prisma.trade.count({
      where: {
        isDeleted: false,
        OR: [
          { accountId: id },
          { brokerId: id },
        ],
      },
    });

    if (activeTradesCount > 0) {
      throw new BadRequestException(
        `Cannot delete Account: ${activeTradesCount} active trades are currently linked to this account.`
      );
    }

    const deleted = await prisma.account.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        isActive: false,
      },
    });
    accountOptionsCache.invalidate();
    return deleted;
  }
}

export const accountMastersService = new AccountMastersService();
