# WIP notes: count what a view-only dashboard downloads

Roadmap item (ROADMAP.md, '## Next'): "The `@tileloom/react initial load` budget has about 150 B
left, and its total moves by about 40 B when a chunk's file name changes, with the same code
shipped (decision 158). Its glob also counts the chunk the wizard and the form tile share, which
a view-only dashboard never loads (decision 80). Count what a view-only dashboard downloads"

Skipped before it, for the owner: "Host input components in the filter bar, the Edit filters
dialog and the dashboard settings dialog" needs a size budget decision (Edit filters chunk has
about 40 B left), and the server-data examples item waits for the release with
`@tileloom/core/queries` on npm.

## Status

- [x] Design spec (2026-12-12)
- [x] Engineer (2026-12-12): built to spec; sizes 13,132 B and 1,207 B as expected; no changeset
- [x] Review round 1 (2026-12-12): CHANGES REQUIRED, one blocking finding
- [x] Engineer, round 2 (2026-12-12): all seven findings handled; deviations: lookbehind instead of \\b (finding 4), decision 161 quotes 4,000 re-rolls with wider ranges (finding 7), own wording for the non-.js reference message (finding 5)
- [ ] Review round 2

Review rounds used: 1 of 3.

## Design spec

Non-UI item: it changes the size config, adds one small script and its tests, and updates docs.
No published file changes.

### 1. What is in the real build

`packages/react/dist` ES module files, with the Brotli quality 11 sizes `@size-limit/file` reports:

| File                                                                        | Raw    | Brotli | Reached from `index.js`                |
| --------------------------------------------------------------------------- | ------ | ------ | -------------------------------------- |
| `index.js`                                                                  | 51,683 | 11,770 | entry                                  |
| `chunk-775O6UGM.js` (`defineWidgetType`, `formWidget`)                      | 858    | 456    | static                                 |
| `chunk-GWXMVBAP.js` (`Message`, `isDev`, `sourceKey`)                       | 937    | 447    | static                                 |
| `chunk-PQ47Q2TZ.js` (context, `cn`, class strings)                          | 1,124  | 459    | static                                 |
| `chunk-IRCHVAU3.js` (`FieldInput`, `checkValue`, `collect`, `initialValue`) | 4,156  | 1,207  | only through lazy files                |
| `AddWidgetDialog-DWPJ4D2R.js`                                               | 31,474 | 7,095  | `import()` in `index.js`               |
| `EditFiltersDialog-GORRUXTW.js`                                             | 15,926 | 4,458  | `import()` in `index.js`               |
| `FormTile-BH2SY62W.js`                                                      | 13,222 | 3,650  | `import()` in `chunk-775O6UGM.js`      |
| `HostField-46CH6JDE.js`                                                     | 6,047  | 1,941  | `import()` in the wizard and form tile |

- Today's entry (`index.js` plus `chunk-*.js`) measures 14,339 B of 14,500 B: headroom 161 B.
- The over-count is `chunk-IRCHVAU3.js`, 1,207 B. It is statically imported by three lazy files:
  the wizard, the form tile and `EditFiltersDialog` (the roadmap and decision 80 name two).
- The CJS build is one unsplit `index.cjs`, so this is about the ES module build only.
- Size-limit prints "with all dependencies, minified and brotlied" under these entries although
  the files are unminified. That is size-limit's wording; leave it.

### 2. Definition

**Initial load** is `packages/react/dist/index.js` plus every `.js` file in that folder reachable
from it through static `import … from`, `export … from` or `import './x.js'` statements, followed
transitively. A file reached only through `import()` is not in it, and neither is anything that
file imports statically. Today: `index.js` and the three static chunks, **13,132 B**.

**Shared lazy chunks** are every `chunk-*.js` in the folder that is not in the initial load.
Today: `chunk-IRCHVAU3.js`, **1,207 B**. The rule is general, so a new chunk shared between lazy
files lands here by itself.

### 3. How the list is derived

A JS config plus one small script, no new dependency. Size-limit 14.3.0 already searches for
`.size-limit.mjs`.

- Rename `.size-limit.json` to `.size-limit.mjs` with `export default [ … ]`. Every other entry
  keeps its name, path, ignore list and limit unchanged.
- Add `scripts/react-load-files.mjs` exporting one function, e.g. `reactLoadFiles(distDir)`,
  returning `{ initial: string[], sharedLazy: string[] }`, with fixture tests in
  `tests/build-output.test.ts` as the other scripts have. The config calls it once and maps the
  names to `packages/react/dist/<name>`.
- The script walks from `index.js`. For each file it reads, it looks at every other `.js` name in
  the folder and counts the mentions of that name in the text, ignoring `<name>.map`. Each mention
  must be either a static form (`from './<name>'` or `import './<name>'`) or a dynamic form
  (`import('./<name>')`). Static mentions are followed, dynamic ones are not, anything else is an
  error.
- No file names are written down, so new hashes need no edit, and a reference in a shape the
  script does not know stops the check instead of dropping a file from the count.

Rejected: a test that pins a hand-written list (edit on every hash change); measuring in a test
with `node:zlib` (moves a budget out of `pnpm size`); hash-free chunk names (changes published
files); the `typescript` package's `preProcessFile` (does not separate static from dynamic).

### 4. Sensitivity to chunk names: measured, not stabilised

Cause: the files are counted unminified and compressed one by one. Each file contains the hashed
names of the files it imports, and an 8-character hash is incompressible, so Brotli's output
shifts with the letters. 300 re-rolls of the names in memory, same code:

| Measure            | This build | Range over 300 re-rolls |
| ------------------ | ---------- | ----------------------- |
| Old initial load   | 14,339     | 14,299 to 14,394        |
| New initial load   | 13,132     | 13,105 to 13,173        |
| Shared lazy chunk  | 1,207      | 1,194 to 1,224          |
| Wizard chunk       | 7,095      | 7,083 to 7,112          |
| Form tile chunk    | 3,650      | 3,645 to 3,665          |
| Edit filters chunk | 4,458      | 4,450 to 4,480          |

Decision: leave the measure on the real files. Those bytes are what a browser downloads; a stable
figure means compressing copies with placeholder names, which measures files that are not shipped
(about 50 B low) and would have to cover all five unminified entries. The worst re-roll leaves
77 B under the new limit and 26 B under the shared one, so a name change alone fails neither
today. The swing is written into CONTRIBUTING and the decisions entry.

### 5. Limits

The two new limits must add up to the 14.5 kB the owner set in decision 99, so no byte gets more
room than it had.

| Entry                  | Measures | Limit        | Left  |
| ---------------------- | -------- | ------------ | ----- |
| Old initial load       | 14,339 B | 14.5 kB      | 161 B |
| New initial load       | 13,132 B | **13.25 kB** | 118 B |
| New shared lazy chunks | 1,207 B  | **1.25 kB**  | 43 B  |
| New entries together   | 14,339 B | 14,500 B     | 161 B |

- The numbers assume no source change in `packages/react`. The engineer re-measures after the
  change and expects 13,132 B and 1,207 B. If they differ, something else changed: stop and
  report instead of adjusting a limit.
- The owner can choose a different split or number; the decisions entry says so.

### 6. Nothing ends up unmeasured

- `chunk-IRCHVAU3.js` gets its own entry (shared lazy chunks).
- One new build test: every `.js` file in `packages/react/dist` is counted by at least one of the
  six unminified react entries. It imports the config and compares the entries' resolved files
  with the folder.
- If no shared lazy chunk exists, the config leaves the entry out (size-limit otherwise stops
  with "Size Limit can't find files at" and an empty path).

### 7. Names and messages

Entry names (both with `"rolldown": false`; no other entry is renamed):

- `@tileloom/react initial load (a view-only dashboard without a form tile, unminified)`
- `@tileloom/react shared lazy chunks (loaded with the wizard, a form tile or Edit filters, unminified)`

Over the limit: size-limit's own output is kept ("Try to reduce size or increase limit at
.size-limit.mjs").

A comment above the two entries in `.size-limit.mjs` says what each counts, that the lists come
from `scripts/react-load-files.mjs`, that the two limits add up to the 14.5 kB of decision 99,
and that the figure moves by up to about 40 B when chunk names change.

Errors thrown by the script:

- Not built: `packages/react/dist/index.js doesn't exist. Run "pnpm build" first; the size check reads the built files.`
- Unknown reference: `Can't tell what a view-only dashboard downloads: packages/react/dist/<file> mentions <name> in a way that is neither a static import nor import(). Look at that line of the built file, then teach scripts/react-load-files.mjs the new form (decision N).`
- Missing target: `Can't tell what a view-only dashboard downloads: packages/react/dist/<file> imports ./<name>, which isn't in dist. Run "pnpm build" again.`

Coverage test failure: `packages/react/dist/<name> is counted by no entry in .size-limit.mjs. Every file of the ES module build needs a budget: give the new lazy file its own entry (decision N).`

Fixture tests for the script (temp-dir fixtures):

- A static chain is followed.
- A file behind `import()` and its static imports are left out.
- A cycle ends.
- `export … from` and a bare `import './x.js'` count as static.
- A name inside a plain string throws the "can't tell" error.
- A missing `index.js` throws the "not built" error.
- `sharedLazy` is the `chunk-*` files left over.

One test on the real build: the initial load has `index.js`, contains no file whose name starts
with `AddWidgetDialog-`, `FormTile-`, `HostField-` or `EditFiltersDialog-`, and the file with
`function FieldInput(` is in `sharedLazy`.

Two comments in `tests/build-output.test.ts` (near lines 443 and 456) say every dashboard loads
the `chunk-*` files and the initial-load budget counts them. Reword them: a chunk that `index.js`
imports statically is in the initial load, and the others are counted by the shared lazy chunks
entry. Touch only the wording this change makes false.

### 8. Documentation

**CONTRIBUTING.md.** Replace the `pnpm size` paragraph (about line 40) with:

> `pnpm size` fails if a package goes over its budget in `.size-limit.mjs`. If an increase is justified, raise the limit in the same PR and explain why in the description.
>
> The `@tileloom/react initial load` entry counts what a view-only dashboard without a form tile downloads: `dist/index.js` and the files it imports statically. `scripts/react-load-files.mjs` works that list out from the built files, so run `pnpm build` first. Code that only the wizard, a form tile or Edit filters needs belongs behind their `import()`. The files are measured as built, and a chunk's file name is part of other files, so the figures can move by up to about 40 B when a name changes.

**README.md.** No change.

**docs/decisions.md.** New section "What the initial-load budget counts", dated 2026-12-12,
numbered after 160. Decisions 80, 99 and 158 stay as history. Substance:

> N. The `@tileloom/react initial load` entry counts what a view-only dashboard without a form tile downloads: `index.js` and every file it reaches through static imports. Files behind `import()` are not followed. It used to sum `index.js` and every `chunk-*.js`, which included the 1,207 B chunk with `FieldInput` and the value helpers. Only the wizard, the form tile and the Edit filters dialog import that chunk (decision 80 named the first two).
> `.size-limit.json` became `.size-limit.mjs`, and `scripts/react-load-files.mjs` reads the list from the built files, so a new chunk name needs no edit. If a built file names another in a form the script doesn't know, the check stops with "Can't tell what a view-only dashboard downloads" instead of leaving the file out.
> The chunk that dropped out has its own entry, "shared lazy chunks": every `chunk-*.js` outside the initial load. A build test fails if a file of the ES module build is counted by no entry.
> Limits: the old entry measured 14,339 B of the 14.5 kB the owner set (decision 99), 161 B to spare. The new entries measure 13,132 B of 13.25 kB and 1,207 B of 1.25 kB. The limits add up to the same 14,500 B, so nothing got more room; the initial load's own headroom went from 161 B to 118 B. The owner can choose another split or another number.
> The figures still move when a chunk's name changes, because the files are measured as shipped and a name is part of the files that import it. Over 300 re-rolled names the initial load measured 13,105 B to 13,173 B and the shared chunk 1,194 B to 1,224 B, so a name change alone fails neither. Measuring copies with fixed names would give a steady figure for files that are not shipped, about 50 B lower, and was left out. The CJS build is one file and is not part of this figure. Nothing in the published packages changed.

**ROADMAP.md.** Tick the item and reword:

> - [x] The `@tileloom/react initial load` budget counts what a view-only dashboard without a form tile downloads: `index.js` and the files it imports statically, worked out from the built files, with a 13.25 kB limit. The chunk the wizard, the form tile and Edit filters share has its own 1.25 kB entry. The two limits add up to the 14.5 kB of decision 99 (decision N)

**Changeset.** None: no file in any package's `dist` changes; config, script and tests are not
published. No public API change.

**Checks to confirm.** `pnpm format:check` and `pnpm lint` cover `.size-limit.mjs`. The ESLint
block giving Node globals lists `scripts/**/*.mjs` and `tests/**/*.mjs`, so the root config file
may need adding there if it uses a Node global. CI runs `pnpm size` unchanged. Anything else that
names `.size-limit.json` (docs, workflows, package.json, check scripts) must follow the rename.

### 9. Left out on purpose

- A name-independent measure (owner option; would apply to all five unminified entries).
- Hash-free or renamed chunk files (changes published files).
- Size-limit's "with all dependencies, minified and brotlied" line.
- Deriving the lists for the four lazy entries; their globs by name prefix are already exact.
- A figure for a dashboard with a form tile, or for edit mode as a whole.
- The CJS build.
- Moving `FieldInput` code, or any source change in `packages/react`.
- The other test gaps in the next roadmap item.
- docs/site-plan.md and the site's docs pages.

## Reviewer findings

### Round 1: CHANGES REQUIRED

Security review: no issues. Budgets compared entry by entry: nothing weakened, 20 old entries
identical, new limits 13,250 + 1,250 = 14,500 B. `pnpm verify` passed.

1. BLOCKING. `scripts/react-load-files.mjs` line 28: a missing `packages/react/dist` folder gives
   a raw ENOENT from `readdirSync`, not the "not built" message, which is the common case (fresh
   clone). Fix: treat a missing folder like a missing `index.js` and throw the same message; add a
   "dist is missing" row to the `it.each` in `tests/build-output.test.ts` (about lines 567-580).
2. Non-blocking. `scripts/react-load-files.mjs` line 17: the `.map` exclusion is untested
   (replacing it with `count += 1` leaves all tests passing). Add a fixture where `index.js`
   mentions `chunk-A.js.map` while importing `./chunk-A.js`, or drop the branch.
3. Non-blocking. `tests/build-output.test.ts` lines 600-602: asserts the files containing
   `function FieldInput(` `toEqual(sharedLazy)`; the spec says that file is in `sharedLazy`. A
   second shared lazy chunk fails it with an unexplained diff. Use `toContain`.
4. Non-blocking. `scripts/react-load-files.mjs` line 10: the regex has no word boundary, so
   `myimport('./x.js')` is classed as dynamic and `xfrom './x.js'` as static. No under-count
   found. Fix: `\b(?:from|import(\()?)`, checking `}from"./x"` and `export*from` still match.
5. Non-blocking. `scripts/react-load-files.mjs` lines 44-49: the "isn't in dist. Run pnpm build
   again" error also fires for `import './styles.css'` and `import './sub/x.js'`, where the advice
   is wrong. Reword or record as a follow-up.
6. Non-blocking. `docs/decisions.md` line 49 (decision 13): the file name was changed with no
   reason given; that section's rule is "edit the entry and say why". Append "(a `.mjs` file
   since decision 161)".
7. Informational. The reviewer's 200 re-rolls gave 13,103 to 13,176 B and 1,189 to 1,223 B,
   slightly wider than the ranges in decision 161. Conclusion unchanged; no change needed.
