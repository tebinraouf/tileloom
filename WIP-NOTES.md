# WIP: the host page's unlayered element CSS (h2 {}, button {}) restyles tileloom

Roadmap item (ROADMAP.md, "## Next"): "A host's own element rules outside a cascade layer beat
tileloom's layered utilities ... Decide how tileloom keeps its own layout without raising
specificity everywhere."

Status: engineer round 2 done (2026-12-14): all 7 round-1 findings addressed (selector now `:is([class^="tl:"], [class*=" tl:"])`; grid and tile frames get tl:grid / tl:min-w-0; tests/ssr-smoke.mjs regexes updated for the new grid class). Next: review round 2. Review rounds used: 1 of 3.

Engineer round 1 deviations: selector is `.tl-root [class*='tl:']:where(:not(.tl-root, .tl-link))`
(plain text links get an internal `tl-link` class in app ui.tsx; button-styled links get tileloom's
styles; nested `.tl-root` excluded so `.tl-root {}` overrides keep working); more unclassed app
elements fixed; Dashboard.tsx invalid-notice div/code left as is; smoke fixture omits :root/body/#root;
examples smoke script gained a CHROMIUM env override; placement test checks after the four named
layers (Tailwind emits `@layer properties` last). CSS 4,101 B brotli.

## Review round 1 (2026-12-14): CHANGES REQUIRED

Security review: clean. pnpm verify and pnpm audit pass.

1. BLOCKING. packages/react/src/styles/tileloom.css:310: `[class*='tl:']` is a substring match, so a host class such as Tailwind's `rtl:text-right` matches, and host elements in custom widgets / input components lose all unlayered host styles (reproduced: `<div class="p-5 bg-red rtl:text-right">` lost its padding and background). Fix: `.tl-root :is([class^='tl:'], [class*=' tl:']):where(:not(.tl-root, .tl-link)) { all: revert-layer }` (still 0,2,0). Update styles.test.ts:225 expected selector, `unmarked()` in scripts/examples/host-css.mjs:38 (same substring bug), the CSS comment, decision 194 (docs/decisions.md ~1971), and give the smoke step's injected host button a class like `host-btn rtl:text-right` so the case stays guarded.
2. Non-blocking. Dashboard.tsx:575 and :607: before the grid is measured (SSR / pre-hydration) the `.tl-grid` div and each `data-tl-widget` wrapper have no `tl:` class. Add a marker class that doesn't change layout, or list them under "Left out" in decision 194.
3. Non-blocking. .changeset/host-element-css.md: say directly that existing `.tl-root …` rules (0,2,0 or less) are now ignored and should start with `:root .tl-root`. (Coordinator: keep it a patch; it is a fix.)
4. Non-blocking. Dashboard.stories.tsx:575 duplicates scripts/examples/vite-starter.css; import with `?raw` if Storybook's build allows, else add a keep-in-sync comment.
5. Non-blocking. docs/decisions.md:327-328: decision 29 still says "that is left for later. (See decision 194.)"; reword to "Decision 194 handles this."
6. Non-blocking. packages/app/src/react/pages.tsx:512: footer marker `tl:flex` changes layout; use `tl:block`.
7. Non-blocking. scripts/examples/smoke.mjs:865: CHROMIUM comment should say to point at a headless shell (full Chrome requests /favicon.ico and the react-router example fails).

## Design spec

# Spec: tileloom keeps its own layout when the host page has unlayered element CSS

I changed nothing in the repo (`git status` is clean). I built the packages, ran a scratch Vite harness, measured in Playwright Chromium at deviceScaleFactor 1, and stopped the server afterwards.

Scratch files are in `/tmp/claude-0/-home-user-tileloom/b2422664-9d62-5984-bb82-b619d4dcd36f/scratchpad/`:

- `vite-starter.css`
- `measure.cjs`, `probe.cjs`, `probe2.cjs`, `unclassed.cjs`
- `fix2.css`, `fix2b.css`, `fix3.css`, `fix4.css`, `tw3.css`
- the screenshots: `shot-host-edit-1280.png` and `shot-host-dialog-1280.png` (before), `shot-fix4-dialog-1280.png` (after)

## 1. The user problem (measured with the Vite starter CSS, 1280px, dark scheme)

All of tileloom's CSS is in layers. Any unlayered host rule beats it, even one with lower specificity.

| What                                       | Without host CSS                                          | With Vite starter CSS                                                                                |
| ------------------------------------------ | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Dashboard title (`h2`)                     | 18px, margin 0, 28px tall                                 | 24px, `margin-bottom` 8px, 37px tall. Its centre sits 4.5px above the buttons' centre (185.5 vs 190) |
| Toolbar buttons                            | 34px tall, padding 6/12, radius 6, 14px text, transparent | 44px tall, padding 9.6/19.2, radius 8, 16px text, `#1a1a1a` background                               |
| Primary buttons (Save, Next, "Log a sale") | readable                                                  | `#1a1a1a` background with `Canvas` text (dark on dark): the label can't be seen                      |
| Tile action icon buttons                   | normal                                                    | dark pills                                                                                           |
| Table sort buttons                         | 22px                                                      | 39px dark pills                                                                                      |
| Wizard heading (`h2`)                      | 16px                                                      | 24px plus 8px margin                                                                                 |
| Hover                                      | tileloom's tint                                           | purple `#646cff` border                                                                              |
| Keyboard focus                             | tileloom's 2px ring                                       | `outline: 4px auto` on top of the ring, so two rings                                                 |
| 375px wide, `dir="rtl"`                    | edit toolbar wraps to 3 rows of 34px                      | 4 rows of 44px                                                                                       |

- **Filter inputs and selects:** unchanged, because the Vite starter has no `input` rule. Any host that does have one hits the same problem.
- **Tailwind v3 hosts (unlayered preflight):** every toolbar button loses its 1px border, and Save loses its primary background.

## 2. The chosen approach

Add one unlayered rule at the end of `packages/react/src/styles/tileloom.css`, after every `@layer` block:

```css
/* Your page's element rules (h2 {}, button:hover {}, …) stop at tileloom's own elements: on
   them, every unlayered declaration is rolled back to tileloom's layers. Only elements with a
   tl: class are tileloom's, so your widgets and input components keep your styles. Not links:
   they keep your link colour. */
.tl-root [class*='tl:']:where(:not(a)) {
  all: revert-layer;
}
```

How it works:

- `revert-layer` in unlayered CSS throws away every unlayered declaration for that element, including the host's. The element then gets its value from the layers: tileloom's `base`, `components` and `utilities`, including state variants like `tl:hover:` and `tl:focus-visible:`. Where no layer sets a value, the browser's default applies.
- tileloom's own utilities still win, and no specificity is raised anywhere else.
- The specificity is 0,2,0. That beats `h2`, `article h3`, `button:hover`, `button:focus-visible`, `input[type=text]`, `.card h2`, `[type=button]` and `input:invalid`.

What I measured with this rule (the measured rule was the same without `:where(:not(a))`):

- **Matches the page without host CSS:** with the Vite starter it gives exactly the values from section 1's left column: title 18px, centre level with the buttons (197 and 197), buttons 34px, hover tint, ring only. Primary buttons are readable.
- **No change for pages without host CSS:** with no host CSS, every value is identical to today.
- **Load order doesn't matter:** same result whether the host CSS loads before or after tileloom's.
- **RTL and 375px:** fixed too.
- **Tailwind v3 preflight:** borders and the primary background come back.
- **Host content keeps its styles:** in a custom widget, `.host-btn`, a plain `<button>` and an `h4` keep the host's rules. A host input component (`.host-input`) keeps its 3px green border.

Size:

- CSS goes from 4,054 B to about 4,085 B brotli, against the 12 kB budget. Tailwind's minifier kept it as `.tl-root [class*=tl\:]{all:revert-layer}` at the top level, outside any layer.
- JavaScript: 0 B.

### Options I rejected, with what I measured

- **A. The existing zero-specificity reset in `base`** (`:where(.tl-root) :where(h1…h6)`): it is already in the file, and the host's `h2` still gives 24px. A layered rule always loses to an unlayered one.
- **B. Unlayered reset with fixed values:**
  - With `:where(.tl-root) :where(h2, button, …)`: no change, because it ties with or loses to the host rule.
  - With `.tl-root :where(…)` (0,1,0): it also beats tileloom's own layered utilities. The title dropped to 16px (losing `tl:text-lg`), buttons had padding 0 and were 24px tall with radius 0, and the primary background went transparent.
- **C. `.tl-root :where(<element list>) { all: revert-layer }` (0,1,0):**
  - Fixes the sizes, but `button:hover` (0,1,1) still adds the purple border and `button:focus` still draws the 4px outline.
  - It also wiped host content: the custom widget's `.host-btn` lost its padding and red background, a host `h4` went from 22px to 16px, and the host input component lost its border.
  - Custom widget bodies and `inputComponents` render straight into tileloom's DOM with no wrapper.
- **D. Ship the utilities unlayered, or use Tailwind's `important`:**
  - Unlayered `.tl\:text-lg` (0,1,0) still loses to `button:hover`.
  - It breaks the base → components → utilities ordering the filter bar relies on.
  - `important` stops host `!important` overrides and `.tl-root` overrides from working at all.
- **E. Tell hosts to use `@import … layer()`:**
  - It works only if the host's layer is declared before tileloom's. Declared after, everything was still broken.
  - Even when it works, host rules still reach elements where tileloom relies on browser defaults (table sort button padding 1px 6px → 8.4/16.8).
  - Every host has to know about it, and it can't fix Tailwind v3 or third-party CSS.
- **F. Opt-in stylesheet:** the default would stay broken for the most common starter, and it is a second file to budget.
- **G. `@scope` or Shadow DOM:**
  - `@scope` needs wrapper elements around host slots (DOM and JavaScript change), and built-in and custom widgets share the same slot.
  - Shadow DOM breaks inherited theming, server rendering and portals.

## 3. What is protected and what still comes from the host

**Protected:** every CSS property except custom properties, `direction` and `unicode-bidi`, on every element inside `.tl-root` that has a `tl:` class, except `<a>`. This covers:

- the toolbar
- tile `article`, `header` and `h3`
- the dialogs and wizard (`h2`, `h3`, `fieldset`, `legend`, radios)
- the filter bar
- form tile `label`, `input`, `select`, `textarea` and buttons
- the table widget's `table`, `thead`, `th`, `td`, row `tr` and sort buttons
- the list and KPI widgets
- `@tileloom/app` pages

**Still from the host:**

- Anything set on `.tl-root` or its ancestors is inherited as before: `color`, `font-*`, `line-height`, `letter-spacing`, `color-scheme`, `accent-color`, `text-align` (decision 29's `.tl-root { text-align }` override, measured working) and `dir`.
- `--tl-*` tokens, set anywhere, even on a tileloom element, because `all` doesn't touch custom properties.
- Rules for `.tl-root` itself. It is the host's placement handle; `section { padding }` still applies to it.
- Links (`a`): the host's link colour, weight and hover colour.
- Pseudo-elements: `::placeholder`, `::selection`, `::backdrop`, scrollbars.
- Everything rendered by host code: custom widget bodies and `inputComponents`.

**Gaps to close while implementing:** `unclassed.cjs` found tileloom elements with no `tl:` class:

- table widget: header `<tr>`, `<tbody>` and the virtual spacer `<tr>`s (`packages/widgets/src/table.tsx` 133/174/176/205)
- `packages/app/src/react/pages.tsx` `tr`, `tbody` and `div` (93/123/512)
- `Dashboard.tsx:552` `div` and `code`
- `option`
- react-grid-layout item and handle divs
- one `p` and one `span` (not located)

Give the table and app ones a real utility class. The others can go on a test allowlist with a reason (`option`, react-grid-layout and SVG descendants).

## 4. Escape hatch and precedence (most to least important)

1. A host `!important` rule always wins, because tileloom uses no `!important`.
2. A host rule with specificity above 0,2,0 wins, including any rule with an ID. The documented form is `:root .tl-root h2 { … }`; `.my-class.tl-root h2` through the `className` prop also works. Measured 30px.
3. A cascade layer of the host's declared after tileloom's wins over tileloom's utilities. This already worked before; document it as a fact, but don't make the layer names a contract.
4. A host rule at exactly 0,2,0 depends on load order.
5. A host rule below 0,2,0 is ignored on tileloom's elements. That includes `.tl-root h2` (0,1,1), measured as still 18px.

Theming stays `--tl-*` and presets.

## 5. States (buttons, inputs, headings)

- **Default:** tileloom's sizes, padding, radius and borders.
- **Hover and active:** `tl:hover:bg-accent`. Host `button:hover` is ignored (measured).
- **Focus-visible:** tileloom's 2px `--tl-ring` box-shadow only. Host `button:focus` and `:focus-visible` outlines are dropped, so there is no double ring (measured: before `outline: 4px auto` plus the ring, after the ring alone). A host that wants its own ring sets `--tl-ring`.
  - Existing problem, not caused by this change: `tl:outline-none` hides focus in Windows forced-colors mode. Follow-up: switch to `tl:outline-hidden`.
- **Disabled:** `tl:disabled:opacity-50` and `pointer-events-none`. Host `button:disabled` (0,1,1) is ignored.
- **Loading** (`aria-busy`, "Working…"): no change; the styling is tileloom's own.
- **Error:** `tl:aria-invalid:border-destructive`. Host `input:invalid` and `[aria-invalid]` are ignored.
- **Empty:** placeholder colour still comes from the host's `::placeholder`.
- **Headings:** they have no states; size, weight and margin are protected.

## 6. RTL and narrow widths

- `all` leaves `direction` alone, `text-align: start` still comes from the root, and the grid's `direction: ltr` is unaffected.
- At 375px RTL the toolbar goes back to 3 rows of 34px, and the filter bar's container-query stacking is unchanged.

## 7. Public API

- No new prop, export, class name, CSS variable or layer name.
- The documented contract is:
  - `.tl-root` (already documented)
  - "rules on tileloom's own elements need `!important` or more than 0,2,0 of specificity, e.g. `:root .tl-root …`"
- The `tl:` marker is internal. Don't document it as something hosts can use.
- Add a changeset (patch, `@tileloom/react`): "Your page's element CSS no longer resizes or restyles the dashboard's own headings, buttons, inputs and tables."

## 8. Text to add

**README** (short subsection after the Quickstart, "Your page's CSS and the dashboard"):

> The dashboard takes your page's text colour, font, alignment and light or dark mode from the element you put it in, and your `--tl-*` variables. Your rules for element types, like `h2 {}`, `button {}` or `button:hover {}`, apply to your elements only: tileloom's own headings, buttons, inputs and tables keep their sizes, spacing and look. Your widgets and input components keep your styles, and links keep your link colour. To change tileloom's own elements on purpose, use `!important` or a selector that starts with `:root .tl-root`, for example `:root .tl-root h2 { font-size: 1.25rem }`.

**docs/decisions.md:**

- Append to decision 29's text-align paragraph: "(See decision 194.)"
- Add a new section, e.g. "## The page's element CSS", with decision 194:

> 194. tileloom's elements ignore the host's unlayered element rules. One rule outside any layer, `.tl-root [class*='tl:']:where(:not(a)) { all: revert-layer }`, rolls back every unlayered declaration on elements that carry a `tl:` class, so they take tileloom's layered styles or the browser's. Its specificity is 0,2,0, so it beats `h2`, `button:hover`, `button:focus-visible`, `input[type=text]` and `.card h2`.
>
> Measured with the Vite starter's CSS: the title had gone from 18px to 24px with an 8px margin, the toolbar buttons from 34px to 44px, primary buttons were dark on dark, and focus showed two rings. All of these are back to the values without host CSS. The Tailwind v3 preflight no longer removes button borders.
>
> - Selecting by the `tl:` class leaves custom widgets and input components alone. A list of element types did not: it wiped a host `.btn` inside a custom widget, and it lost to `button:hover`.
> - Inherited values set on `.tl-root` or above still flow in, and so do `--tl-*` tokens (custom properties are outside `all`), `dir` and the host's link colour.
> - A host restyles tileloom's elements with `!important`, a selector above 0,2,0 such as `:root .tl-root h2`, or a layer declared after tileloom's. A host rule with an ID wins too; that is the known limit.
> - Rejected:
>   - a reset in `base` (layered rules always lose)
>   - fixed-value unlayered resets (they beat tileloom's own utilities)
>   - unlayered utilities or `important`
>   - `@import layer()` as the fix (order-dependent)
>   - an opt-in file
>   - `@scope` or Shadow DOM
> - CSS goes from 4,054 B to about 4,085 B brotli, against the 12 kB budget. JavaScript is unchanged.

**ROADMAP:** tick the item.

**Storybook:** add a `HostElementStyles` story (and an RTL variant). Its decorator injects the Vite starter's `h1`, `h2`, `a`, `button`, `button:hover` and `button:focus` rules through a `<style>` element that unmounts with the story. Use `defaultMode: 'edit'`, plus one custom widget containing a class-styled host button.

## 9. Tests

1. **`packages/react/src/styles/styles.test.ts` (postcss on the compiled CSS):**
   - Exactly one rule has a non-`@layer` parent, apart from `@property` and keyframes. Its selector is `.tl-root [class*=tl\:]:where(:not(a))`, its only declaration is `all: revert-layer`, and it comes after the last `@layer` block.
   - Allow `all` in the "does not pick colors or fonts" test explicitly.
2. **`scripts/examples/smoke.mjs` and `apps/crm/smoke.mjs` (Playwright, already in CI):** a new step, "the page's element CSS doesn't reach the dashboard".
   - Record computed styles first, then `addStyleTag` with the Vite starter rules from a fixture file.
   - The title's `font-size`, `margin` and height are unchanged.
   - The title's vertical centre is within 1px of the Edit button's.
   - The Edit and Save buttons' padding, height, radius and background are unchanged.
   - Hovering Edit gives the same `border-color` as before.
   - After a Tab, the focused toolbar button has `outline-style: none` and a ring in `box-shadow`.
   - The wizard `h2`'s `font-size` and the Next button's background are unchanged.
   - Append a `<button class="host-btn">` into a tile body. It keeps the host's `.host-btn` padding (the guard for host content).
   - CRM only: an app link's colour equals the host's `a` colour.
3. **DOM audit in the same smoke step:** after opening edit mode, the wizard, Edit filters and Settings, every element inside `.tl-root` has a `tl:` class, or is an `a`, `option`, react-grid-layout item or handle, an SVG descendant, or an element the test added.
4. Don't use jsdom computed styles: jsdom doesn't implement cascade layers or `revert-layer`.
5. `size-limit` stays green with no budget change.

## 10. Deliberately left out

- **Host rules beyond the reach of the 0,2,0 rule:** rules with an ID (`#root h2` measured: wins at 40px), rules above 0,2,0 such as `input[type=text]:focus` or `button:not(:disabled):hover`, and `!important` rules.
- **Host layered CSS:** a host layer declared after tileloom's (including CSS that reaches the dashboard through `.prose` from Tailwind Typography; `not-prose` avoids that).
- **Host CSS on `.tl-root` itself**, and on pseudo-elements.
- **The link exclusion is a judgment call:** links keep the host's link colour. I didn't run it in the browser; the implementer should check it.
- **Small follow-ups found along the way:**
  - The table sort button relies on the browser's default padding, which a layered host rule can still change. Give it an explicit padding.
  - Forced-colors focus (`tl:outline-hidden`), as in section 5.
  - Unlayered react-grid-layout CSS that a host imported still affects tile wrappers that have no `tl:` class.
