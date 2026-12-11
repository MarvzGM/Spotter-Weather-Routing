// The app's build (index.html → src/main.tsx) and the dev server. In dev, /api goes to the local Django server
// (same origin as on Vercel, so the client never needs a base URL or CORS).
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export const DEV_PORT = 5173;
/** Where /api goes in dev and preview; API_TARGET in the environment points it elsewhere (e.g. a live-mode server). */
export const API_TARGET = process.env.API_TARGET || 'http://127.0.0.1:8000';
/** The built entry script's path prefix (dist/assets/entry-<hash>.js). */
export const ENTRY_PREFIX = 'assets/entry-';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: DEV_PORT,
    strictPort: true,
    proxy: { '/api': { target: API_TARGET, changeOrigin: false } },
  },
  preview: {
    host: '127.0.0.1',
    port: DEV_PORT + 1,
    strictPort: true,
    proxy: { '/api': { target: API_TARGET, changeOrigin: false } },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    // The entry script always runs before any lazy page, yet Vite listed it in the lazy pages' preloads; Safari then
    // warned "preloaded … but not used" on every lazy load. The entry gets its own name so it can be left out.
    rollupOptions: { output: { entryFileNames: `${ENTRY_PREFIX}[hash].js` } },
    modulePreload: { resolveDependencies: (_file, deps) => deps.filter((d) => !d.startsWith(ENTRY_PREFIX)) },
  },
});
