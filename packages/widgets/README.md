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

Coming next: line and bar charts (ECharts, each on its own entry point), a table and a list.
