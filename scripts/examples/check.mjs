// Checks every app under examples/ against the contract in examples/README.md, by reading files
// only: no install, no network. `pnpm verify` and CI run it. The browser test is test.mjs.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const SHARED_HEADER =
  '// The same in every tileloom example (examples/*/shared). Nothing here is specific to a framework.';
const LOCKFILES = [
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
];

/** The folders under examples/ that are example apps. */
export function listExamples() {
  const dir = path.join(root, 'examples');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith('.') &&
        !entry.name.startsWith('_') &&
        existsSync(path.join(dir, entry.name, 'package.json')),
    )
    .map((entry) => entry.name)
    .sort();
}

/**
 * The version each published @tileloom package has in this commit, by package name. A private
 * package (`@tileloom/app` until it's released) isn't on npm, so no example can install it.
 */
export function workspaceVersions() {
  const versions = {};
  for (const folder of readdirSync(path.join(root, 'packages'))) {
    const file = path.join(root, 'packages', folder, 'package.json');
    if (!existsSync(file)) continue;
    const { name, version, private: unpublished } = JSON.parse(readFileSync(file, 'utf8'));
    if (!unpublished) versions[name] = version;
  }
  return versions;
}

const parts = (version) => version.split('.').map(Number);
const newer = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

/** The files under a folder, as paths relative to it. */
function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)))
    .sort();
}

function checkPackage(name, problems) {
  const where = `examples/${name}/package.json`;
  const pkg = JSON.parse(readFileSync(path.join(root, where), 'utf8'));
  if (!existsSync(path.join(root, 'examples', name, 'README.md'))) {
    problems.push(`examples/${name} has no README.md. Every example explains itself.`);
  }
  if (pkg.private !== true) {
    problems.push(`${where} needs "private": true, so the example can't be published by mistake.`);
  }
  for (const script of ['build', 'start']) {
    if (typeof pkg.scripts?.[script] !== 'string') {
      problems.push(
        `${where} has no "${script}" script. Every example needs "build" and "start" (see examples/README.md).`,
      );
    }
  }
  const versions = workspaceVersions();
  const ranges = new Set();
  const dependencies = { ...pkg.devDependencies, ...pkg.dependencies };
  for (const [dependency, spec] of Object.entries(dependencies)) {
    if (/^(workspace|file|link):/.test(spec)) {
      problems.push(
        `${where}: "${dependency}" is "${spec}". An example installs from npm, the way a copy of it would.`,
      );
      continue;
    }
    if (!dependency.startsWith('@tileloom/')) continue;
    const range = /^>=(\d+\.\d+\.\d+) <1$/.exec(spec);
    if (!range) {
      problems.push(
        `${where}: "${dependency}" is "${spec}". Write it as ">=A.B.C <1" so a fresh copy gets the newest 0.x.`,
      );
      continue;
    }
    ranges.add(spec);
    const built = versions[dependency];
    if (!built) {
      problems.push(`${where}: "${dependency}" isn't a package in packages/.`);
    } else if (newer(range[1], built)) {
      problems.push(
        `${where}: "${dependency}" asks for >=${range[1]} but this commit builds ${built}.`,
      );
    }
  }
  if (ranges.size > 1) {
    problems.push(
      `${where}: the @tileloom packages have different ranges (${[...ranges].join(', ')}). Use one range for all of them.`,
    );
  }
}

function checkLockfiles(problems) {
  const tracked = execFileSync('git', ['ls-files', 'examples'], { cwd: root, encoding: 'utf8' });
  for (const file of tracked.split('\n')) {
    if (LOCKFILES.includes(path.basename(file))) {
      problems.push(`${file} is committed. Examples have no lockfile (see docs/decisions.md).`);
    }
  }
}

function checkShared(examples, problems) {
  const [first, ...rest] = examples;
  const folder = (name) => path.join(root, 'examples', name, 'shared');
  const expected = filesUnder(folder(first));
  for (const name of examples) {
    const files = filesUnder(folder(name));
    if (files.length === 0) {
      problems.push(
        `examples/${name} has no shared/ folder. Copy it from another example (see examples/README.md).`,
      );
    }
    for (const file of files) {
      const text = readFileSync(path.join(folder(name), file), 'utf8');
      if (!text.startsWith(`${SHARED_HEADER}\n`)) {
        problems.push(
          `examples/${name}/shared/${file} must start with this line: ${SHARED_HEADER}`,
        );
      }
    }
  }
  for (const name of rest) {
    const files = filesUnder(folder(name));
    for (const file of new Set([...expected, ...files])) {
      const [a, b] = [path.join(folder(first), file), path.join(folder(name), file)];
      const [here, there] = [`examples/${first}/shared/${file}`, `examples/${name}/shared/${file}`];
      if (!existsSync(a)) {
        problems.push(
          `${there} has no copy at ${here}. shared/ must be the same in every example: copy the change to each.`,
        );
      } else if (!existsSync(b)) {
        problems.push(
          `${here} has no copy at ${there}. shared/ must be the same in every example: copy the change to each.`,
        );
      } else if (!readFileSync(a).equals(readFileSync(b))) {
        problems.push(
          `${there} differs from ${here}. shared/ must be the same in every example: copy the change to each.`,
        );
      }
    }
  }
  return expected.length;
}

function main() {
  const examples = listExamples();
  if (examples.length === 0) {
    console.log('examples: none found');
    return;
  }
  const problems = [];
  for (const name of examples) checkPackage(name, problems);
  checkLockfiles(problems);
  const shared = checkShared(examples, problems);
  if (problems.length > 0) {
    for (const problem of problems) console.error(problem);
    process.exit(1);
  }
  console.log(`examples: ${examples.join(', ')} ok (shared/ has ${shared} files)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
