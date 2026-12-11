// The production server: `npm start` runs it after `npm run build`. `npm run dev` doesn't use it.
import express from 'express';

// `react-router-serve` does this for you. Without it an error goes to the browser with its stack,
// and React runs its development build. React picks its build when it is first imported, so
// React Router is imported after this line and not at the top.
process.env.NODE_ENV ??= 'production';
const { createRequestHandler } = await import('@react-router/express');

const port = Number(process.env.PORT) || 3000;
// This machine only unless HOST says otherwise, because the example has no sign-in.
const host = process.env.HOST || '127.0.0.1';

const app = express();
app.disable('x-powered-by');
// Vite puts a hash in the name of every file under assets/, so a browser may keep them.
app.use('/assets', express.static('build/client/assets', { immutable: true, maxAge: '1y' }));
app.use(express.static('build/client'));
// Everything else is React Router's: the page, its loader and action, and the resource routes.
app.use(createRequestHandler({ build: () => import('./build/server/index.js') }));
// Last: an error from anything above, such as a request whose Host header isn't a name. The
// terminal gets the error and the browser gets none of it.
app.use((error, _request, response, next) => {
  console.error(error);
  if (response.headersSent) return next(error);
  response.status(500).type('text').send('Unexpected Server Error');
});
app.listen(port, host, () => console.log(`http://${host}:${port}`));
