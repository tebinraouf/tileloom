// Puts 'use client'; on the first line of every JavaScript file the package's "exports" map
// points at, so a React Server Component can import the package directly (decisions 88, 99).
// Run from a package directory after tsup. tsup's `banner` can't do this: with treeshake on,
// Rollup drops a module-level directive. Shared and lazy chunks are left alone, because they're
// only reachable through an entry file. Name entries (`node add-use-client.mjs ./react`) to
// mark only those, when another entry must stay usable on the server.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const directive = "'use client';\n";
const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));

const only = process.argv.slice(2);
const files = Object.entries(pkg.exports ?? {})
  .filter(([key]) => only.length === 0 || only.includes(key))
  .map(([, entry]) => entry)
  .flatMap((entry) => [entry?.import?.default, entry?.require?.default])
  .filter((path) => typeof path === 'string' && /\.c?js$/.test(path));

if (files.length === 0) {
  console.error(`${pkg.name}: no .js or .cjs entry found under "exports" in package.json.`);
  process.exit(1);
}

for (const file of files) {
  if (!existsSync(file)) {
    console.error(`${pkg.name}: ${file} doesn't exist. Run tsup before this script.`);
    process.exit(1);
  }
  const code = readFileSync(file, 'utf8');
  if (code.startsWith(directive)) continue;
  writeFileSync(file, directive + code);

  // One more line at the top: a leading ';' in "mappings" moves every mapped line down by one.
  const mapFile = `${file}.map`;
  if (existsSync(mapFile)) {
    const map = JSON.parse(readFileSync(mapFile, 'utf8'));
    map.mappings = `;${map.mappings}`;
    writeFileSync(mapFile, JSON.stringify(map));
  }
}

console.log(`${pkg.name}: 'use client' is on ${files.length} entry files.`);
