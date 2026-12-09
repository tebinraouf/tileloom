// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postcss, { type Rule } from 'postcss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { THEME_TOKENS } from './tokens';

// Host apps load styles.css globally, so every rule in it must be scoped to tileloom markup.
// Builds the stylesheet with a few representative classes and inspects every selector.

const packageRoot = join(import.meta.dirname, '../..');
let dir: string;
let css: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'tileloom-css-'));
  const input = join(dir, 'input.css');
  const probe = join(dir, 'probe.html');
  writeFileSync(
    probe,
    '<div class="tl:flex tl:bg-background tl:rounded-lg tl:dark:bg-card tl:hover:bg-accent tl:shadow-md tl:ring-2 tl:translate-x-1 tl:bg-primary tl:text-muted-foreground"></div>',
  );
  // Same entry file as the real build, plus the probe as an extra content source.
  writeFileSync(
    input,
    `@import '${join(packageRoot, 'src/styles/tileloom.css')}';\n@source '${probe}';\n`,
  );
  const out = join(dir, 'out.css');
  execFileSync(join(packageRoot, 'node_modules/.bin/tailwindcss'), ['-i', input, '-o', out], {
    cwd: packageRoot,
    stdio: 'pipe',
  });
  css = readFileSync(out, 'utf8');
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

// Tailwind sets its prefixed variables on :root/:host, and @property fallbacks on every element.
const GLOBAL = /^(:root|:host|\*|::?before|::?after|::backdrop)$/;

function rules(source = css): Rule[] {
  const found: Rule[] = [];
  postcss.parse(source).walkRules((rule) => {
    // Skip keyframe steps like `from`, `to`, `50%`.
    if (rule.parent?.type === 'atrule' && /keyframes$/.test((rule.parent as { name: string }).name))
      return;
    found.push(rule);
  });
  return found;
}

describe('styles.css', () => {
  it('generates the probe utilities', () => {
    expect(css).toContain('.tl\\:bg-background');
    expect(css).toContain('.tl\\:dark\\:bg-card');
  });

  it('does not include Tailwind preflight', () => {
    expect(css).not.toMatch(/(^|[\s,}])(html|body)\s*[,{]/);
  });

  it('scopes every selector to .tl-root or a tl: class', () => {
    const unscoped = rules()
      .flatMap((rule) => rule.selectors)
      .filter((selector) => !/(\.tl-root|\.tl\\:)/.test(selector))
      // Global selectors are allowed only for custom properties; checked in the next test.
      .filter((selector) => !GLOBAL.test(selector.trim()));
    expect(unscoped).toEqual([]);
  });

  it('declares only custom properties on global selectors', () => {
    const declarations: string[] = [];
    for (const rule of rules()) {
      if (!rule.selectors.some((s) => GLOBAL.test(s.trim()))) continue;
      rule.walkDecls((decl) => {
        declarations.push(decl.prop);
      });
    }
    // Tailwind's internal --tw-* variables are not prefixed. In browsers without @property
    // support it sets them on every element, with the same initial values a host's own Tailwind
    // uses, so they can't change how the host page looks. Anything else on a global selector would.
    expect(declarations.filter((prop) => !/^--(tl|tw)-/.test(prop))).toEqual([]);
  });

  it('does not pick colors or fonts inside the dashboard, so it inherits them from the page', () => {
    const picked = rules()
      .filter((rule) => rule.selectors.some((s) => s.includes('.tl-root')))
      .flatMap((rule) => rule.nodes.flatMap((node) => (node.type === 'decl' ? [node] : [])))
      .filter((decl) => /^(color|background|font)/.test(decl.prop))
      // Resetting a form control to inherit from the page is fine; choosing a value is not.
      .filter((decl) => !/^(inherit|transparent)$/.test(decl.value))
      .map((decl) => `${decl.prop}: ${decl.value}`);
    expect(picked).toEqual([]);
  });

  it('never declares theme tokens, so a value set on any ancestor applies', () => {
    const tokens = new Set(THEME_TOKENS.map((token) => `--tl-${token}`));
    const declared: string[] = [];
    postcss.parse(css).walkDecls((decl) => {
      if (tokens.has(decl.prop)) declared.push(decl.prop);
    });
    expect(declared).toEqual([]);
  });

  it('resolves your token, then a preset, then a fallback from the page', () => {
    expect(css).toMatch(
      /\.tl\\:bg-primary\s*\{\s*background-color:\s*var\(--tl-primary, var\(--tl-preset-primary, CanvasText\)\)/,
    );
    expect(css).toMatch(
      // Tailwind wraps color-mix() in @supports, with a plain fallback before it.
      /\.tl\\:text-muted-foreground\s*\{[^}]*var\(\s*--tl-muted-foreground,\s*var\(\s*--tl-preset-muted-foreground,\s*color-mix\(in oklab, currentColor 78%, transparent\)/,
    );
  });

  it("follows the host's dark-mode class or attribute", () => {
    expect(css).toMatch(/\.tl\\:dark\\:bg-card:where\(\.dark, \.dark \*, \[data-theme='dark'\]/);
  });
});

describe.each(['shadcn.css', 'shadcn-v3.css'])('themes/%s', (file) => {
  const source = readFileSync(join(packageRoot, 'src/styles/themes', file), 'utf8');

  it('sets a preset for every theme token, scoped to the dashboard', () => {
    const found = rules(source);
    expect(found.map((rule) => rule.selector)).toEqual([':where(.tl-root)']);
    const props = found[0]!.nodes.flatMap((node) => (node.type === 'decl' ? [node.prop] : []));
    expect(props.sort()).toEqual(THEME_TOKENS.map((token) => `--tl-preset-${token}`).sort());
  });
});
