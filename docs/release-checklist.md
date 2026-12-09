# Release checklist

## One-time setup before 0.1.0

- [ ] Create the `tileloom` org on npm and add an `NPM_TOKEN` secret to the repo.
- [ ] Set the repository variable `RELEASE_ENABLED` to `true`. Until then the release workflow
      is skipped, so pushes to `main` never open a version PR or publish.
- [ ] Turn on private vulnerability reporting, Dependabot security updates, and secret
      scanning with push protection (Settings → Code security).
- [ ] Add CODE_OF_CONDUCT.md (Insights → Community standards offers the Contributor Covenant)
      with a project contact email.
- [x] Make the repository public and turn on GitHub Pages with "GitHub Actions" as the
      source (Settings → Pages).
- [ ] Protect `main`: require the CI checks and one review before merging.

## Releasing 0.1.0

The code side is ready: pending changesets bump all three packages from 0.0.0 to 0.1.0 (they
are versioned together). A dry run on 2026-12-09 checked that:

- `changeset version` sets every package to 0.1.0 and writes each `CHANGELOG.md`.
- The packed `package.json` files replace `workspace:` ranges with `0.1.0` and `^0.1.0`, and
  each package ships only `dist`.
- The three tarballs install into a fresh Vite app, the README quickstart type-checks against
  them (with library checks on), builds, and renders and edits a dashboard in a browser.

To publish, after the one-time setup above:

1. Set `RELEASE_ENABLED` to `true`. The next push to `main` opens a "Version packages" pull
   request.
2. Read its changelog entries and version bumps, then merge it.
3. The release workflow publishes the three packages to npm with provenance and creates a
   GitHub Release for each.
4. Install `@tileloom/react` and `@tileloom/widgets` in a new app and run the README quickstart.
5. Change the README's status note and install instructions to say the packages are published.

## Every release

- [ ] Changesets describe each user-facing change.
- [ ] The "Version packages" PR has the right version bumps and changelog text.
- [ ] README examples still run against the new version: pack the packages (`pnpm pack` in
      each), install the tarballs in a fresh app and build the quickstart.
