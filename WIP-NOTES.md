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

Round 1 (completed every check; titles, hash links, nav, 360px, XSS, secrets all fine). Fixed:
`/playground` also answered 404 -> build writes dist/playground/index.html. Left / logged: bare
"Not Found" for unknown paths outside /docs (site-plan item); canonical + sitemap (site-plan
item); docs not-found page's raw head is the landing page's (status is 404, fine); React useId
ids on demo headings (tileloom's own widgets, not docs headings); slash vs no-slash links.

Round 2 (completed every check; demo, links, 360px, XSS, secrets fine). Fixed: `.../index.html`
URLs (which GitHub Pages serves) showed the router's "Not Found" -> main.tsx swaps them for the
folder's URL before the router starts. ROADMAP: int fields use inputmode=decimal; sideways
table scroll box not keyboard-reachable. Left: playground has the site's title (no own page
title), 404 dead end outside /docs and canonical/sitemap (site-plan items), focus after in-page
links at 360px.

Round 3 (completed every check). Logged: playground head and /docs#hash + slash shape
(site-plan), month label on date axis (ROADMAP). Todo: squash to main.

**DONE.** Squashed onto main as e002bde on 2026-12-14. The branch could not be deleted from the
scheduled run (the delete was refused). Nothing here is left to do: delete this branch, and do
not continue it.
