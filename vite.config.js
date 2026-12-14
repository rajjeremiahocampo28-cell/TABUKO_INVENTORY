import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      // Forward database calls to the local SQLite server (Start Inventory.bat).
      '/api': {
        target: 'http://127.0.0.1:4173',
        changeOrigin: true
      }
    }
  },
  preview: {
    // Deployed builds have no local database server, so preview behaves the
    // same way (no /api proxy) — useful for testing real cloud-only devices.
    proxy: {}
  }
});
