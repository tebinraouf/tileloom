import { respond } from './http.ts';

// Any address under /api/ that has no route of its own, and /api itself. Without this file
// React Router would answer with its HTML "not found" page. PUT /api/dashboard lands here too:
// this example saves with the page's action.
const notFound = () => respond({ status: 404, body: { error: 'Not found.' } });

export { notFound as loader, notFound as action };
