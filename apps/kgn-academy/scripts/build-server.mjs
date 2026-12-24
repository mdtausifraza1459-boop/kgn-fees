import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, '..');
const entry = path.join(appDir, 'server.ts');
const outfile = path.join(appDir, 'server-dist', 'app.mjs');

// Resolve esbuild through vite so no extra top-level dependency is required
const appRequire = createRequire(path.join(appDir, 'package.json'));
const vitePkgJson = appRequire.resolve('vite/package.json');
const viteRequire = createRequire(vitePkgJson);
const esbuild = viteRequire('esbuild');

fs.mkdirSync(path.dirname(outfile), { recursive: true });

await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  sourcemap: false,
  logLevel: 'info',
  outfile,
  banner: {
    js: '// Auto-generated compiled server bundle for Vercel/Node ESM deployment. Do not edit manually.',
  },
});

console.log(`Built server bundle: ${path.relative(process.cwd(), outfile)}`);
