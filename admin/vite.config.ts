/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Static SPA: no server code, no secrets. In development /api/v1 is proxied to the local backend.
export default defineConfig({
  plugins: [react()],
  server: { port: 3001, proxy: { '/api/v1': { target: process.env.BACKEND_URL ?? 'http://localhost:4000', changeOrigin: false } } },
  build: { sourcemap: false, chunkSizeWarningLimit: 1500 },
  test: { environment: 'jsdom', include: ['src/**/*.test.ts'] },
});
