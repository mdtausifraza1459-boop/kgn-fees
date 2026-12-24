import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { z } from 'zod';
import { RPC_HANDLERS } from './server/endpoints.ts';
import {
  autoSeedTursoOnce,
  dbOne,
  dbRun,
  getSetting,
  getTableCounts,
  isTursoConfigured,
  seedFromImportedData,
  setSetting,
} from './server/tursoDb.ts';
import { deleteImageFromImageKit, isImageKitConfigured, isSafeImageUrl, uploadImageToImageKit } from './server/imagekit.ts';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  cookieOptions,
  createSession,
  deleteSession,
  getSession,
  isAdminPasswordConfigured,
  isAllowedRequestOrigin,
  PRIMARY_ADMIN_EMAIL,
  recordFailedLogin,
  SESSION_COOKIE_NAME,
  verifyPassword,
  verifyPrimaryAdminPassword,
} from './server/auth.ts';
import { requireAdmin } from './server/fees.ts';
import { ZiteError } from './src/shims/zite-backend.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(cookieParser());
app.use(express.json({ limit: '8mb' }));

// Security headers (omit X-Frame-Options because AI Studio preview runs inside an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function requireTrustedOrigin(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  if (!isAllowedRequestOrigin(origin, req)) {
    res.status(403).json({
      error: 'FORBIDDEN_ORIGIN',
      userFacingMessage: 'Request origin is not allowed.',
    });
    return;
  }
  next();
}

function sendError(res: Response, err: unknown) {
  if (err instanceof ZiteError) {
    const status =
      err.code === 'UNAUTHORIZED'
        ? 401
        : err.code === 'FORBIDDEN'
          ? 403
          : err.code === 'CONFLICT'
            ? 409
            : err.code === 'NOT_FOUND'
              ? 404
              : err.code === 'DATABASE_NOT_CONFIGURED' || err.code === 'IMAGEKIT_NOT_CONFIGURED'
                ? 503
                : 400;
    res.status(status).json({
      error: err.code,
      userFacingMessage: err.userFacingMessage || err.message,
    });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      userFacingMessage: 'Please check your input and try again.',
    });
    return;
  }
  console.error('[server error]', err instanceof Error ? err.message : err);
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    userFacingMessage: 'Something went wrong on the server. Please try again.',
  });
}

// ---------- Public Configuration & Branding ----------
app.get('/api/config/status', (_req, res) => {
  res.json({
    tursoConfigured: isTursoConfigured(),
    imagekitConfigured: isImageKitConfigured(),
    adminPasswordConfigured: isAdminPasswordConfigured(),
    primaryAdminEmail: PRIMARY_ADMIN_EMAIL,
  });
});

app.get('/api/media/public', async (_req, res) => {
  try {
    const url = await getSetting('school_logo_url');
    res.json({ logoUrl: isSafeImageUrl(url) ? url : '' });
  } catch {
    res.json({ logoUrl: '' });
  }
});

// ---------- Email + Password Authentication ----------
const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(200),
});

app.post('/api/auth/login', requireTrustedOrigin, async (req, res) => {
  let parsed: z.infer<typeof loginSchema>;
  try {
    parsed = loginSchema.parse(req.body ?? {});
  } catch {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      userFacingMessage: 'Please enter a valid email and password.',
    });
    return;
  }

  const email = parsed.email.toLowerCase();
  const rateKey = `${req.ip || 'ip'}|${email}`;
  const rate = checkLoginRateLimit(rateKey);
  if (!rate.allowed) {
    res.status(429).json({
      error: 'TOO_MANY_ATTEMPTS',
      userFacingMessage: `Too many failed attempts. Please wait ${Math.ceil(rate.retryAfterSec / 60)} minute(s) and try again.`,
    });
    return;
  }

  // 1. Primary Admin login (mdtausifraza1459@gmail.com) verified against server ADMIN_PASSWORD secret
  if (email === PRIMARY_ADMIN_EMAIL) {
    if (!isAdminPasswordConfigured()) {
      res.status(400).json({
        error: 'ADMIN_PASSWORD_NOT_SET',
        userFacingMessage: 'Admin password is not configured yet. Please set ADMIN_PASSWORD in Settings > Secrets.',
      });
      return;
    }
    if (!verifyPrimaryAdminPassword(parsed.password)) {
      recordFailedLogin(rateKey);
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        userFacingMessage: 'Invalid email or password.',
      });
      return;
    }
    clearLoginFailures(rateKey);
    const { sessionId, session } = await createSession({
      id: 'primary-admin',
      email: PRIMARY_ADMIN_EMAIL,
      name: 'Primary Admin',
      role: 'Super Admin',
    });
    res.cookie(SESSION_COOKIE_NAME, sessionId, cookieOptions(req, 7 * 24 * 60 * 60 * 1000, '/'));
    res.json({
      user: {
        id: session.id,
        email: session.email,
        name: session.name,
        role: session.role,
        isSuperAdmin: true,
      },
    });
    return;
  }

  // 2. Accounts created by Primary Admin (stored hashed in Turso admins table)
  if (!isTursoConfigured()) {
    recordFailedLogin(rateKey);
    res.status(401).json({
      error: 'INVALID_CREDENTIALS',
      userFacingMessage: 'Invalid email or password.',
    });
    return;
  }

  try {
    const account = await dbOne<{
      id: string;
      email: string;
      name: string;
      role: string;
      password_hash: string;
      is_active: number;
    }>(
      `SELECT id, email, COALESCE(name, '') AS name, COALESCE(role, 'Administrator') AS role,
              COALESCE(password_hash, '') AS password_hash, COALESCE(is_active, 1) AS is_active
       FROM admins WHERE LOWER(email) = ? LIMIT 1`,
      [email]
    );

    if (!account || Number(account.is_active ?? 1) !== 1 || !account.password_hash) {
      recordFailedLogin(rateKey);
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        userFacingMessage: 'Invalid email or password.',
      });
      return;
    }

    const ok = await verifyPassword(parsed.password, account.password_hash);
    if (!ok) {
      recordFailedLogin(rateKey);
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        userFacingMessage: 'Invalid email or password.',
      });
      return;
    }

    clearLoginFailures(rateKey);
    const { sessionId, session } = await createSession({
      id: account.id,
      email: account.email,
      name: account.name,
      role: account.role,
    });
    res.cookie(SESSION_COOKIE_NAME, sessionId, cookieOptions(req, 7 * 24 * 60 * 60 * 1000, '/'));
    res.json({
      user: {
        id: session.id,
        email: session.email,
        name: session.name,
        role: session.role,
        isSuperAdmin: false,
      },
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/auth/me', async (req, res) => {
  const session = await getSession(req.cookies?.[SESSION_COOKIE_NAME]);
  if (!session) {
    res.json({ user: null });
    return;
  }
  res.json({
    user: {
      id: session.id,
      email: session.email,
      name: session.name,
      role: session.role,
      isSuperAdmin: session.isSuperAdmin,
    },
  });
});

app.post('/api/auth/logout', requireTrustedOrigin, async (req, res) => {
  await deleteSession(req.cookies?.[SESSION_COOKIE_NAME]);
  res.clearCookie(SESSION_COOKIE_NAME, { ...cookieOptions(req, 0, '/'), maxAge: 0 });
  res.json({ ok: true });
});

// ---------- RPC API (All 23 App Endpoints) ----------
app.post('/api/rpc/:name', requireTrustedOrigin, async (req, res) => {
  try {
    const name = String(req.params.name ?? '');
    const handler = Object.prototype.hasOwnProperty.call(RPC_HANDLERS, name) ? RPC_HANDLERS[name] : undefined;
    if (!handler) {
      res.status(404).json({ error: 'NOT_FOUND', userFacingMessage: 'API action not found.' });
      return;
    }
    const session = await getSession(req.cookies?.[SESSION_COOKIE_NAME]);
    if (!session) {
      res.status(401).json({ error: 'UNAUTHORIZED', userFacingMessage: 'Please sign in to continue.' });
      return;
    }
    const parsedInput = handler.inputSchema.parse(req.body ?? {});
    const result = await handler.execute(parsedInput, session);
    res.json(result);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------- ImageKit Media Upload & Delete ----------
const mediaUploadSchema = z.object({
  target: z.enum(['logo', 'student']),
  studentId: z.string().optional(),
  fileName: z.string().min(1).max(160),
  dataUrl: z.string().min(32).max(7_500_000),
});

app.post('/api/media/upload', requireTrustedOrigin, async (req, res) => {
  try {
    const session = await getSession(req.cookies?.[SESSION_COOKIE_NAME]);
    await requireAdmin(session ?? undefined);
    if (!isTursoConfigured()) {
      throw new ZiteError({
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'Turso required before saving uploaded image URL',
        userFacingMessage: 'Please connect Turso database first so the uploaded image link can be saved.',
      });
    }
    const body = mediaUploadSchema.parse(req.body ?? {});

    if (body.target === 'logo') {
      const prevFileId = await getSetting('school_logo_file_id');
      const uploaded = await uploadImageToImageKit({
        dataUrl: body.dataUrl,
        fileName: body.fileName,
        folder: 'kgn-academy/logo',
      });
      await setSetting('school_logo_url', uploaded.url);
      await setSetting('school_logo_file_id', uploaded.fileId);
      if (prevFileId) await deleteImageFromImageKit(prevFileId);
      res.json({ url: uploaded.url });
      return;
    }

    if (!body.studentId) {
      res.status(400).json({ error: 'BAD_REQUEST', userFacingMessage: 'Student ID is required.' });
      return;
    }
    const st = await dbOne<{ id: string; photoFileId: string }>(
      'SELECT id, photoFileId FROM students WHERE id = ?',
      [body.studentId]
    );
    if (!st) {
      res.status(404).json({ error: 'NOT_FOUND', userFacingMessage: 'Student not found.' });
      return;
    }
    const uploaded = await uploadImageToImageKit({
      dataUrl: body.dataUrl,
      fileName: body.fileName,
      folder: 'kgn-academy/students',
    });
    await dbRun('UPDATE students SET photoUrl = ?, photoFileId = ? WHERE id = ?', [
      uploaded.url,
      uploaded.fileId,
      st.id,
    ]);
    if (st.photoFileId) await deleteImageFromImageKit(st.photoFileId);
    res.json({ url: uploaded.url });
  } catch (err) {
    sendError(res, err);
  }
});

app.delete('/api/media/student-photo/:studentId', requireTrustedOrigin, async (req, res) => {
  try {
    const session = await getSession(req.cookies?.[SESSION_COOKIE_NAME]);
    await requireAdmin(session ?? undefined);
    const studentId = String(req.params.studentId ?? '');
    const st = await dbOne<{ id: string; photoFileId: string }>(
      'SELECT id, photoFileId FROM students WHERE id = ?',
      [studentId]
    );
    if (!st) {
      res.status(404).json({ error: 'NOT_FOUND', userFacingMessage: 'Student not found.' });
      return;
    }
    await dbRun("UPDATE students SET photoUrl = '', photoFileId = '' WHERE id = ?", [st.id]);
    if (st.photoFileId) await deleteImageFromImageKit(st.photoFileId);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

// ---------- Turso Status & One-Click CSV Seed Import ----------
app.get('/api/admin/turso-status', async (req, res) => {
  try {
    const session = await getSession(req.cookies?.[SESSION_COOKIE_NAME]);
    await requireAdmin(session ?? undefined);
    if (!isTursoConfigured()) {
      res.json({ configured: false, counts: null });
      return;
    }
    const counts = await getTableCounts();
    res.json({ configured: true, counts });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/admin/seed-turso', requireTrustedOrigin, async (req, res) => {
  try {
    const session = await getSession(req.cookies?.[SESSION_COOKIE_NAME]);
    await requireAdmin(session ?? undefined);
    const inserted = await seedFromImportedData();
    const counts = await getTableCounts();
    res.json({ inserted, counts });
  } catch (err) {
    sendError(res, err);
  }
});

// ---------- Frontend Serving (Vite in dev, dist/ in prod) ----------
async function startServer() {
  if (!isProd) {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = await import(vitePkg);
    const vite = await createViteServer({
      root: fs.existsSync(path.resolve(__dirname, 'index.html')) ? __dirname : path.resolve(__dirname, '..'),
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = fs.existsSync(path.resolve(__dirname, 'dist'))
      ? path.resolve(__dirname, 'dist')
      : path.resolve(__dirname, '../dist');
    app.use(express.static(distDir, { index: false }));
    app.get(/.*/, (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KGN Academy server listening on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
    autoSeedTursoOnce()
      .then((res) => {
        if (!res.skipped) {
          console.log('Turso auto-sync complete:', JSON.stringify(res));
        }
      })
      .catch((err) => {
        console.error('Turso auto-sync warning:', err instanceof Error ? err.message : String(err));
      });
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export { app, autoSeedTursoOnce };
export default app;
