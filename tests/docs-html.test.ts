import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DOC_META } from '../apps/playground/src/docs/meta';
import { docHtml, SITE_DESCRIPTION, SITE_TITLE } from '../apps/playground/src/docs/static-html';

const index = readFileSync(new URL('../apps/playground/index.html', import.meta.url), 'utf8');

describe('docs page HTML files', () => {
  it('give every docs page its own title and description', () => {
    for (const page of DOC_META) {
      const html = docHtml(index, page);
      expect(html).toContain(
        `<title>${page.title.replaceAll('&', '&amp;')} · tileloom docs</title>`,
      );
      expect(html.match(/<title>/g)).toHaveLength(1);
      expect(html.match(/name="description"/g)).toHaveLength(1);
      expect(html).not.toContain(SITE_DESCRIPTION);
      // Everything else is the app's own HTML, so the page still boots.
      expect(html).toContain('<div id="root"></div>');
      expect(html).toContain('src="/src/main.tsx"');
    }
  });

  it('know the title and description the rest of the site keeps', () => {
    // The docs put these back when the reader leaves them.
    expect(index).toContain(`<title>${SITE_TITLE}</title>`);
    expect(index.replace(/\s+/g, ' ')).toContain(`content="${SITE_DESCRIPTION}"`);
  });

  it('escapes the text it puts in the head', () => {
    const html = docHtml(index, { title: 'A <b> & "c"', summary: '"></meta><script>x</script>' });
    expect(html).toContain('<title>A &lt;b&gt; &amp; &quot;c&quot; · tileloom docs</title>');
    expect(html).toContain('content="&quot;&gt;&lt;/meta&gt;&lt;script&gt;x&lt;/script&gt;"');
    expect(html).not.toContain('<script>x');
  });

  it('fails the build when index.html loses the tags it replaces', () => {
    expect(() => docHtml('<html><head></head></html>', DOC_META[0])).toThrow(/<title>/);
  });

  it('has one page per slug', () => {
    const slugs = DOC_META.map((page) => page.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9-]+$/);
  });
});
