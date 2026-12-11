import { createFileRoute } from '@tanstack/react-router';
import { respond } from './-http.ts';

// Any address under /api/ that has no route of its own, and /api itself. Without this file
// TanStack Start would answer with its HTML "not found" page. PUT /api/dashboard lands here
// too: this example saves with a server function.
export const Route = createFileRoute('/api/$')({
  server: { handlers: { ANY: () => respond({ status: 404, body: { error: 'Not found.' } }) } },
});
