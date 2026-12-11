import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';

export default defineConfig({
  // This machine only, because the example has no sign-in.
  server: { host: '127.0.0.1', port: 3000 },
  // React's plugin comes after Start's.
  plugins: [tanstackStart(), viteReact()],
});
