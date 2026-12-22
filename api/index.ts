import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../apps/kgn-academy/server.ts';
import { autoSeedTursoOnce } from '../apps/kgn-academy/server/tursoDb.ts';

let seedPromise: Promise<unknown> | null = null;

type ServerlessReq = IncomingMessage & {
  body?: unknown;
  _body?: boolean;
};

export default async function handler(req: ServerlessReq, res: ServerResponse) {
  if (!seedPromise) {
    seedPromise = autoSeedTursoOnce().catch((err) => {
      console.error('Turso auto-sync warning:', err instanceof Error ? err.message : String(err));
      seedPromise = null;
    });
  }
  await seedPromise;

  // Reuse pre-parsed JSON bodies provided by serverless runtimes
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    req._body = true;
  }

  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
