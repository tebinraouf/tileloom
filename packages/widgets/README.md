# @tileloom/widgets

Optional built-in widgets for [tileloom](https://github.com/tebinraouf/tileloom#readme). Register
the ones you want alongside your own widget types.

The build starts with `'use client'`, so a React Server Component can import it directly.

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
- In a right-to-left page (`dir="rtl"` on `<html>` or any wrapper) the card follows the page, and
  each number keeps its own direction: `-1,200` and `+7.4%` keep the sign before the digits, and
  `42 errors` keeps the unit after the number. Each number is in a `<bdi>`, including the ones
  your `comparedTo` and `ofTarget` labels place, so the text is unchanged. A test that looks for
  `getByText('vs 1,000 orders')` should use `toHaveTextContent` on its element instead.

To translate its text or fix the number locale, build your own copy:

```ts
import { createKpiWidget } from '@tileloom/widgets/kpi';

const kpi = createKpiWidget({
  locale: 'de-DE',
  labels: { up: 'Gestiegen', down: 'Gesunken', comparedTo: (previous) => `ggü. ${previous}` },
});
```

## Table

`@tileloom/widgets/table` (also exported from the package root).

```ts
import { table } from '@tileloom/widgets/table';
```

- Input: `rows` (one table result).
- Cells are formatted by column type: numbers and dates in the locale's format, booleans as
  Yes and No, and missing values as a dash. Everything is shown as text, never as HTML.
- Click a column header to sort; click again to reverse. Text sorts A to Z first, ignoring
  case; numbers and dates sort largest first. Missing values stay at the end either way.
- Tables with more than 100 rows only render the rows in view, so thousands of rows scroll
  smoothly. Shorter tables render every row, so browser search finds them all.
- Options: `sortable`, `decimals` and `compact` (short numbers such as `1.2M`).

`createTableWidget({ labels, locale })` sets the Yes and No text and the locale used for
formatting and sorting.

## List

`@tileloom/widgets/list` (also exported from the package root).

```ts
import { list } from '@tileloom/widgets/list';
```

- Input: `items` (one table result). Each row becomes an item.
- An item shows main text, an optional second line, and a value on the right. By default these
  are the first text column, the next text or date column and the first number column. The
  `primary`, `secondary` and `value` options name columns by key instead; a key that isn't in
  the result leaves that part empty.
- Like the table, lists over 100 items render only the items in view.
- Options: `primary`, `secondary`, `value`, `decimals` and `compact`.

`createListWidget({ labels, locale })` works like `createTableWidget`.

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
- In a right-to-left page the chart is not mirrored: time runs left to right and the y axis is on
  the left, as in most charts in Arabic news outlets. The legend moves to the top right. Series
  names, categories and the axis name from your data keep their own reading order, so
  `مبيعات Q1` reads correctly in any page.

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
- Colors, the screen-reader table and right-to-left pages work as in the line chart. Horizontal
  bars keep their categories on the left.

`createBarWidget({ labels, locale })` works like `createKpiWidget`.

In a right-to-left page, numbers keep their own direction and charts keep time running left to
right. Pass translated `labels` and a `locale` such as `ar-EG` or `he-IL` to match your app.

Questions go to [GitHub Discussions](https://github.com/tebinraouf/tileloom/discussions).
