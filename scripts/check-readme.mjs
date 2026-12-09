// Checks that the README's quickstart is a copy of apps/playground/src/examples/quickstart.tsx,
// which the playground's typecheck compiles. Run with --write to update the README.
import { readFileSync, writeFileSync } from 'node:fs';

const readmePath = new URL('../README.md', import.meta.url);
const examplePath = new URL('../apps/playground/src/examples/quickstart.tsx', import.meta.url);
const start = '<!-- quickstart:start -->';
const end = '<!-- quickstart:end -->';

const readme = readFileSync(readmePath, 'utf8');
const example = readFileSync(examplePath, 'utf8').trimEnd();
const from = readme.indexOf(start);
const to = readme.indexOf(end);
if (from === -1 || to < from) {
  console.error(`README.md needs the ${start} and ${end} markers.`);
  process.exit(1);
}

const block = `${start}\n\n\`\`\`tsx\n${example}\n\`\`\`\n\n`;
const updated = readme.slice(0, from) + block + readme.slice(to);

if (updated === readme) {
  console.log('README quickstart matches the type-checked example.');
} else if (process.argv.includes('--write')) {
  writeFileSync(readmePath, updated);
  console.log('Updated the README quickstart.');
} else {
  console.error(
    'The README quickstart differs from apps/playground/src/examples/quickstart.tsx.\n' +
      'Edit the example, then run `pnpm check:readme --write`.',
  );
  process.exit(1);
}
