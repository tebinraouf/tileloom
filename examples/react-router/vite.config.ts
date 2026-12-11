import { reactRouter } from '@react-router/dev/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // This machine only, because the example has no sign-in.
  server: { host: '127.0.0.1', port: 3000 },
  plugins: [reactRouter()],
  // Named so `npm run dev` prepares them before the first page. Left to find them by itself,
  // Vite does it while the first page loads, logs an error and loads the page again.
  optimizeDeps: {
    include: [
      '@tileloom/core',
      '@tileloom/react',
      '@tileloom/widgets',
      '@tileloom/widgets/line',
      'zod',
    ],
  },
});
