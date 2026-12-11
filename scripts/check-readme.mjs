// Checks the generated parts of the README. Run with --write to update them.
// 1. The quickstart and the two "Fetching data on the server" snippets are copies of files in
//    apps/playground/src/examples, which the playground's typecheck compiles.
// 2. The Works with table has the versions pinned in each example's package.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { listExamples } from './examples/check.mjs';

const readmePath = new URL('../README.md', import.meta.url);
// Each README block of this name is a copy of the file of the same name.
const SNIPPETS = ['quickstart.tsx', 'prefetch-server.ts', 'prefetch-client.tsx'];
const write = process.argv.includes('--write');

// One row of the Works with table per folder under examples/, in this order: the link text, and
// the dependencies whose versions the row shows. React is added to every row.
const FRAMEWORKS = {
  vite: { label: 'Vite single-page app', shows: [['Vite', 'vite']] },
  next: { label: 'Next.js App Router', shows: [['Next.js', 'next']] },
  'tanstack-start': {
    label: 'TanStack Start',
    shows: [
      ['TanStack Start', '@tanstack/react-start'],
      ['Vite', 'vite'],
    ],
  },
  'react-router': {
    label: 'React Router framework mode',
    shows: [
      ['React Router', 'react-router'],
      ['Vite', 'vite'],
    ],
  },
};
const HEADER = ['Example app', 'Tested with', 'Needs Node.js'];

/** Where the text between two markers is, what it is now and what it should be. */
function findBlock(readme, name, content) {
  const [start, end] = [`<!-- ${name}:start -->`, `<!-- ${name}:end -->`];
  const [from, to] = [readme.indexOf(start), readme.indexOf(end)];
  if (from === -1 || to < from) {
    console.error(`README.md needs the ${start} and ${end} markers.`);
    return null;
  }
  return { before: readme.slice(from + start.length, to), start, content, from, to };
}

/** The Works with rows, one array of three cells per example. Adds to `problems`. */
function worksWithRows(problems) {
  const examples = listExamples();
  for (const name of examples) {
    if (!FRAMEWORKS[name]) {
      problems.push(
        `examples/${name} has no row in the README's Works with table. Add it to FRAMEWORKS in scripts/check-readme.mjs.`,
      );
    }
  }
  const rows = [];
  for (const [name, { label, shows }] of Object.entries(FRAMEWORKS)) {
    const where = `examples/${name}/package.json`;
    if (!examples.includes(name)) {
      problems.push(
        `FRAMEWORKS in scripts/check-readme.mjs lists "${name}", but examples/${name} isn't an example app. Remove the entry or restore the folder.`,
      );
      continue;
    }
    const pkg = JSON.parse(readFileSync(new URL(`../${where}`, import.meta.url), 'utf8'));
    const tested = [...shows, ['React', 'react']].map(([title, dependency]) => {
      const version = pkg.dependencies?.[dependency] ?? pkg.devDependencies?.[dependency];
      if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) {
        problems.push(
          `${where}: "${dependency}" is ${JSON.stringify(version)}. The Works with table needs an exact version, such as "1.2.3".`,
        );
      }
      return `${title} ${version}`;
    });
    const node = /^>=(\d+(?:\.\d+){0,2})$/.exec(pkg.engines?.node ?? '');
    if (!node) {
      problems.push(
        `${where}: "engines.node" is ${JSON.stringify(pkg.engines?.node)}. The Works with table needs it written like ">=22.12".`,
      );
    }
    rows.push([`[${label}](examples/${name})`, tested.join(', '), `${node?.[1]} or newer`]);
  }
  return rows;
}

/** A Markdown table with its columns padded the way Prettier pads them. */
function formatTable(rows) {
  const widths = HEADER.map((_, i) => Math.max(...rows.map((row) => row[i].length)));
  const line = (cells) => `| ${cells.map((cell, i) => cell.padEnd(widths[i])).join(' | ')} |`;
  return [line(rows[0]), line(widths.map((width) => '-'.repeat(width))), ...rows.slice(1).map(line)]
    .join('\n')
    .concat('\n');
}

/** A Markdown table's cells, trimmed, so that column padding doesn't count as a difference. */
function tableCells(markdown) {
  return markdown
    .trim()
    .split('\n')
    .map((row) =>
      row
        .replace(/^\s*\||\|\s*$/g, '')
        .split('|')
        .map((cell) => cell.trim().replace(/^-+$/, '-')),
    );
}

let readme = readFileSync(readmePath, 'utf8');
const problems = [];
const updates = [];

for (const file of SNIPPETS) {
  const path = `apps/playground/src/examples/${file}`;
  const [name, language] = file.split('.');
  const example = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').trimEnd();
  const block = findBlock(readme, name, `\n\n\`\`\`${language}\n${example}\n\`\`\`\n\n`);
  if (!block) process.exit(1);
  if (block.before !== block.content) {
    updates.push(block);
    problems.push(
      `The README's ${name} snippet differs from ${path}.\n` +
        'Edit the example, then run `pnpm check:readme --write`.',
    );
  }
}

const unfixable = [];
const rows = worksWithRows(unfixable);
const worksWith = findBlock(readme, 'works-with', `\n\n${formatTable([HEADER, ...rows])}\n`);
if (!worksWith) process.exit(1);
const section = /^## Works with$([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(readme)?.[1];
if (section === undefined) {
  unfixable.push('README.md needs a "## Works with" section.');
} else {
  for (const name of listExamples()) {
    if (!section.includes(`\`${name}\``)) {
      unfixable.push(
        `The README's Works with section doesn't mention \`${name}\`. Name every example folder there, in backticks.`,
      );
    }
  }
}
if (unfixable.length > 0) {
  for (const problem of unfixable) console.error(problem);
  process.exit(1);
}
if (
  JSON.stringify(tableCells(worksWith.before)) !== JSON.stringify(tableCells(worksWith.content))
) {
  updates.push(worksWith);
  problems.push(
    "The README's Works with table differs from the examples' package.json files.\n" +
      'Run `pnpm check:readme --write`.',
  );
}

if (updates.length === 0) {
  console.log('README snippets match the type-checked examples.');
  console.log("README Works with table matches the examples' package.json files.");
} else if (write) {
  // Later blocks first, so the earlier ones' positions stay right.
  for (const { start, content, from, to } of updates.sort((a, b) => b.from - a.from)) {
    readme = readme.slice(0, from + start.length) + content + readme.slice(to);
  }
  writeFileSync(readmePath, readme);
  console.log('Updated the README.');
} else {
  for (const problem of problems) console.error(problem);
  process.exit(1);
}
