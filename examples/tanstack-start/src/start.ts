import { createCsrfMiddleware, createStart } from '@tanstack/react-start';

// A server function is a POST or GET endpoint on this origin. This refuses a call to one that
// doesn't come from a page of this origin (it checks Sec-Fetch-Site, then Origin, then Referer).
// TanStack Start adds the same middleware by itself only while an app has no src/start.ts. It
// is written out here so the check is in view and is still there once this file has more in it.
const csrf = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' });

export const startInstance = createStart(() => ({ requestMiddleware: [csrf] }));
