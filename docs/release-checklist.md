# Release checklist

## One-time setup

- [x] Create the `tileloom` org on npm.
- [ ] Add an `NPM_TOKEN` repository secret: an npm granular access token with read and write
      access to the `@tileloom` scope (Settings → Secrets and variables → Actions → Secrets).
- [ ] Set the repository variable `RELEASE_ENABLED` to `true`. Until then the release workflow
      is skipped and versions only appear on GitHub Releases.
- [ ] Turn on private vulnerability reporting, Dependabot security updates, and secret
      scanning with push protection (Settings → Code security).
- [ ] Add CODE_OF_CONDUCT.md (Insights → Community standards offers the Contributor Covenant)
      with a project contact email.
- [x] Make the repository public and turn on GitHub Pages with "GitHub Actions" as the
      source (Settings → Pages).
- [ ] Protect `main` against force-pushes and deletion. Don't require reviews: releases are
      pushed straight to `main`.

## Cutting a release

Releases are cut straight on `main`, with no "Version packages" pull request
([decision 3](decisions.md)).

Releases go out on Tuesdays and Fridays ([decision 93](decisions.md)). Between them, changesets
wait in `.changeset/` on `main` and the release workflow publishes nothing. A fix for a security
vulnerability in a published version is released at once.

1. `pnpm verify` passes with the changes to release, each described by a changeset.
2. `pnpm version-packages` bumps all three packages together and writes each `CHANGELOG.md`.
   Read the new entries and fix any wording in the changeset files first if needed.
3. `pnpm install --lockfile-only`, then `pnpm verify` again, and commit as `Release vX.Y.Z`.
4. Push the changes and the release commit to `main` together, so the release workflow never
   sees pending changesets.
5. The release workflow tags the release commit `vX.Y.Z` and creates its GitHub Release with
   the notes from `scripts/release-notes.mjs`. It attaches the three packed tarballs and
   `tileloom-X.Y.Z.intoto.jsonl`, their signed SLSA build provenance. Check that it ran and
   that the release lists four files.
6. Once `RELEASE_ENABLED` is `true`, the release workflow publishes the new version to npm with
   provenance. Check that its run passed.
   To publish without a new push (say, right after turning publishing on), start the Release
   workflow from the Actions tab with "Run workflow".

## After the first npm publish

0.1.1 was the first version on npm (2026-12-10). All three packages install from the registry,
load as both ESM and CommonJS, and pass `npm audit signatures`.

- [ ] Install `@tileloom/react` and `@tileloom/widgets` from npm in a new app and run the
      README quickstart.
- [x] Change the README's status note and install instructions to say the packages are on npm.

A dry run of 0.1.0 on 2026-12-09 checked that the packed `package.json` files replace
`workspace:` ranges with real versions, each package ships only `dist`, and the tarballs
install into a fresh Vite app where the quickstart type-checks, builds, renders and edits.
