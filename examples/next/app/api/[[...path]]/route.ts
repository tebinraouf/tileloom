import { respond } from '@/app/api/http.ts';

// Any address under /api/ that has no route of its own, and /api itself (the double brackets).
// Without this file Next.js would answer with its HTML "not found" page.
const notFound = () => respond({ status: 404, body: { error: 'Not found.' } });

// One function under five method names.
export {
  notFound as GET,
  notFound as POST,
  notFound as PUT,
  notFound as PATCH,
  notFound as DELETE,
};
