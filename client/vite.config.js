import { defineConfig } from 'vite';

// Dev: vite on :5173 proxies the API to the node server on :8000.
// Prod: the server serves client/dist itself — same-origin, no proxy needed.
export default defineConfig({
  server: {
    proxy: {
      '/api': { target: 'http://localhost:8000' },
    },
  },
  build: { chunkSizeWarningLimit: 1600 },
});
