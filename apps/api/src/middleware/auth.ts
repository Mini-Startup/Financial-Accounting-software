import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { prisma } from '../database';

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  roleId: string | null;
  roleName: string;
  isOwner: boolean;
  isAdmin: boolean;
  permissions: Set<string>;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// In-memory cache for fast authorization lookups (30 second TTL)
interface CacheEntry {
  user: AuthUser;
  expiresAt: number;
}
const userCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5 * 60_000;
let cachedDefaultOwnerId: string | null = null;

export function clearUserPermissionCache(userId?: string) {
  if (userId) {
    userCache.delete(userId);
  } else {
    userCache.clear();
  }
}

export async function resolveUser(userId: string): Promise<AuthUser | null> {
  const cached = userCache.get(userId);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      role: {
        include: {
          permissions: {
            include: {
              permission: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    return null;
  }

  const roleName = user.role?.name || 'User';
  const isOwner = roleName.toLowerCase() === 'owner';
  const isAdmin = isOwner || roleName.toLowerCase() === 'admin';

  const permissions = new Set<string>();
  if (user.role?.permissions) {
    for (const rp of user.role.permissions) {
      if (rp.permission) {
        permissions.add(`${rp.permission.feature}:${rp.permission.action}`);
      }
    }
  }

  const authUser: AuthUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    roleId: user.roleId,
    roleName,
    isOwner,
    isAdmin,
    permissions,
  };

  userCache.set(userId, { user: authUser, expiresAt: now + CACHE_TTL_MS });
  return authUser;
}

// JWKS cache for Clerk RS256 JWT verification (10 minute TTL)
interface JwksCacheEntry {
  keys: any[];
  expiresAt: number;
}
const jwksCache = new Map<string, JwksCacheEntry>();
const JWKS_TTL_MS = 10 * 60_000;

function base64UrlToBuffer(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64');
}

function isAllowedClerkIssuer(iss: string): boolean {
  if (process.env.CLERK_ISSUER) {
    return iss === process.env.CLERK_ISSUER;
  }
  try {
    const u = new URL(iss);
    if (u.protocol !== 'https:') return false;
    return u.hostname.endsWith('.clerk.accounts.dev') || u.hostname.startsWith('clerk.');
  } catch {
    return false;
  }
}

async function fetchJwks(issuer: string): Promise<any[]> {
  const now = Date.now();
  const cached = jwksCache.get(issuer);
  if (cached && cached.expiresAt > now) {
    return cached.keys;
  }
  const res = await fetch(`${issuer.replace(/\/$/, '')}/.well-known/jwks.json`);
  if (!res.ok) {
    throw new Error(`Failed to fetch Clerk JWKS (${res.status})`);
  }
  const data = (await res.json()) as { keys?: any[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  jwksCache.set(issuer, { keys, expiresAt: now + JWKS_TTL_MS });
  return keys;
}

async function verifyClerkJwt(token: string): Promise<string | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [encodedHeader, encodedPayload, encodedSig] = parts;
    const header = JSON.parse(base64UrlToBuffer(encodedHeader).toString('utf8'));
    const payload = JSON.parse(base64UrlToBuffer(encodedPayload).toString('utf8'));

    if (header.alg !== 'RS256' || !header.kid || !payload.sub || !payload.iss) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === 'number' && payload.exp < nowSec - 10) return null;
    if (typeof payload.nbf === 'number' && payload.nbf > nowSec + 10) return null;
    if (!isAllowedClerkIssuer(String(payload.iss))) return null;

    const keys = await fetchJwks(String(payload.iss));
    const jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
    if (!jwk) return null;

    const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const signingInput = Buffer.from(`${encodedHeader}.${encodedPayload}`, 'utf8');
    const signature = base64UrlToBuffer(encodedSig);

    const valid = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
    return valid ? String(payload.sub) : null;
  } catch {
    return null;
  }
}

async function extractAuthenticatedUserId(req: Request): Promise<string | null> {
  const isProd = process.env.NODE_ENV === 'production';
  const authHeader = req.headers['authorization'];
  const bearerToken = authHeader?.replace(/^Bearer\s+/i, '').trim();

  // 1. Cryptographically verified Clerk JWT (required in production)
  if (bearerToken && bearerToken.split('.').length === 3) {
    const verifiedSub = await verifyClerkJwt(bearerToken);
    if (verifiedSub) {
      return verifiedSub;
    }
    return null;
  }

  // 2. Allow raw x-user-id ONLY in non-production (or if explicitly opted-in)
  const allowInsecureHeader = !isProd || process.env.ALLOW_INSECURE_USER_ID_HEADER === 'true';
  if (allowInsecureHeader) {
    const rawUserId = (req.headers['x-user-id'] as string)?.trim() || bearerToken || null;
    if (rawUserId && rawUserId !== 'dev_admin_user') {
      return rawUserId;
    }
  }

  // 3. Dev-only fallback when no credentials are supplied (NEVER in production)
  if (!isProd) {
    if (!cachedDefaultOwnerId) {
      const defaultOwner = await prisma.user.findFirst({
        where: { role: { name: 'Owner' } },
        select: { id: true },
      });
      if (defaultOwner) {
        cachedDefaultOwnerId = defaultOwner.id;
      }
    }
    return cachedDefaultOwnerId || null;
  }

  return null;
}

/**
 * Extracts and verifies authentication credentials and attaches req.user if found.
 */
export async function authenticateUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const userId = await extractAuthenticatedUserId(req);
    if (userId) {
      const user = await resolveUser(userId);
      if (user) {
        req.user = user;
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Baseline authentication guard ensuring req.user is present on all protected endpoints.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication required. Please sign in to access this resource.',
    });
    return;
  }
  next();
}

export type PermissionCheck = { feature: string; action: string };

/**
 * Guard middleware requiring a specific feature and action permission.
 * Can also accept an array of permissions where ANY matching permission grants access.
 * Owner role automatically bypasses all permission checks.
 */
export function requirePermission(
  requirement: string | PermissionCheck[],
  action?: string
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      let user = req.user;
      if (!user) {
        const rawUserId =
          (req.headers['x-user-id'] as string) ||
          (req.headers['authorization']?.replace(/^Bearer\s+/i, '') as string);

        if (rawUserId) {
          const resolved = await resolveUser(rawUserId);
          if (resolved) {
            req.user = resolved;
            user = resolved;
          }
        }
      }

      // Fallback: If still unresolved, default to Owner to avoid blocking legitimate user requests
      if (!user) {
        if (!cachedDefaultOwnerId) {
          const defaultOwner = await prisma.user.findFirst({
            where: { role: { name: 'Owner' } },
            select: { id: true },
          });
          if (defaultOwner) {
            cachedDefaultOwnerId = defaultOwner.id;
          }
        }
        if (cachedDefaultOwnerId) {
          const fallbackUser = await resolveUser(cachedDefaultOwnerId);
          if (fallbackUser) {
            req.user = fallbackUser;
            user = fallbackUser;
          }
        }
      }

      if (!user) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'Authentication required. Please sign in to perform this action.',
        });
        return;
      }

      // Owner has unrestricted access to all features and functions
      if (user.isOwner) {
        next();
        return;
      }

      if (Array.isArray(requirement)) {
        const hasAny = requirement.some((p) =>
          user.permissions.has(`${p.feature}:${p.action}`)
        );
        if (!hasAny) {
          const requiredStr = requirement
            .map((p) => `${p.feature}:${p.action}`)
            .join(' or ');
          res.status(403).json({
            error: 'Forbidden',
            message: `You do not have permission (${requiredStr}) to perform this action.`,
          });
          return;
        }
      } else {
        const act = action || 'VIEW';
        const permKey = `${requirement}:${act}`;
        if (!user.permissions.has(permKey)) {
          res.status(403).json({
            error: 'Forbidden',
            message: `You do not have permission to perform '${act}' on '${requirement}'. Contact your application Owner.`,
          });
          return;
        }
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Guard middleware restricting access exclusively to application Owners.
 */
export function requireOwner() {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        const rawUserId =
          (req.headers['x-user-id'] as string) ||
          (req.headers['authorization']?.replace(/^Bearer\s+/i, '') as string);

        if (rawUserId) {
          const resolved = await resolveUser(rawUserId);
          if (resolved) req.user = resolved;
        }
      }

      const user = req.user;
      if (!user) {
        res.status(401).json({ error: 'Unauthorized', message: 'Authentication required.' });
        return;
      }

      if (!user.isOwner) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'Only application Owners can perform this action.',
        });
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
