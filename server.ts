import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load local gitignored env files if present (never overrides existing process.env secrets)
const envLocalPath = path.resolve(__dirname, '.env.local');
const envPath = path.resolve(__dirname, '.env');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
}
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const PORT = Number(process.env.PORT) || 3000;
const DIST_DIR = path.resolve(__dirname, 'dist');
const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' ||
  process.env.npm_lifecycle_event === 'start' ||
  (!process.execArgv.some((arg) => arg.includes('tsx')) &&
    process.env.npm_lifecycle_event !== 'dev' &&
    fs.existsSync(path.join(DIST_DIR, 'index.html')));
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 12;

// Signing secret from environment or ephemeral in-memory 256-bit key
const SESSION_SECRET: Buffer = process.env.SESSION_SECRET?.trim()
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET.trim()).digest()
  : crypto.randomBytes(32);

interface ClaimedManagerCredential {
  username: string;
  saltHex: string;
  hashHex: string;
}

interface ManagerTokenPayload {
  sub: string;
  jti: string;
  exp: number;
}

// One-time in-memory fallback claim when MANAGER_USERNAME / MANAGER_PASSWORD env secrets are not yet set.
// Any configured process.env.MANAGER_USERNAME + MANAGER_PASSWORD always overrides this.
let claimedCredential: ClaimedManagerCredential | null = null;

// Revoked token IDs (auto-pruned when expired)
const revokedTokens = new Map<string, number>();

// Basic per-IP sliding window rate limiter for auth endpoints
const authAttempts = new Map<string, { count: number; resetAt: number }>();

function normalizeSecretValue(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function getEnvCredentials(): { username: string; password: string } | null {
  const username = normalizeSecretValue(process.env.MANAGER_USERNAME);
  const password = normalizeSecretValue(process.env.MANAGER_PASSWORD);
  if (username.length > 0 && password.length > 0) {
    return { username, password };
  }
  return null;
}

function getAuthMode(): 'env' | 'claimed' | 'unconfigured' | 'locked' {
  if (getEnvCredentials()) return 'env';
  if (IS_PRODUCTION) return 'locked';
  if (claimedCredential) return 'claimed';
  return 'unconfigured';
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function hashPasswordScrypt(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
}

function verifyPasswordScrypt(password: string, saltHex: string, expectedHashHex: string): boolean {
  const derived = hashPasswordScrypt(password, saltHex);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signManagerToken(username: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload: ManagerTokenPayload = {
    sub: username,
    jti: crypto.randomBytes(16).toString('hex'),
    exp: expiresAt,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return { token: `${encodedPayload}.${signature}`, expiresAt };
}

function pruneRevokedTokens(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= now) {
      revokedTokens.delete(jti);
    }
  }
}

function verifyManagerToken(authHeader: string | undefined): ManagerTokenPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as ManagerTokenPayload;
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp <= Date.now()) return null;
    pruneRevokedTokens();
    if (revokedTokens.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function checkRateLimit(req: Request): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function resetRateLimit(req: Request): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  authAttempts.delete(ip);
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Check manager credential configuration and current Bearer token validity
  app.get('/api/manager/status', (req: Request, res: Response) => {
    const mode = getAuthMode();
    const session = verifyManagerToken(req.headers.authorization);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      mode,
      configured: mode === 'env' || mode === 'claimed',
      authenticated: Boolean(session),
      username: session?.sub ?? null,
    });
  });

  // One-time first-run manager setup (dev preview only; permanently disabled in production or once configured)
  app.post('/api/manager/setup', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(req)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
      return;
    }

    const mode = getAuthMode();
    if (mode === 'locked') {
      res.status(403).json({
        error:
          'Public manager setup is disabled on the published site. Configure MANAGER_USERNAME and MANAGER_PASSWORD in Settings -> Secrets and republish.',
      });
      return;
    }

    if (mode !== 'unconfigured') {
      res.status(409).json({
        error: 'Manager credentials are already configured. Please sign in instead.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (username.length < 3 || username.length > 64) {
      res.status(400).json({ error: 'Manager username must be between 3 and 64 characters.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Manager password must be at least 6 characters.' });
      return;
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasswordScrypt(password, saltHex).toString('hex');
    claimedCredential = { username, saltHex, hashHex };
    resetRateLimit(req);

    const { token, expiresAt } = signManagerToken(username);
    res.status(201).json({
      token,
      username,
      expiresAt,
      mode: 'claimed',
    });
  });

  // Server-side manager login (env secrets always override claimed fallback hash)
  app.post('/api/manager/login', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkRateLimit(req)) {
      res.status(429).json({ error: 'Too many login attempts. Please try again later.' });
      return;
    }

    const mode = getAuthMode();
    if (mode === 'locked') {
      res.status(503).json({
        code: 'not_configured',
        error:
          'Manager login is locked on this published site until MANAGER_USERNAME and MANAGER_PASSWORD are configured in Secrets.',
      });
      return;
    }
    if (mode === 'unconfigured') {
      res.status(409).json({
        code: 'setup_required',
        error: 'Manager credentials have not been set up yet.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password.trim() : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Enter both username and password.' });
      return;
    }

    const envCreds = getEnvCredentials();
    let valid = false;
    let resolvedUsername = username;

    if (envCreds) {
      const userMatches = constantTimeStringEqual(
        username.toLowerCase(),
        envCreds.username.toLowerCase()
      );
      const passMatches = constantTimeStringEqual(password, envCreds.password);
      valid = userMatches && passMatches;
      resolvedUsername = envCreds.username;
    } else if (claimedCredential) {
      const userMatches = constantTimeStringEqual(
        username.toLowerCase(),
        claimedCredential.username.toLowerCase()
      );
      const passMatches = verifyPasswordScrypt(
        password,
        claimedCredential.saltHex,
        claimedCredential.hashHex
      );
      valid = userMatches && passMatches;
      resolvedUsername = claimedCredential.username;
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid manager username or password.' });
      return;
    }

    resetRateLimit(req);
    const { token, expiresAt } = signManagerToken(resolvedUsername);
    res.json({
      token,
      username: resolvedUsername,
      expiresAt,
      mode,
    });
  });

  // Revoke current manager Bearer token
  app.post('/api/manager/logout', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = verifyManagerToken(req.headers.authorization);
    if (session) {
      revokedTokens.set(session.jti, session.exp);
    }
    res.json({ ok: true });
  });

  // Ensure unknown /api/* routes return JSON 404 rather than SPA HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Katsu server listening on http://0.0.0.0:${PORT}`);
    console.log(`To access the Ordering website go to http://localhost:${PORT}`);
  });
}

void startServer();
