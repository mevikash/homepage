import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { adminUsers, auditLogs, sessions } from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export const DEFAULT_SUPER_ADMIN_EMAIL = (
  process.env.SUPER_ADMIN_EMAIL || 'smalldatastorage@gmail.com'
).toLowerCase();

const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;
const ENV_PASSCODE_SALT = crypto.randomBytes(16);

export interface AuthenticatedAdmin {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  mfaEnabled: boolean;
  passkeyCredentials: Array<{ id: string; label: string; createdAt: string; publicKeyHint: string }>;
}

export interface AuthRequest extends Request {
  adminUser?: AuthenticatedAdmin;
  authSource?: 'firebase' | 'session';
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, SCRYPT_OPTIONS).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64, SCRYPT_OPTIONS);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function verifyEnvPasscode(candidate: string): boolean {
  const configured = process.env.ADMIN_PASSCODE?.trim();
  if (!configured || !candidate) return false;
  const candidateKey = crypto.scryptSync(candidate, ENV_PASSCODE_SALT, 64, SCRYPT_OPTIONS);
  const configuredKey = crypto.scryptSync(configured, ENV_PASSCODE_SALT, 64, SCRYPT_OPTIONS);
  return crypto.timingSafeEqual(candidateKey, configuredKey);
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export async function issueAdminSession(
  userId: number,
  req: Request
): Promise<{ token: string; expiresAt: Date }> {
  const rawToken = `ath_${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await db.insert(sessions).values({
    userId,
    tokenHash,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 250),
    ipAddress: getClientIp(req).slice(0, 80),
    expiresAt,
  });

  await db
    .update(adminUsers)
    .set({ lastLoginAt: new Date() })
    .where(eq(adminUsers.id, userId));

  return { token: rawToken, expiresAt };
}

export async function revokeAdminSession(rawToken: string): Promise<void> {
  if (!rawToken.startsWith('ath_')) return;
  const tokenHash = hashSessionToken(rawToken);
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.tokenHash, tokenHash));
}

export async function recordAuditLog(params: {
  req?: Request;
  actor?: AuthenticatedAdmin | null;
  action: string;
  resourceType: string;
  resourceId?: string | number;
  scope?: 'admin' | 'security' | 'vault' | 'ai' | 'public';
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorId: params.actor?.id ?? null,
      actorEmail: params.actor?.email ?? 'system',
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId !== undefined ? String(params.resourceId) : '',
      scope: params.scope ?? 'admin',
      metadata: params.metadata ?? {},
      ipAddress: params.req ? getClientIp(params.req) : '',
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

export function createRateLimiter(options: { windowMs: number; max: number; message?: string }) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: options.message || 'Too many requests. Please wait a moment and try again.',
    },
  });
}

function toAuthenticatedAdmin(row: typeof adminUsers.$inferSelect): AuthenticatedAdmin {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    mfaEnabled: row.mfaEnabled,
    passkeyCredentials: Array.isArray(row.passkeyCredentials) ? row.passkeyCredentials : [],
  };
}

export async function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await ensureDatabaseSeeded();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication token is missing.' });
      return;
    }

    // 1. Server-issued passcode session token
    if (token.startsWith('ath_')) {
      const tokenHash = hashSessionToken(token);
      const [sessionRow] = await db
        .select({
          sessionId: sessions.id,
          user: adminUsers,
        })
        .from(sessions)
        .innerJoin(adminUsers, eq(sessions.userId, adminUsers.id))
        .where(
          and(
            eq(sessions.tokenHash, tokenHash),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, new Date())
          )
        )
        .limit(1);

      if (!sessionRow || !sessionRow.user.isActive) {
        res.status(401).json({ error: 'Admin session expired or revoked.' });
        return;
      }

      req.adminUser = toAuthenticatedAdmin(sessionRow.user);
      req.authSource = 'session';
      next();
      return;
    }

    // 2. Firebase ID token verification
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    if (!email) {
      res.status(403).json({ error: 'Authenticated Google account does not expose an email address.' });
      return;
    }

    const existingUsers = await db.select().from(adminUsers);
    let matched = existingUsers.find(
      (u) => u.uid === decoded.uid || u.email.toLowerCase() === email
    );

    if (!matched) {
      const isBootstrapOwner =
        email === DEFAULT_SUPER_ADMIN_EMAIL || existingUsers.length === 0;
      if (!isBootstrapOwner) {
        res.status(403).json({
          error: 'This Google account is not authorized to access the Administrative Platform.',
        });
        return;
      }

      const [created] = await db
        .insert(adminUsers)
        .values({
          uid: decoded.uid,
          email,
          displayName: decoded.name || 'Principal Administrator',
          role: 'super_admin',
          isActive: true,
          lastLoginAt: new Date(),
        })
        .returning();
      matched = created;
    } else if (!matched.isActive) {
      res.status(403).json({ error: 'This administrative account has been deactivated.' });
      return;
    } else if (matched.uid !== decoded.uid) {
      const [updated] = await db
        .update(adminUsers)
        .set({ uid: decoded.uid, lastLoginAt: new Date() })
        .where(eq(adminUsers.id, matched.id))
        .returning();
      matched = updated;
    }

    req.adminUser = toAuthenticatedAdmin(matched);
    req.authSource = 'firebase';
    next();
  } catch (err) {
    console.error('Admin auth verification error:', err);
    res.status(401).json({ error: 'Invalid or expired authentication credentials.' });
  }
}

export function requireRole(allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.adminUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.adminUser.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
