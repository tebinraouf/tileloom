// Prints the notes for one release: each package's CHANGELOG.md section for that version.
// Usage: node scripts/release-notes.mjs [version]  (defaults to @tileloom/core's version)
import { readFileSync } from 'node:fs';

const packages = ['core', 'react', 'widgets'];
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const version = process.argv[2] ?? JSON.parse(read('packages/core/package.json')).version;

const sections = packages.flatMap((name) => {
  let changelog;
  try {
    changelog = read(`packages/${name}/CHANGELOG.md`);
  } catch {
    return [];
  }
  const start = changelog.indexOf(`\n## ${version}\n`);
  if (start === -1) return [];
  const rest = changelog.slice(start + `\n## ${version}\n`.length);
  const end = rest.search(/\n## /);
  const body = (end === -1 ? rest : rest.slice(0, end))
    // Dependency bumps between the fixed packages say nothing new.
    .replace(/^- Updated dependencies \[[^\]]*\]\n/gm, '')
    .replace(/^ {2}- @tileloom\/[\w-]+@[\w.-]+\n/gm, '')
    .replace(/^### Patch Changes\n+(?=###|$)/gm, '')
    .trim();
  return body ? [`## @tileloom/${name}\n\n${body}`] : [];
});

if (sections.length === 0) {
  console.error(`No changelog entries found for ${version}.`);
  process.exit(1);
}
console.log(sections.join('\n\n'));
