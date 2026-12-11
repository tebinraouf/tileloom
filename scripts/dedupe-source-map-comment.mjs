// Leaves one `//# sourceMappingURL` comment at the end of every JavaScript file in ./dist, chunks
// and subfolders included (decision 153). Run from a package directory right after tsup. tsup 9
// with `treeshake: true` writes two identical ones: its tree-shaking plugin bundles each chunk
// again with Rollup, Rollup ends the code with the comment, and tsup then adds its own. This keeps
// tsup's, the last one. Only the comment lines that end the file count, so a line that looks like
// the comment inside a string stays. Delete this script once a tsup build ends each file with one
// comment.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const prefix = '//# sourceMappingURL=';
// The comment lines that end the file: group 1 is all but the last, group 2 the last.
const trailing = /((?:^\/\/# sourceMappingURL=.*\r?\n)*)(^\/\/# sourceMappingURL=.*)\s*(?![\s\S])/m;
const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));

const files = existsSync('dist')
  ? readdirSync('dist', { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.[cm]?js$/.test(entry.name))
      .map((entry) => `${entry.parentPath}/${entry.name}`)
  : [];

if (files.length === 0) {
  console.error(`${pkg.name}: no built files in dist. Run tsup before this script.`);
  process.exit(1);
}

// Every file is checked before any is written, so a failure changes nothing.
const fixed = new Map();
for (const file of files) {
  const code = readFileSync(file, 'utf8');
  const run = trailing.exec(code);
  if (!run || run[1] === '') continue;
  const names = `${run[1]}${run[2]}`
    .trim()
    .split(/\r?\n/)
    .map((line) => line.slice(prefix.length));
  if (new Set(names).size > 1) {
    console.error(
      `${pkg.name}: ${file} has sourceMappingURL comments that name different files ` +
        `(${names.join(', ')}). Not guessing which is right; check the tsup build.`,
    );
    process.exit(1);
  }
  fixed.set(file, code.slice(0, run.index) + code.slice(run.index + run[1].length));
}

for (const [file, code] of fixed) writeFileSync(file, code);

console.log(
  fixed.size === 0
    ? `${pkg.name}: found no duplicates. tsup may have fixed this; the script can go (decision 153).`
    : `${pkg.name}: removed a duplicate sourceMappingURL comment from ${fixed.size} ${fixed.size === 1 ? 'file' : 'files'}.`,
);
