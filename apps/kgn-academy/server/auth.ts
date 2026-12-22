import crypto from 'node:crypto';
import type { Request } from 'express';
import { dbOne, dbRun, isTursoConfigured } from './tursoDb.ts';

export const PRIMARY_ADMIN_EMAIL = 'mdtausifraza1459@gmail.com';
export const SESSION_COOKIE_NAME = 'kgn_session';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
  isSuperAdmin: boolean;
  expiresAt: number;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_MEM_SESSIONS = 1000;

// Login brute-force protection: max 8 failed attempts per 15 minutes per IP + email
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 8;

interface RateEntry {
  count: number;
  resetAt: number;
}

const globalStore = globalThis as unknown as {
  __kgnMemSessions?: Map<string, SessionUser>;
  __kgnLoginAttempts?: Map<string, RateEntry>;
};

const memSessions = (globalStore.__kgnMemSessions ??= new Map<string, SessionUser>());
const loginAttempts = (globalStore.__kgnLoginAttempts ??= new Map<string, RateEntry>());

export function isAdminPasswordConfigured(): boolean {
  return (process.env.ADMIN_PASSWORD ?? '').trim().length > 0;
}

function sha256Buf(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function verifyPrimaryAdminPassword(plainPassword: string): boolean {
  const configured = (process.env.ADMIN_PASSWORD ?? '').trim();
  if (!configured || !plainPassword) return false;
  // Constant-time comparison on fixed-length SHA-256 digests so password length is never leaked
  return crypto.timingSafeEqual(sha256Buf(plainPassword), sha256Buf(configured));
}

export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(plainPassword, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
  if (!plainPassword || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(plainPassword, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
        if (err) reject(err);
        else resolve(key);
      });
    });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    if (entry) loginAttempts.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedLogin(key: string): void {
  const now = Date.now();
  // Bound map size defensively
  if (loginAttempts.size > 2000) {
    for (const [k, v] of loginAttempts.entries()) {
      if (v.resetAt <= now) loginAttempts.delete(k);
    }
  }
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(key: string): void {
  loginAttempts.delete(key);
}

export function getAppUrl(req?: Request): string {
  const configured = (process.env.APP_URL ?? '').trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }
  if (req) {
    const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
    const host = (req.get('x-forwarded-host') || req.get('host') || 'localhost:3000').split(',')[0].trim();
    return `${proto}://${host}`.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function getExpectedOrigin(req?: Request): string {
  try {
    return new URL(getAppUrl(req)).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function isAllowedRequestOrigin(originHeader: string | undefined, req: Request): boolean {
  if (!originHeader) return false;
  let parsed: string;
  try {
    parsed = new URL(originHeader).origin;
  } catch {
    return false;
  }
  const expected = getExpectedOrigin(req);
  if (parsed === expected) return true;
  const reqProto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  const reqHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (reqHost) {
    try {
      const reqOrigin = new URL(`${reqProto}://${reqHost}`).origin;
      if (parsed === reqOrigin) return true;
    } catch {
      // ignore invalid host
    }
  }
  return false;
}

function pruneMemSessions() {
  const now = Date.now();
  for (const [k, v] of memSessions.entries()) {
    if (v.expiresAt <= now) memSessions.delete(k);
  }
  while (memSessions.size >= MAX_MEM_SESSIONS) {
    const first = memSessions.keys().next().value;
    if (!first) break;
    memSessions.delete(first);
  }
}

export async function createSession(user: {
  id: string;
  email: string;
  name?: string;
  role?: string;
}): Promise<{ sessionId: string; session: SessionUser }> {
  pruneMemSessions();
  const sessionId = crypto.randomBytes(32).toString('base64url');
  const email = user.email.trim().toLowerCase();
  const isSuperAdmin = email === PRIMARY_ADMIN_EMAIL;
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const session: SessionUser = {
    id: user.id,
    email,
    name: (user.name ?? '').trim() || (isSuperAdmin ? 'Primary Admin' : email.split('@')[0]),
    role: isSuperAdmin ? 'Super Admin' : (user.role ?? 'Administrator'),
    isSuperAdmin,
    expiresAt,
  };
  memSessions.set(sessionId, session);

  if (isTursoConfigured()) {
    try {
      await dbRun(
        `INSERT INTO oauth_sessions (session_id, user_id, email, name, picture, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          sha256Hex(sessionId),
          session.id,
          session.email,
          session.name,
          session.role,
          expiresAt,
          new Date().toISOString(),
        ]
      );
      await dbRun('DELETE FROM oauth_sessions WHERE expires_at < ?', [Date.now()]);
    } catch {
      // Keep working with in-memory session if Turso isn't reachable yet
    }
  }
  return { sessionId, session };
}

export async function getSession(sessionId: string | undefined): Promise<SessionUser | null> {
  if (!sessionId) return null;
  const now = Date.now();
  const mem = memSessions.get(sessionId);
  if (mem) {
    if (mem.expiresAt <= now) {
      memSessions.delete(sessionId);
      return null;
    }
    return mem;
  }

  if (isTursoConfigured()) {
    try {
      const row = await dbOne<{
        user_id: string;
        email: string;
        name: string;
        picture: string;
        expires_at: number;
      }>(
        'SELECT user_id, email, name, picture, expires_at FROM oauth_sessions WHERE session_id = ?',
        [sha256Hex(sessionId)]
      );
      if (row && Number(row.expires_at) > now) {
        const email = row.email.trim().toLowerCase();
        const isSuperAdmin = email === PRIMARY_ADMIN_EMAIL;
        const s: SessionUser = {
          id: row.user_id,
          email,
          name: row.name || (isSuperAdmin ? 'Primary Admin' : email.split('@')[0]),
          role: isSuperAdmin ? 'Super Admin' : (row.picture || 'Administrator'),
          isSuperAdmin,
          expiresAt: Number(row.expires_at),
        };
        memSessions.set(sessionId, s);
        return s;
      }
      if (row) {
        await dbRun('DELETE FROM oauth_sessions WHERE session_id = ?', [sha256Hex(sessionId)]);
      }
    } catch {
      return null;
    }
  }
  return null;
}

export async function deleteSession(sessionId: string | undefined): Promise<void> {
  if (!sessionId) return;
  memSessions.delete(sessionId);
  if (isTursoConfigured()) {
    try {
      await dbRun('DELETE FROM oauth_sessions WHERE session_id = ?', [sha256Hex(sessionId)]);
    } catch {
      // ignore cleanup error
    }
  }
}

export function isLocalInsecure(req: Request): boolean {
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  return proto === 'http' && /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
}

export function cookieOptions(req: Request, maxAgeMs: number, path = '/') {
  const insecureLocal = isLocalInsecure(req);
  return {
    httpOnly: true,
    secure: !insecureLocal,
    sameSite: (insecureLocal ? 'lax' : 'none') as 'lax' | 'none',
    path,
    maxAge: maxAgeMs,
  };
}
