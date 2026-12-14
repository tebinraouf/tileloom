import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { ExternalLink, Menu, X } from 'lucide-react';
import { DOCS, FIRST_DOC, RESOURCES } from './registry';
import { docTitle, SITE_DESCRIPTION, SITE_TITLE } from './static-html';

const FOCUS =
  'rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 dark:focus-visible:outline-amber-300';

function Sidebar({ onNavigate }: { onNavigate: () => void }) {
  const [filter, setFilter] = useState('');
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = DOCS.filter((doc) => {
    const text = `${doc.title} ${doc.summary} ${doc.section} ${doc.keywords}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const sections = [...new Set(matches.map((doc) => doc.section))];

  return (
    <div className="flex flex-col gap-6 text-sm">
      <label className="flex flex-col gap-1">
        <span className="font-semibold">Filter pages</span>
        <input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="For example: edit"
          className="rounded-md border border-stone-400 bg-white px-2.5 py-1.5 placeholder:text-stone-500 focus-visible:outline-2 focus-visible:outline-amber-600 dark:border-stone-600 dark:bg-stone-900 dark:placeholder:text-stone-400 dark:focus-visible:outline-amber-300"
        />
      </label>
      <p role="status" className="sr-only">
        {words.length > 0 && `${matches.length} of ${DOCS.length} pages match`}
      </p>
      {matches.length === 0 && (
        <p className="text-stone-600 dark:text-stone-400">No page matches “{filter}”.</p>
      )}
      {sections.map((section) => (
        <div key={section}>
          <p className="mb-2 font-semibold">{section}</p>
          <ul className="flex flex-col border-l border-stone-200 dark:border-stone-800">
            {matches
              .filter((doc) => doc.section === section)
              .map((doc) => (
                <li key={doc.slug}>
                  <Link
                    to="/docs/$slug"
                    params={{ slug: doc.slug }}
                    onClick={onNavigate}
                    className={`-ml-px block border-l border-transparent py-1 pl-3 text-stone-700 hover:border-stone-500 hover:text-stone-950 aria-[current=page]:border-amber-600 aria-[current=page]:font-semibold aria-[current=page]:text-stone-950 dark:text-stone-300 dark:hover:text-white dark:aria-[current=page]:border-amber-300 dark:aria-[current=page]:text-white ${FOCUS}`}
                  >
                    {doc.title}
                  </Link>
                </li>
              ))}
          </ul>
        </div>
      ))}
      <div>
        <p className="mb-2 font-semibold">Elsewhere</p>
        <ul className="flex flex-col">
          {RESOURCES.map((item) => (
            <li key={item.label}>
              <a
                href={item.href}
                className={`flex items-center gap-1.5 py-1 text-stone-700 hover:text-stone-950 hover:underline dark:text-stone-300 dark:hover:text-white ${FOCUS}`}
              >
                {item.label}
                {item.external && (
                  <>
                    <ExternalLink size={12} aria-hidden />
                    <span className="sr-only">(on GitHub)</span>
                  </>
                )}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function NotFound({ slug }: { slug: string }) {
  useEffect(() => {
    const previous = document.title;
    document.title = 'Page not found · tileloom docs';
    return () => {
      document.title = previous;
    };
  }, []);
  return (
    <div className="mx-auto max-w-5xl">
      <h1 id="doc-title" tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none">
        There's no docs page called “{slug}”
      </h1>
      <p className="mt-4">
        It may have moved. Start from{' '}
        <Link to="/docs/$slug" params={{ slug: FIRST_DOC }} className="font-medium underline">
          {DOCS[0]!.title}
        </Link>{' '}
        or pick a page from the menu.
      </p>
    </div>
  );
}

export function DocsLayout() {
  const { slug } = useParams({ from: '/docs/$slug' });
  const entry = DOCS.find((doc) => doc.slug === slug);
  const index = entry ? DOCS.indexOf(entry) : -1;
  const previous = index > 0 ? DOCS[index - 1] : undefined;
  const next = index >= 0 ? DOCS[index + 1] : undefined;
  const [menuOpen, setMenuOpen] = useState(false);

  // The tab's title and the description follow the page, as in the HTML file the build writes
  // for it. Leaving the docs puts back the site's own.
  useEffect(() => {
    if (!entry) return;
    const description = document.querySelector('meta[name="description"]');
    document.title = docTitle(entry.title);
    description?.setAttribute('content', entry.summary);
    return () => {
      document.title = SITE_TITLE;
      description?.setAttribute('content', SITE_DESCRIPTION);
    };
  }, [entry]);

  // After moving to another page, start reading from its title. Skipped on the first load,
  // and when the link points at a heading.
  const lastSlug = useRef(slug);
  useEffect(() => {
    if (lastSlug.current === slug) return;
    lastSlug.current = slug;
    if (window.location.hash) return;
    window.scrollTo(0, 0);
    // The page is lazy, so its title may arrive a moment later.
    const timer = setInterval(() => {
      const title = document.getElementById('doc-title');
      if (title) {
        title.focus({ preventScroll: true });
        clearInterval(timer);
      }
    }, 50);
    return () => clearInterval(timer);
  }, [slug]);

  // The open menu covers the page on small screens: Escape closes it, the page behind it
  // can't be scrolled or tabbed into, and it closes itself if the window grows.
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuButton.current?.focus();
    };
    const wide = window.matchMedia('(min-width: 64rem)');
    const onWide = () => wide.matches && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    wide.addEventListener('change', onWide);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      wide.removeEventListener('change', onWide);
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  const Page = entry?.component;

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <a
        href="#doc-main"
        onClick={() => setMenuOpen(false)}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-30 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-stone-900"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-stone-50/95 backdrop-blur dark:border-stone-800 dark:bg-stone-950/95">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className={`flex items-center gap-2 text-lg font-bold ${FOCUS}`}>
            <span aria-hidden className="grid grid-cols-2 gap-0.5">
              <span className="size-2.5 rounded-[3px] bg-amber-400" />
              <span className="size-2.5 rounded-[3px] bg-sky-400" />
              <span className="size-2.5 rounded-[3px] bg-rose-400" />
              <span className="size-2.5 rounded-[3px] bg-emerald-400" />
            </span>
            tileloom
          </Link>
          <span className="text-sm text-stone-600 dark:text-stone-400">Docs</span>
          <button
            ref={menuButton}
            type="button"
            aria-expanded={menuOpen}
            aria-controls="docs-menu"
            onClick={() => setMenuOpen((open) => !open)}
            className={`ml-auto flex items-center gap-1.5 rounded-md border border-stone-400 px-3 py-1.5 text-sm lg:hidden dark:border-stone-600 ${FOCUS}`}
          >
            {menuOpen ? <X size={16} aria-hidden /> : <Menu size={16} aria-hidden />}
            Menu
          </button>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-10 px-4 sm:px-6">
        <nav
          id="docs-menu"
          aria-label="Docs pages"
          className={`${menuOpen ? 'fixed inset-x-0 top-[57px] bottom-0 z-10 block overflow-y-auto bg-stone-50 p-4 dark:bg-stone-950' : 'hidden'} lg:sticky lg:top-[57px] lg:block lg:h-[calc(100vh-57px)] lg:w-56 lg:shrink-0 lg:overflow-y-auto lg:bg-transparent lg:py-8 lg:pr-2`}
        >
          <Sidebar
            onNavigate={() => {
              if (menuOpen) menuButton.current?.focus();
              setMenuOpen(false);
            }}
          />
        </nav>

        <main
          id="doc-main"
          tabIndex={-1}
          inert={menuOpen}
          className="min-w-0 flex-1 py-8 outline-none"
        >
          {Page ? (
            <Suspense fallback={<p className="text-stone-600 dark:text-stone-400">Loading…</p>}>
              <Page />
            </Suspense>
          ) : (
            <NotFound slug={slug} />
          )}
          {(previous || next) && (
            <nav
              aria-label="Previous and next page"
              className="mx-auto flex max-w-5xl justify-between gap-4 border-t border-stone-200 pt-6 text-sm dark:border-stone-800"
            >
              {previous ? (
                <Link to="/docs/$slug" params={{ slug: previous.slug }} className={FOCUS}>
                  ← {previous.title}
                </Link>
              ) : (
                <span />
              )}
              {next && (
                <Link to="/docs/$slug" params={{ slug: next.slug }} className={FOCUS}>
                  {next.title} →
                </Link>
              )}
            </nav>
          )}
        </main>
      </div>
    </div>
  );
}
