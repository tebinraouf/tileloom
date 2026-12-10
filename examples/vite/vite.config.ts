import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { handleApi } from './server/api.ts';
import { currentUser } from './shared/session.ts';

// In development the API runs inside Vite's dev server, so `npm run dev` is one process on one
// port. In production `server/main.ts` serves the same handler next to the built files.
const exampleApi: Plugin = {
  name: 'example-api',
  configureServer(server) {
    currentUser(); // Stops here, at start, when DEMO_USER isn't a user this example has.
    server.middlewares.use(handleApi);
  },
};

export default defineConfig({ plugins: [react(), exampleApi] });
