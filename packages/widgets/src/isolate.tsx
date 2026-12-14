import type { ReactNode } from 'react';

// Private-use characters that mark where each number lands in a label's text.
const OPEN = '\uE000';
const CLOSE = '\uE001';
// tileloom's elements carry a `tl:` class (decision 194); `display: inline` is a `<bdi>`'s own.
export const BDI = 'tl:inline';

/**
 * A label in a `<bdi>` of its own, with every number it was given in a `<bdi>` inside it. The
 * outer one gives the label its own direction from its first letter, so `vs $55,210` stays in
 * that order in a right-to-left page; the inner ones keep a sign or unit with its digits, as in
 * `مقابل -1,290`. The label is called with marked numbers and its result split on the marks. If
 * a number is missing, repeated or changed, or the text differs from the plain call, the plain
 * string is shown instead. Either way the text is the same, and it is only ever rendered as
 * text.
 */
export function isolateNumbers<A extends string[]>(
  label: (...numbers: A) => string,
  ...numbers: A
): ReactNode {
  const plain = label(...numbers);
  const marked = label(...(numbers.map((number) => OPEN + number + CLOSE) as A));
  const parts = marked.split(/[\uE000\uE001]/);
  // Every odd part sits between two marks: together they must be the numbers, each once.
  const inner = parts.filter((_, i) => i % 2).sort();
  const sorted = [...numbers].sort();
  const split =
    parts.length === numbers.length * 2 + 1 &&
    inner.every((part, i) => part === sorted[i]) &&
    parts.join('') === plain;
  return (
    <bdi className={BDI}>
      {split
        ? parts.map((part, i) =>
            i % 2 ? (
              <bdi key={i} className={BDI}>
                {part}
              </bdi>
            ) : (
              part
            ),
          )
        : plain}
    </bdi>
  );
}
