# Contributing

## Setup

You need Node 22.15 or newer. We develop on Node 26, the current LTS (see `.nvmrc`) and pnpm 10 (`corepack enable` picks the right version).

```sh
pnpm install
pnpm build      # build all packages
pnpm dev        # run the playground
pnpm storybook  # run Storybook at http://localhost:6006
pnpm test       # run tests once
```

## Before you open a pull request

CI runs these checks. `pnpm verify` runs all of them in order and stops at the first failure:

```sh
pnpm format:check
pnpm check:readme
pnpm check:examples
pnpm lint
pnpm build
pnpm typecheck
pnpm test
pnpm size
```

`pnpm check:readme` fails if the README's quickstart no longer matches
`apps/playground/src/examples/quickstart.tsx`, which the typecheck compiles. Change the example,
then run `pnpm check:readme --write` to copy it into the README. It also fails if the README's
Works with table no longer shows the versions in the examples' `package.json` files; the same
command rewrites the table.

`pnpm check:examples` fails if an app under `examples/` breaks the contract in
[examples/README.md](examples/README.md): for example, its `shared/` folder differs from
another example's, or it has a lockfile.

`pnpm size` fails if a package goes over its budget in `.size-limit.mjs`. If an increase is
justified, raise the limit in the same PR and explain why in the description.

The `@tileloom/react initial load` entry counts what a view-only dashboard without a form tile
downloads: `dist/index.js` and the files it imports statically. `scripts/react-load-files.mjs`
works that list out from the built files, so run `pnpm build` first. Code that only the wizard, a
form tile or Edit filters needs belongs behind their `import()`. The files are measured as built,
and a chunk's file name is part of other files, so the figures can move by up to about 40 B when
a name changes.

## Tests

New behavior needs tests in the same pull request, and a bug fix needs a test that fails
without the fix. Tests sit next to the code as `*.test.ts` or `*.test.tsx` and run with Vitest.
CI fails if coverage drops below the thresholds in `vitest.config.ts`.

`packages/core/src/properties.test.ts` holds property-based tests: [fast-check](https://fast-check.dev)
generates the inputs, including malformed dashboard JSON. When one fails it prints a seed and a
shrunk counterexample; pass the seed to `fc.assert(..., { seed })` to replay it.

## Examples

The apps under `examples/` sit outside the pnpm workspace and use npm, so that a copy of one
folder works by itself. Don't add them to `pnpm-workspace.yaml` or commit a lockfile for them.
To build and test them against your working tree:

```sh
pnpm build
pnpm test:examples
```

This needs a Chromium for Playwright (`pnpm exec playwright install chromium`) and access to the
npm registry. It isn't part of `pnpm verify`, because it installs each example and drives it in
a browser; CI runs it on every push. A change that touches only `examples/` needs no changeset.

## Changesets and the changelog

The changelog is generated from changesets, so a change without one won't appear in it. Any
pull request that changes a published package needs a changeset, and CI fails without one:

```sh
pnpm changeset
```

Pick the bump type and write one or two sentences describing the change from a user's point of
view: what they can do now, or what behaves differently. The release adds your PR link and
GitHub username to the entry.

If the change is invisible to users (a refactor, a test), add an empty changeset instead:

```sh
pnpm changeset --empty
```

On release, each package's `CHANGELOG.md` is updated and a GitHub Release is published with
the same notes.

## Dependencies

- devDependencies are pinned to exact versions. `.npmrc` sets `save-exact=true`, so `pnpm add`
  does this for you.
- Runtime dependencies of `packages/*` use `^` ranges so host apps can dedupe them. Change the
  range by hand after adding one.
- Adding a runtime dependency affects every app that installs tileloom. Say in the PR why it's
  needed and what `pnpm size` reports before and after.

## Stories

Stories live next to the component they document, as `*.stories.tsx`, and use CSF 4
(`preview.meta()` and `meta.story()`). Longer guides go in `docs/storybook/*.mdx`. Storybook
runs the accessibility addon on every story and treats violations as errors, so fix them rather
than turning the check off.

## Style

- TypeScript strict mode. No `any` without a comment explaining why.
- Comments explain why the code does something, not what it does.
- Commit messages: imperative subject under 72 characters, no trailing period.
