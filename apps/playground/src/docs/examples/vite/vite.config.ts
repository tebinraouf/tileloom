import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // In development, requests to /api go to your API. The browser only ever talks to Vite's
    // address, so cookies are sent and there is no CORS to set up.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
