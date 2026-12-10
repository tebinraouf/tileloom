import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { currentUser, type User } from '../shared/session.ts';
import { handleApi } from './api.ts';

// The production server: `npm run build`, then `npm start`. It serves the built page from dist/
// and the API from the same handler the dev server uses.

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  fail(`PORT is "${process.env.PORT}". Use a number from 1 to 65535.`);
}
// This example has no sign-in, so it only listens on this machine unless you set HOST.
const host = process.env.HOST || '127.0.0.1';

let user: User;
try {
  user = currentUser();
} catch (error) {
  fail((error as Error).message);
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// Every file in dist/ is listed once, at start, and a request is a lookup in that list. No file
// path is ever built from a request, so a request can't reach outside dist/.
const dist = path.resolve('dist');
if (!existsSync(path.join(dist, 'index.html'))) {
  fail('There\'s no build in dist/. Run "npm run build" first, or use "npm run dev".');
}
const files = new Map<string, { file: string; type: string; size: number }>();
for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = path.join(entry.parentPath, entry.name);
  files.set(`/${path.relative(dist, file).split(path.sep).join('/')}`, {
    file,
    type: TYPES[path.extname(file)] ?? 'application/octet-stream',
    size: statSync(file).size,
  });
}

const server = createServer((req, res) => {
  void handleApi(req, res, () => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    // The page is a single-page app: any address that isn't a file gets index.html.
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    const name = files.has(pathname) ? pathname : '/index.html';
    const found = files.get(name)!;
    res.writeHead(200, {
      'Content-Type': found.type,
      'Content-Length': found.size,
      'X-Content-Type-Options': 'nosniff',
      // Vite puts a hash of the content in the name of every file under /assets/.
      'Cache-Control': name.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    });
    if (req.method === 'HEAD') res.end();
    else {
      createReadStream(found.file)
        .on('error', () => res.destroy())
        .pipe(res);
    }
  });
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EADDRINUSE') throw error;
  fail(
    `Port ${port} is already in use. Stop the other program, or pick another port: ` +
      `PORT=${port === 3000 ? 3001 : port + 1} npm start`,
  );
});
server.listen(port, host, () => {
  console.log(`Example server on http://${host}:${port} (signed in as ${user.name}, ${user.role})`);
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
  });
}
