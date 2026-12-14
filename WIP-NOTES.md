# WIP: docs pages as real HTML files (site-plan shell item, decision 97)

Started 2026-12-14 06:35 UTC run.

Done:

- `docs/meta.ts` (data only) + `PAGES` in registry; `docs/static-html.ts` (docHtml, docTitle,
  SITE_TITLE/DESCRIPTION); `docsPages` plugin in vite.config.ts writes dist/docs/<slug>/index.html
  and dist/docs/index.html; DocsLayout sets title+description per page and restores the site's
  on leave (DocPage's old title effect removed); tests/docs-html.test.ts.
- Checked with a GH-Pages-like server (301 to trailing slash, 404.html fallback): deep links 200
  with own title, hash links work, /docs -> try-it, unknown slug still 404 + not-found page,
  title back to the site's on the landing page.
- site-plan updated (How the docs are built, new sitemap/canonical item, Done).

Todo: reviewer round 1, pnpm verify, squash to main.
