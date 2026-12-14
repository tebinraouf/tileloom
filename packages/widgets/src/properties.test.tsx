import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import * as z4 from 'zod/v4/core';
import type { SeriesResult } from '@tileloom/react';
import { barChartOption, barOptionsSchema } from './bar';
import { chartTable, defaultChartLabels, isolate, plottedOf } from './charts/cartesian';
import type { ChartTheme } from './charts/theme';
import { isolateNumbers } from './isolate';
import { lineChartOption, lineOptionsSchema } from './line';

// Property-based tests: fast-check generates the inputs. Labels are the host's code and their
// output, like chart names and categories, can be any text, so these cover what nobody thought
// to write by hand.

// Any text, weighted towards the characters the code treats specially.
const special = fc.constantFrom('\uE000', '\uE001', '\u2068', '\u2069', '\u200E', '-', '%', ' ');
const text = fc.string({
  unit: fc.oneof({ weight: 3, arbitrary: fc.string({ unit: 'grapheme', maxLength: 1 }) }, special),
  maxLength: 12,
});

/** A label built from pieces of text and its arguments, used any number of times. */
const label = fc.array(fc.oneof(text, fc.nat(2)), { maxLength: 6 }).map(
  (pieces) =>
    (...numbers: string[]) =>
      pieces.map((piece) => (typeof piece === 'number' ? (numbers[piece] ?? '') : piece)).join(''),
);

const rendered = (node: ReturnType<typeof isolateNumbers>) => render(<p>{node}</p>).container;

describe('isolateNumbers', () => {
  it('always shows exactly the text of the plain label call', () => {
    fc.assert(
      fc.property(label, text, text, (format, share, target) => {
        const container = rendered(isolateNumbers(format, share, target));
        expect(container.textContent).toBe(format(share, target));
      }),
    );
  });

  it('puts the label in one <bdi>, and only the numbers it was given in a <bdi> inside it', () => {
    fc.assert(
      fc.property(label, text, text, (format, share, target) => {
        const container = rendered(isolateNumbers(format, share, target));
        expect([...container.querySelectorAll('p > *')].map((el) => el.tagName)).toEqual(['BDI']);
        const elements = [...container.querySelectorAll('p > bdi *')];
        expect(elements.every((element) => element.tagName === 'BDI')).toBe(true);
        const isolated = elements.map((element) => element.textContent).sort();
        if (isolated.length > 0) expect(isolated).toEqual([share, target].sort());
      }),
    );
  });

  it('shows any label output as text, never as markup', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), text, (output, number) => {
        const container = rendered(isolateNumbers((_: string) => output, number));
        expect(container.textContent).toBe(output);
        expect(container.querySelectorAll('p > bdi *')).toHaveLength(0);
      }),
    );
  });
});

const theme: ChartTheme = {
  text: 'rgb(10, 10, 10)',
  muted: 'rgb(100, 100, 100)',
  border: 'rgb(220, 220, 220)',
  popover: 'rgb(255, 255, 255)',
  popoverText: 'rgb(10, 10, 10)',
  fontFamily: 'sans-serif',
  palette: ['#111111'],
};

/** A string-axis series result with any names and categories. */
const stringSeries: fc.Arbitrary<SeriesResult> = fc.record({
  x: fc.record({ type: fc.constant('string' as const), label: fc.string() }),
  series: fc.array(
    fc.record({
      key: fc.string(),
      label: fc.string(),
      points: fc.array(fc.tuple(fc.string(), fc.oneof(fc.double(), fc.constant(null))), {
        maxLength: 6,
      }),
    }),
    { minLength: 1, maxLength: 3 },
  ),
});

describe('chart text from the data', () => {
  it('is isolated wherever ECharts draws it, and lines points up with their category', () => {
    fc.assert(
      fc.property(stringSeries, fc.boolean(), (result, rtl) => {
        const option = lineChartOption([result], [], z4.parse(lineOptionsSchema, {}), {
          ...theme,
          rtl,
        });
        const xAxis = option.xAxis as { name: string; data: string[] };
        const series = option.series as { name: string; data: [string, unknown][] }[];
        expect(xAxis.name).toBe(isolate(result.x.label!));
        expect(new Set(xAxis.data)).toEqual(
          new Set(result.series.flatMap((s) => s.points.map(([x]) => isolate(String(x))))),
        );
        series.forEach((line, i) => {
          expect(line.name).toBe(isolate(result.series[i]!.label!));
          for (const [x] of line.data) expect(xAxis.data).toContain(x);
        });
      }),
    );
  });

  it('is isolated on bar charts too, and the screen-reader table keeps it as it is', () => {
    fc.assert(
      fc.property(stringSeries, fc.boolean(), (result, horizontal) => {
        const option = barChartOption([result], z4.parse(barOptionsSchema, { horizontal }), theme);
        const axis = (horizontal ? option.yAxis : option.xAxis) as { data: string[] };
        expect(axis.data.every((category) => /^\u2068[^]*\u2069$/.test(category))).toBe(true);
        const table = chartTable(plottedOf([result]), { format: 'number' }, defaultChartLabels);
        expect(table.columns).toEqual([
          result.x.label,
          ...result.series.map((s) => s.label ?? s.key),
        ]);
      }),
    );
  });
});
