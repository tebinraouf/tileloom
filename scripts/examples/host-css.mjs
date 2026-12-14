// Shared by the examples' smoke test and the CRM's: the host page's own unlayered element CSS
// (`h2 {}`, `button:hover {}`) mustn't reach tileloom's elements (decision 194).
import { fileURLToPath } from 'node:url';

/** The Vite starter's element rules, plus a `.host-btn` rule for host content. */
export const VITE_STARTER_CSS = fileURLToPath(new URL('vite-starter.css', import.meta.url));

/** The computed values of `props` on the locator's element, by property name. */
export const computed = (locator, props) =>
  locator.evaluate((node, names) => {
    const style = node.ownerDocument.defaultView.getComputedStyle(node);
    return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]));
  }, props);

/** The element's vertical centre on the page. */
export const middle = (locator) =>
  locator.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return box.top + box.height / 2;
  });

/**
 * The elements inside a `.tl-root` that have no `tl:` class, which the page's element CSS would
 * still reach, as `tag "text"`. A `tl:` class starts the class attribute or follows a space, as
 * in the rule in tileloom.css: a host class like `rtl:text-right` isn't one. Left out, each for
 * a reason:
 * - `option`: a browser draws it with little CSS, and its select has the class.
 * - react-grid-layout's grid and resize handles: the tiles inside have the class.
 * - SVG and ECharts' own nodes: the drawing, inside a container that has the class.
 * - anything hidden (`[hidden]`, or inside `tl:sr-only`): nothing on screen to restyle.
 * - the span in a status line: it only makes a repeated message new to screen readers.
 * - `[data-host]`: what the test itself added, as a host would.
 */
export const unmarked = (page) =>
  page
    .locator('.tl-root *')
    .evaluateAll((nodes) =>
      nodes
        .filter(
          (node) =>
            !node.matches('[class^="tl:"], [class*=" tl:"], option, .react-grid-layout') &&
            !node.matches('.react-resizable-handle, [role="status"] > span') &&
            !node.closest('svg, [_echarts_instance_], [hidden], .tl\\:sr-only, [data-host]'),
        )
        .map((node) => `${node.tagName.toLowerCase()} "${node.textContent.trim().slice(0, 30)}"`),
    );
