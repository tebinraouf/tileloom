import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { CodeBlock } from '../landing/CodeBlock';
import { DOCS } from './registry';

const FOCUS =
  'rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 dark:focus-visible:outline-amber-300';

interface TocItem {
  id: string;
  text: string;
}

/** The frame every docs page sits in: title, lead, body and an "On this page" list. */
export function DocPage({
  slug,
  lead,
  children,
}: {
  slug: string;
  lead: ReactNode;
  children: ReactNode;
}) {
  const entry = DOCS.find((doc) => doc.slug === slug)!;
  const article = useRef<HTMLElement>(null);
  const [toc, setToc] = useState<TocItem[]>([]);

  useEffect(() => {
    const previous = document.title;
    document.title = `${entry.title} · tileloom docs`;
    return () => {
      document.title = previous;
    };
  }, [entry.title]);

  useEffect(() => {
    const headings = article.current?.querySelectorAll<HTMLElement>('h2[id]') ?? [];
    setToc(Array.from(headings, (h) => ({ id: h.id, text: h.dataset.title ?? '' })));
    // The page is loaded lazily, so the browser's own jump to #heading ran before it existed.
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, [slug]);

  return (
    <div className="mx-auto flex w-full max-w-5xl gap-10">
      <article ref={article} className="min-w-0 flex-1 pb-16">
        <p className="text-sm font-medium text-amber-700 dark:text-amber-300">{entry.section}</p>
        <h1
          id="doc-title"
          tabIndex={-1}
          className="mt-1 text-3xl font-bold tracking-tight outline-none sm:text-4xl"
        >
          {entry.title}
        </h1>
        <div className="mt-4 text-lg text-stone-700 dark:text-stone-300">{lead}</div>
        <div className="doc-body mt-8 flex flex-col gap-5 leading-relaxed">{children}</div>
      </article>
      {toc.length > 1 && (
        <nav aria-label="On this page" className="hidden w-48 shrink-0 text-sm xl:block">
          <div className="sticky top-20">
            <p className="mb-2 font-semibold">On this page</p>
            <ul className="flex flex-col gap-1.5 border-l border-stone-200 dark:border-stone-800">
              {toc.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className={`-ml-px block border-l border-transparent pl-3 text-stone-600 hover:border-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 ${FOCUS}`}
                  >
                    {item.text}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}
    </div>
  );
}

/** A section heading with a link to itself, so any part of a page can be shared. */
export function H2({ id, children }: { id: string; children: string }) {
  return (
    <h2
      id={id}
      data-title={children}
      className="group mt-6 scroll-mt-20 text-2xl font-bold tracking-tight"
    >
      {children}{' '}
      <a
        href={`#${id}`}
        aria-label={`Link to “${children}”`}
        className={`text-stone-600 opacity-0 dark:text-stone-400 group-hover:opacity-100 focus-visible:opacity-100 ${FOCUS}`}
      >
        #
      </a>
    </h2>
  );
}

/** A heading inside a section. It isn't listed under "On this page". */
export function H3({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h3 id={id} className="mt-2 scroll-mt-20 text-lg font-semibold">
      {children}
    </h3>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p className="max-w-prose">{children}</p>;
}

/** Inline code. */
export function C({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-stone-200/70 px-1 py-0.5 font-mono text-[0.9em] dark:bg-stone-800">
      {children}
    </code>
  );
}

/** How a link in running text looks. For a router `Link`; plain links use `A`. */
export const LINK = `font-medium text-amber-800 underline underline-offset-2 hover:text-amber-950 dark:text-amber-300 dark:hover:text-amber-200 ${FOCUS}`;

export function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={LINK}>
      {children}
    </a>
  );
}

/** Numbered steps. */
export function Steps({ children }: { children: ReactNode }) {
  return (
    <ol className="flex max-w-prose list-decimal flex-col gap-3 pl-6 marker:font-semibold">
      {children}
    </ol>
  );
}

/** A small reference table. It scrolls sideways on its own when the screen is narrow. */
export function Table({ head, rows }: { head: readonly string[]; rows: readonly ReactNode[][] }) {
  return (
    <div
      tabIndex={0}
      role="group"
      aria-label={`Table: ${head.join(', ')}`}
      className={`max-w-full overflow-x-auto ${FOCUS}`}
    >
      <p className="mb-1 text-xs text-stone-600 sm:hidden dark:text-stone-400">
        Scroll sideways to see every column.
      </p>
      <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
        <thead>
          <tr>
            {head.map((cell) => (
              <th
                key={cell}
                scope="col"
                className="border-b border-stone-300 py-2 pr-4 font-semibold dark:border-stone-700"
              >
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, column) => (
                <td
                  key={column}
                  className="border-b border-stone-200 py-2 pr-4 align-top dark:border-stone-800"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A running example, set apart from the page so it's clear what belongs to the demo. */
export function Demo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="rounded-2xl border border-stone-300 bg-white p-4 shadow-sm dark:border-stone-700 dark:bg-stone-900"
    >
      <p className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-stone-600 uppercase dark:text-stone-400">
        <span aria-hidden className="size-2 rounded-full bg-emerald-500" /> {label}
      </p>
      {children}
    </section>
  );
}

/** Code with a copy button. `code` is the file's real text, imported with `?raw`. */
export function Code({ code, label }: { code: string; label: string }) {
  return <CodeBlock code={code.trimEnd()} label={label} scroll />;
}

/** The "Next:" links that end every page. */
export function Next({ children }: { children: ReactNode }) {
  return (
    <nav aria-labelledby="next" className="mt-6">
      <h2 id="next" data-title="Next" className="scroll-mt-20 text-2xl font-bold tracking-tight">
        Next
      </h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">{children}</ul>
    </nav>
  );
}

const NEXT_CARD = `flex h-full flex-col gap-1 rounded-xl border border-stone-300 p-4 hover:border-stone-500 hover:bg-white dark:border-stone-700 dark:hover:border-stone-500 dark:hover:bg-stone-900 ${FOCUS}`;

function NextBody({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <span className="flex items-center gap-1.5 font-semibold">
        {title} <ArrowRight size={16} aria-hidden />
      </span>
      <span className="text-sm text-stone-600 dark:text-stone-400">{children}</span>
    </>
  );
}

/** A next step on another docs page. */
export function NextDoc({ slug, children }: { slug: string; children: ReactNode }) {
  const entry = DOCS.find((doc) => doc.slug === slug)!;
  return (
    <li>
      <Link to="/docs/$slug" params={{ slug }} className={NEXT_CARD}>
        <NextBody title={entry.title}>{children}</NextBody>
      </Link>
    </li>
  );
}

/** A next step somewhere else: the playground, Storybook or GitHub. */
export function NextLink({
  href,
  title,
  children,
}: {
  href: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <li>
      <a href={href} className={NEXT_CARD}>
        <NextBody title={title}>{children}</NextBody>
      </a>
    </li>
  );
}
