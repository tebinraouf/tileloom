# Security policy

## Supported versions

Until 1.0, only the latest minor release gets security fixes. After 1.0, the latest major
release does.

## Reporting a vulnerability

Please don't open a public issue. Report it privately through GitHub instead:
[open a security advisory](https://github.com/tebinraouf/tileloom/security/advisories/new).

Include what you found, how to reproduce it, and which versions are affected. You should get a
reply within 7 days. Once a fix is released, we'll credit you in the advisory unless you'd
rather stay anonymous.

## What we check

- `pnpm audit` runs before every commit (`pnpm verify`) and in CI. Accepted exceptions, if any,
  are listed in [docs/security-exceptions.md](docs/security-exceptions.md).
- CodeQL scans every pull request and runs weekly.
- OpenSSF Scorecard checks supply-chain practices; GitHub Actions are pinned to commit SHAs.
- Lint rules forbid `eval`, `new Function`, `dangerouslySetInnerHTML`, `innerHTML` and
  `insertAdjacentHTML`, so dashboard JSON and data source results are only ever rendered as text.
- Dependabot opens update PRs weekly.

## Verifying a release

Each GitHub Release from 0.1.1 on carries the packed tarballs and a signed build provenance
that says which commit and workflow run produced them. To check a tarball you downloaded:

```sh
gh attestation verify tileloom-core-0.1.1.tgz --repo tebinraouf/tileloom
```

## Scope

tileloom never fetches data or stores anything itself; the host app supplies data sources and
handles saving. Reports about how tileloom handles dashboard JSON, context bindings or rendered
data are in scope. Problems in a host app's own data sources are not.
