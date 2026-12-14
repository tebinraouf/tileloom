// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postcss, { type AtRule, type Node, type Rule } from 'postcss';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GRID_COLUMNS } from '@tileloom/core';
import { BREAKPOINT_WIDTHS } from '../grid-cells';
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
      .filter((decl) => /^(color|background|font|all$)/.test(decl.prop))
      // Resetting a form control to inherit from the page is fine; choosing a value is not.
      // `all: revert-layer` hands every property back to the layers and the browser (decision 194).
      .filter((decl) => !/^(inherit|transparent)$/.test(decl.value))
      .filter((decl) => !(decl.prop === 'all' && decl.value === 'revert-layer'))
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

  // The layout before the dashboard has measured itself, and so the one a server sends.
  describe('the grid and filter bar before the width is known', () => {
    /** Declarations by selector inside `@container <query>`, or outside any when it's omitted. */
    function declarations(query?: string): Record<string, string> {
      const found: Record<string, string> = {};
      for (const rule of rules()) {
        const parent = rule.parent as { type: string; name?: string; params?: string };
        const inQuery = parent.type === 'atrule' && parent.name === 'container';
        if (query ? !inQuery || parent.params !== query : inQuery) continue;
        if (!/\.tl-(grid|filters|reset)|^:where\(\.tl-root\)$/.test(rule.selector)) continue;
        found[rule.selector] =
          (found[rule.selector] ?? '') +
          rule.nodes
            .map((node) => (node.type === 'decl' ? `${node.prop}:${node.value};` : ''))
            .join('');
      }
      return found;
    }

    /** A tile's place at a breakpoint: react-grid-layout's left offset and width, as margins. */
    const cell = (bp: keyof typeof GRID_COLUMNS) =>
      `grid-row:var(--${bp});` +
      `margin-left:calc((100% + 12px) * var(--${bp}-x) / ${GRID_COLUMNS[bp]});` +
      `width:calc((100% + 12px) * var(--${bp}-w) / ${GRID_COLUMNS[bp]} - 12px);`;

    it('makes the dashboard a size container and starts with the two-column places', () => {
      const base = declarations();
      expect(base[':where(.tl-root)']).toContain('container-type:inline-size;');
      expect(base[':where(.tl-root) .tl-grid']).toBe(
        'display:grid;grid-template-columns:minmax(0, 1fr);row-gap:12px;',
      );
      expect(base[':where(.tl-root) .tl-grid > *']).toBe(
        `grid-column:1;${cell('xxs').replace(';', ';min-width:0;margin-right:auto;')}`,
      );
    });

    // Same widths and column counts as the measured grid (BREAKPOINT_WIDTHS in Dashboard.tsx).
    it.each([
      ['xs', BREAKPOINT_WIDTHS.xs],
      ['sm', BREAKPOINT_WIDTHS.sm],
      ['md', BREAKPOINT_WIDTHS.md],
      ['lg', BREAKPOINT_WIDTHS.lg],
    ] as const)('switches to the %s columns above %dpx', (bp, width) => {
      expect(declarations(`(width > ${width}px)`)).toEqual({
        ':where(.tl-root) .tl-grid > *': cell(bp),
      });
    });

    // A build tool may rewrite :dir() into a list of languages (Lightning CSS does), which
    // misses a page whose direction comes from `dir` alone. So the grid sets no direction, and
    // the tiles take the page's (decision 197).
    it("sets no direction, so the tiles read in the page's", () => {
      expect(css).not.toContain(':dir(');
      const directions: string[] = [];
      postcss.parse(css).walkDecls('direction', (decl) => {
        directions.push(`${(decl.parent as { selector?: string }).selector}`);
      });
      expect(directions).toEqual([]);
    });

    it('stacks the filter bar into one column below the xs breakpoint', () => {
      expect(declarations()[':where(.tl-root) .tl-reset']).toBe('margin-top:calc(1lh + 0.375rem);');
      expect(declarations(`(width < ${BREAKPOINT_WIDTHS.xs}px)`)).toEqual({
        ':where(.tl-root) .tl-filters': 'flex-flow:column;align-items:stretch;',
        ':where(.tl-root) .tl-filters > *': 'width:auto;',
        ':where(.tl-root) .tl-reset': 'align-self:flex-start;margin-top:0;',
      });
    });

    it("puts the filter bar's rules after Tailwind's utilities, so they win over tl:w-48", () => {
      expect(css.lastIndexOf('.tl-filters > *')).toBeGreaterThan(css.lastIndexOf('.tl\\:flex'));
      const rule = rules().find((found) => found.selector.endsWith('.tl-filters > *'))!;
      const layer = rule.parent!.parent as { name: string; params: string };
      expect(`${layer.name} ${layer.params}`).toBe('layer utilities');
    });

    it('places react-grid-layout tiles from the left edge, in a right-to-left page too', () => {
      const item = rules().find((rule) => rule.selector === ':where(.tl-root) .react-grid-item')!;
      expect(item.toString()).toMatch(/left:\s*0/);
    });
  });

  // A host page's `text-align: center` (the Vite starter's `#root`) mustn't center tile text.
  describe('text alignment', () => {
    const textAlign = () =>
      rules().flatMap((rule) =>
        rule.nodes.flatMap((node) =>
          node.type === 'decl' && node.prop === 'text-align'
            ? [{ selector: rule.selector, value: node.value, rule }]
            : [],
        ),
      );

    it('starts text at the reading edge on the root, at zero specificity in the base layer', () => {
      const root = textAlign().filter((found) => found.selector === ':where(.tl-root)');
      expect(root.map((found) => found.value)).toEqual(['start']);
      const layer = root[0]!.rule.parent as { name: string; params: string };
      expect(`${layer.name} ${layer.params}`).toBe('layer base');
    });

    it('sets text-align on no descendant selector, so tl:text-center inside still centers', () => {
      const own = textAlign().filter((found) => !found.selector.startsWith('.tl\\:'));
      expect(own.map((found) => found.selector)).toEqual([':where(.tl-root)']);
    });

    it('generates tl:text-start for the table headers', () => {
      expect(css).toMatch(/\.tl\\:text-start\s*\{\s*text-align:\s*start/);
    });
  });

  // The page's own unlayered rules (`h2 {}`, `button:hover {}`) beat every layered rule, so one
  // rule outside the layers rolls them back on tileloom's elements (decision 194).
  describe("the page's element CSS", () => {
    // Keyframe steps are skipped by rules(), and @property holds no rule.
    const unlayered = () =>
      rules().filter((rule) => {
        for (let parent: Node | undefined = rule.parent; parent; parent = parent.parent) {
          if (parent.type === 'atrule' && (parent as AtRule).name === 'layer') return false;
        }
        return true;
      });

    it('has one rule outside a layer: all: revert-layer on elements with a tl: class', () => {
      const outside = unlayered();
      expect(outside.map((rule) => rule.selector)).toEqual([
        ".tl-root :is([class^='tl:'], [class*=' tl:']):where(:not(.tl-root, .tl-link))",
      ]);
      const declarations = outside[0]!.nodes.map((node) => node.toString());
      expect(declarations).toEqual(['all: revert-layer']);
    });

    it("comes after tileloom's own layer blocks", () => {
      const root = postcss.parse(css);
      // Tailwind's `properties` layer, with fallbacks for its own variables, is written last.
      const layers = root.nodes.filter(
        (node) =>
          node.type === 'atrule' &&
          node.name === 'layer' &&
          node.nodes &&
          ['theme', 'base', 'components', 'utilities'].includes(node.params),
      );
      // The only rule outside a layer, as the test above checks.
      const rule = root.nodes.find((node) => node.type === 'rule')!;
      expect(rule).toBeDefined();
      expect(root.index(rule)).toBeGreaterThan(root.index(layers.at(-1)!));
    });

    // A class that merely contains "tl:" is the host's: Tailwind's `rtl:text-right` once took
    // all of a host element's padding and background away (decision 194).
    it('reaches only elements with a class that starts with tl:', () => {
      const [{ selector }] = unlayered() as [Rule];
      const { document } = new JSDOM(`
        <div class="tl-root">
          <div id="first" class="tl:flex"></div>
          <div id="later" class="react-grid-item tl:min-w-0 cssTransforms"></div>
          <div id="variant" class="tl:hover:bg-accent"></div>
          <div id="rtl" class="p-5 bg-red rtl:text-right"></div>
          <div id="rtl-first" class="rtl:text-right p-5"></div>
          <div id="ltr" class="ltr:ml-2"></div>
          <div id="host" class="host-btn"></div>
          <a id="link" class="tl-link tl:underline"></a>
          <div id="nested" class="tl-root tl:flex"></div>
        </div>
        <div id="outside" class="tl:flex"></div>`).window;
      const reached = [...document.querySelectorAll(selector)].map((node) => node.id);
      expect(reached).toEqual(['first', 'later', 'variant']);
    });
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
