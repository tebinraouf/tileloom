// Loaded with `node --import`: from then on every `react` and `react-dom` import or require, in
// tileloom's build and in its dependencies alike, gets the React 18 installed beside this file.
// Two Reacts in one process would break hooks, so the redirect has to catch all of them.
import module, { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// Read off the default export: naming it in the import would stop an older Node at this line
// with a syntax error, before the message below could be shown.
const { registerHooks } = module;
if (typeof registerHooks !== 'function') {
  throw new Error('This test needs module.registerHooks: use Node 22.15 or newer.');
}

const require18 = createRequire(import.meta.url);

// Node 24 and newer run these hooks for `require.resolve` too, so the lookup below comes back
// here. While it is under way the request goes on to Node's own resolver.
let resolving = false;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      resolving ||
      (specifier !== 'react' && specifier !== 'react-dom' && !/^react(-dom)?\//.test(specifier))
    ) {
      return nextResolve(specifier, context);
    }
    resolving = true;
    try {
      // The file itself, not a new starting folder: a CommonJS `require` ignores the latter.
      return { url: pathToFileURL(require18.resolve(specifier)).href, shortCircuit: true };
    } finally {
      resolving = false;
    }
  },
});
