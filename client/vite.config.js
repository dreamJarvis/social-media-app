import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the API runs on :5000 and Vite proxies to it, so the browser
// only ever talks to one origin (same as production, where the API serves the
// built client).
const API = process.env.API_PROXY_TARGET || 'http://localhost:5000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/graphql': API,
      '/api': API,
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    // React + Apollo Client + GraphQL is ~160 kB gzipped; that's expected.
    chunkSizeWarningLimit: 700,
  },
});
