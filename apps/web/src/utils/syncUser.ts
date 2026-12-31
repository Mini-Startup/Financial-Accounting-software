import { auth, currentUser } from '@clerk/nextjs/server';
import { prisma } from '@/database';

export interface SyncUserResult {
  isWhitelisted: boolean;
  email?: string;
  user?: any;
}

const SYNC_CACHE_TTL_MS = 5 * 60_000; // 5 minutes
const SYNC_CACHE_MAX_SIZE = 500;

interface SyncCacheEntry {
  result: SyncUserResult;
  expiresAt: number;
}

const globalForSync = globalThis as unknown as {
  __fintrackSyncUserCache?: Map<string, SyncCacheEntry>;
};

const syncUserCache =
  globalForSync.__fintrackSyncUserCache ?? new Map<string, SyncCacheEntry>();
globalForSync.__fintrackSyncUserCache = syncUserCache;

export function invalidateSyncUserCache(userId?: string) {
  if (userId) {
    syncUserCache.delete(userId);
  } else {
    syncUserCache.clear();
  }
}

/**
 * Pure helper function to verify email against a whitelist list.
 * Performs case-insensitive, whitespace-trimmed comparison.
 */
export function isEmailWhitelisted(email?: string | null, allowedEmails: string[] = []): boolean {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return allowedEmails.some((allowed) => allowed && typeof allowed === 'string' && allowed.trim().toLowerCase() === normalized);
}

/**
 * Verify whether authenticated Clerk user is pre-whitelisted in database.
 * Uses local JWT verification (`auth()`) + 5-min in-memory cache so normal
 * route navigations never block on external Clerk HTTPS + Neon DB round-trips.
 */
export async function syncUser(): Promise<SyncUserResult> {
  let userId: string | null = null;
  try {
    const session = await auth();
    userId = session?.userId || null;
  } catch {
    return { isWhitelisted: false };
  }

  if (!userId) {
    return { isWhitelisted: false };
  }

  const now = Date.now();
  const cached = syncUserCache.get(userId);
  if (cached && cached.expiresAt > now) {
    return cached.result;
  }

  // 1. Fast path: check DB by Clerk userId (no external Clerk HTTP call needed!)
  let dbUser = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: true },
  });

  if (dbUser) {
    const result: SyncUserResult = {
      isWhitelisted: true,
      email: dbUser.email,
      user: dbUser,
    };
    if (syncUserCache.size >= SYNC_CACHE_MAX_SIZE) {
      const oldestKey = syncUserCache.keys().next().value;
      if (oldestKey) syncUserCache.delete(oldestKey);
    }
    syncUserCache.set(userId, { result, expiresAt: now + SYNC_CACHE_TTL_MS });
    return result;
  }

  // 2. First-time sign-in path only: fetch email from Clerk API to match pre-whitelisted record
  const user = await currentUser();
  if (!user) {
    return { isWhitelisted: false };
  }

  const email = user.emailAddresses?.[0]?.emailAddress?.toLowerCase().trim();
  if (!email) {
    return { isWhitelisted: false };
  }

  dbUser = await prisma.user.findFirst({
    where: {
      email: {
        equals: email,
        mode: 'insensitive',
      },
    },
    include: { role: true },
  });

  if (!dbUser) {
    console.warn(`[Clerk Whitelist Guard] Denied access to non-whitelisted email: ${email} (Clerk ID: ${user.id})`);
    const denied: SyncUserResult = { isWhitelisted: false, email };
    syncUserCache.set(userId, { result: denied, expiresAt: now + 30_000 });
    return denied;
  }

  // Link clerk user id and update name if needed
  if (dbUser.id !== user.id) {
    try {
      dbUser = await prisma.user.update({
        where: { id: dbUser.id },
        data: {
          id: user.id,
          name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || dbUser.name,
        },
        include: { role: true },
      });
    } catch {
      // If ID update has FK conflicts or unique constraints, dbUser is still valid
    }
  }

  const result: SyncUserResult = {
    isWhitelisted: true,
    email,
    user: dbUser,
  };
  syncUserCache.set(userId, { result, expiresAt: now + SYNC_CACHE_TTL_MS });
  return result;
}
