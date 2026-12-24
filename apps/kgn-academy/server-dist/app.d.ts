import type { Express } from 'express';

export declare const app: Express;
export declare function autoSeedTursoOnce(): Promise<{
  skipped: boolean;
  inserted?: Record<string, number>;
  counts?: Record<string, number>;
}>;
export default app;
