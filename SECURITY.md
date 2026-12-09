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

## Scope

tileloom never fetches data or stores anything itself; the host app supplies data sources and
handles saving. Reports about how tileloom handles dashboard JSON, context bindings or rendered
data are in scope. Problems in a host app's own data sources are not.
