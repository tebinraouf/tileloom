// Works out which files of @tileloom/react's ES module build a view-only dashboard downloads, for
// the budgets in .size-limit.mjs (decision 168). The list is read from the built files because
// chunk names contain a content hash. A reference this script can't classify stops the check: a
// file dropped from the list without anyone noticing would go unmeasured. `loadFiles` does the
// same for any entry of any package's dist, which tests/build-output.test.ts uses to check what
// each widget entry loads at first (decision 196).
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// `from './x.js'`, `import './x.js'` and `import('./x.js')`. Group 1 is `(` for the last form,
// group 3 the file name. The lookbehind keeps out a longer name that ends in one of the keywords,
// such as `myimport(` or `loader.import(`. The pattern is fixed; file names are compared as plain
// strings.
const reference = /(?<![\w$.])(?:from|import(\()?)\s*(['"])\.\/([^'"\n]*)\2/g;

/** How often `name` appears in `text`, not counting `<name>.map` in a source map comment. */
function mentions(text, name) {
  let count = 0;
  for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + name.length)) {
    if (!text.startsWith('.map', at + name.length)) count += 1;
  }
  return count;
}

/**
 * `initial` is `entry` plus every file it reaches through static imports. Files behind
 * `import()` are not followed; `lazy` lists the ones the initial files name that way. Only
 * regular files directly in `distDir` are read, so a symlink is never followed. `shown` is how
 * messages name the folder, and `what` what the initial files are.
 */
export function loadFiles(
  distDir,
  {
    entry = 'index.js',
    shown = 'packages/react/dist',
    what = 'a view-only dashboard downloads',
  } = {},
) {
  const cantTell = `Can't tell what ${what}: ${shown}/`;
  // Checked before the folder is read, so a missing dist gets the same message.
  if (!lstatSync(join(distDir, entry), { throwIfNoEntry: false })?.isFile()) {
    throw new Error(
      `${shown}/${entry} doesn't exist. Run "pnpm build" first; the size check reads the built files.`,
    );
  }
  const names = readdirSync(distDir, { withFileTypes: true })
    .filter((file) => file.isFile() && file.name.endsWith('.js'))
    .map((file) => file.name);

  const initial = new Set([entry]);
  const lazy = new Set();
  for (const file of initial) {
    const text = readFileSync(join(distDir, file), 'utf8');
    const references = [...text.matchAll(reference)].map((match) => ({
      name: match[3],
      dynamic: match[1] !== undefined,
    }));
    for (const { name } of references) {
      if (names.includes(name)) continue;
      // A stylesheet or a file in a subfolder is not missing, so building again would not help.
      throw new Error(
        `${cantTell}${file} imports ./${name}, which ` +
          (name.endsWith('.js') && !name.includes('/')
            ? 'isn\'t in dist. Run "pnpm build" again.'
            : 'is not a .js file directly in dist, and the script follows nothing else. Look at that line of the built file, then teach scripts/react-load-files.mjs this kind of file (decision 168).'),
      );
    }
    for (const name of names) {
      if (name === file) continue;
      const known = references.filter((found) => found.name === name);
      if (mentions(text, name) !== known.length) {
        throw new Error(
          `${cantTell}${file} mentions ${name} in a way that is neither a static import nor import(). Look at that line of the built file, then teach scripts/react-load-files.mjs the new form (decision 168).`,
        );
      }
      if (known.some((found) => !found.dynamic)) initial.add(name);
      else if (known.length) lazy.add(name);
    }
  }

  return {
    initial: [...initial].sort(),
    lazy: [...lazy].filter((name) => !initial.has(name)).sort(),
    names,
  };
}

/**
 * `initial` is index.js plus every file it reaches through static imports. `sharedLazy` is every
 * chunk-*.js outside `initial`.
 */
export function reactLoadFiles(distDir) {
  const { initial, names } = loadFiles(distDir);
  return {
    initial,
    sharedLazy: names.filter((name) => name.startsWith('chunk-') && !initial.includes(name)).sort(),
  };
}
