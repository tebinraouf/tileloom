// Works out which files of @tileloom/react's ES module build a view-only dashboard downloads, for
// the budgets in .size-limit.mjs (decision 161). The list is read from the built files because
// chunk names contain a content hash. A reference this script can't classify stops the check: a
// file dropped from the list without anyone noticing would go unmeasured.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// `from './x.js'`, `import './x.js'` and `import('./x.js')`. Group 1 is `(` for the last form,
// group 3 the file name. The pattern is fixed; file names are compared as plain strings.
const reference = /(?:from|import(\()?)\s*(['"])\.\/([^'"\n]*)\2/g;
const cantTell = "Can't tell what a view-only dashboard downloads: packages/react/dist/";

/** How often `name` appears in `text`, not counting `<name>.map` in a source map comment. */
function mentions(text, name) {
  let count = 0;
  for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + name.length)) {
    if (!text.startsWith('.map', at + name.length)) count += 1;
  }
  return count;
}

/**
 * `initial` is index.js plus every file it reaches through static imports. Files behind
 * `import()` are not followed. `sharedLazy` is every chunk-*.js outside `initial`. Only regular
 * files directly in `distDir` are read, so a symlink is never followed.
 */
export function reactLoadFiles(distDir) {
  const names = readdirSync(distDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => entry.name);
  if (!names.includes('index.js')) {
    throw new Error(
      'packages/react/dist/index.js doesn\'t exist. Run "pnpm build" first; the size check reads the built files.',
    );
  }

  const initial = new Set(['index.js']);
  for (const file of initial) {
    const text = readFileSync(join(distDir, file), 'utf8');
    const references = [...text.matchAll(reference)].map((match) => ({
      name: match[3],
      dynamic: match[1] !== undefined,
    }));
    for (const { name } of references) {
      if (!names.includes(name)) {
        throw new Error(
          `${cantTell}${file} imports ./${name}, which isn't in dist. Run "pnpm build" again.`,
        );
      }
    }
    for (const name of names) {
      if (name === file) continue;
      const known = references.filter((found) => found.name === name);
      if (mentions(text, name) !== known.length) {
        throw new Error(
          `${cantTell}${file} mentions ${name} in a way that is neither a static import nor import(). Look at that line of the built file, then teach scripts/react-load-files.mjs the new form (decision 161).`,
        );
      }
      if (known.some((found) => !found.dynamic)) initial.add(name);
    }
  }

  return {
    initial: [...initial].sort(),
    sharedLazy: names.filter((name) => name.startsWith('chunk-') && !initial.has(name)).sort(),
  };
}
