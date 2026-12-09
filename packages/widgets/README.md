# @tileloom/widgets

Optional built-in widgets for [tileloom](https://github.com/tebinraouf/tileloom#readme). Register
the ones you want alongside your own widget types.

```tsx
import { Dashboard } from '@tileloom/react';
import { kpi } from '@tileloom/widgets/kpi';
import '@tileloom/react/styles.css'; // also styles the built-in widgets

<Dashboard dashboard={saved} widgetTypes={[kpi]} dataSources={sources} />;
```

## KPI card

`@tileloom/widgets/kpi` (also exported from the package root).

- Inputs: `value` (a scalar, required) and `target` (a scalar, optional).
- Shows the value, the result's `label`, the change from `previous`, and progress toward the
  target.
- Options: `format` (`auto`, `number`, `percent`, `currency`), `currency`, `decimals`,
  `compact` and `higherIsBetter`. With `auto`, a value whose `unit` is a currency code such as
  `USD` shows as money, and any other unit follows the number.
- A change in the wrong direction uses the theme's `destructive` color. Every change also has an
  arrow and screen-reader text, so color isn't the only signal.

To translate its text or fix the number locale, build your own copy:

```ts
import { createKpiWidget } from '@tileloom/widgets/kpi';

const kpi = createKpiWidget({
  locale: 'de-DE',
  labels: { up: 'Gestiegen', down: 'Gesunken', comparedTo: (previous) => `ggü. ${previous}` },
});
```

## Line chart

`@tileloom/widgets/line` only. It isn't exported from the package root, so apps that don't use
it never load ECharts.

```ts
import { line } from '@tileloom/widgets/line';
```

- Inputs: `primary` (series, required) and `compare` (up to three series, optional, drawn
  dashed). Every series in a result becomes a line.
- The x axis follows the result: `date` gives a time axis, `number` a value axis and `string` a
  category axis in the order values first appear. A `null` y leaves a gap.
- Options: `smooth`, `area`, `legend` (shown only with more than one line), `startAtZero`,
  `format` (`number`, `percent`, `currency`), `currency` and `decimals`. Axis labels use compact
  numbers (`1.5M`); the tooltip shows them in full.
- Colors come from `--tl-chart-1` to `--tl-chart-5`. With none set, the first line uses the
  text color and the others use a color-blind-safe palette. The shadcn presets map them to
  shadcn's `--chart-1` to `--chart-5`.
- Screen readers get a table of the values instead of the chart.

`createLineWidget({ labels, locale })` works like `createKpiWidget`.

ECharts adds about 150 kB (brotli) for the parts the line chart uses. The bar chart shares
almost all of them: using both adds about 7 kB over using one.

## Bar chart

`@tileloom/widgets/bar` only, like the line chart.

```ts
import { bar } from '@tileloom/widgets/bar';
```

- Input: `primary` (series, required). Every series becomes a set of bars, side by side or
  stacked.
- The x values become categories. Strings keep the data source's order; dates and numbers are
  sorted, and dates are shown in the locale's format. The value axis always starts at zero.
- Options: `horizontal` (bars run left to right, first category on top), `stacked`, `legend`
  (shown only with more than one series), `format`, `currency` and `decimals`.
- Colors and the screen-reader table work as in the line chart.

`createBarWidget({ labels, locale })` works like `createKpiWidget`.

Coming next: a table and a list.
