/**
 * The build writes `docs/<slug>/index.html` for each docs page, so a deep link answers with
 * 200 and the page's own title and description instead of the 404 fallback. The files are the
 * built `index.html` with the head changed; the app still draws the page in the browser.
 */

/** The title and description in `index.html`, which the rest of the site keeps. */
export const SITE_TITLE = 'tileloom: dashboards your users build';
export const SITE_DESCRIPTION =
  'tileloom is an open-source, embeddable dashboard builder for React. Register your data sources and widgets; your users build the dashboards.';

/** What a docs page's tab says, in the browser and in the HTML file. */
export function docTitle(title: string): string {
  return `${title} · tileloom docs`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const TITLE = /<title>[^<]*<\/title>/;
const DESCRIPTION = /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/;

/** `indexHtml` with the title and the meta description replaced. Throws if either is missing. */
export function docHtml(indexHtml: string, page: { title: string; summary: string }): string {
  if (!TITLE.test(indexHtml) || !DESCRIPTION.test(indexHtml)) {
    throw new Error('index.html has no <title> or <meta name="description"> to replace');
  }
  return indexHtml
    .replace(TITLE, () => `<title>${escapeHtml(docTitle(page.title))}</title>`)
    .replace(
      DESCRIPTION,
      () => `<meta name="description" content="${escapeHtml(page.summary)}" />`,
    );
}
