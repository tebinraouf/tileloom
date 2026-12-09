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

## Every release

- [ ] Changesets describe each user-facing change.
- [ ] The "Version packages" PR has the right version bumps and changelog text.
- [ ] README examples still run against the new version.
