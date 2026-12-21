import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  build: {
    target: 'esnext',
    sourcemap: false,
    reportCompressedSize: false,
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    cors: true,
    allowedHosts: true,
    hmr: {
      overlay: false,
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@project/components': path.resolve(__dirname, './src/shims/components'),
      'zitejs/auth': path.resolve(__dirname, './src/shims/zite-auth.tsx'),
      'zitejs/api': path.resolve(__dirname, './src/shims/zite-api.ts'),
      'zitejs/backend': path.resolve(__dirname, './src/shims/zite-backend.ts'),
      'zitejs/db': path.resolve(__dirname, './src/shims/zite-db.ts'),
    },
  },
});
