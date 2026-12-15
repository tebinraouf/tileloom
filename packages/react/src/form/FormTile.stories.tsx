import { useId, useState, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { fn } from 'storybook/test';
import * as z from 'zod';
import {
  bind,
  bindVariable,
  defineDataSource,
  type Dashboard as DashboardJson,
  type JsonValue,
} from '@tileloom/core';
import { ActionError, defineAction } from '@tileloom/core/actions';
import preview from '../../../../.storybook/preview';
import { Dashboard } from '../Dashboard';
import { formWidget, type FormOptions } from '../form-widget';
import type { InputComponents, InputProps } from '../input-components';
import { defineWidgetType, type WidgetProps } from '../widget-type';

// Sample code only. A real action calls the app's API, and the server checks permission there.
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

// Stands in for the server: what the actions write and the data source reads.
const placed: { product: string; quantity: number }[] = [];

const orders = defineDataSource({
  id: 'orders',
  name: 'Orders',
  returns: 'scalar',
  async query(_, { signal }) {
    await wait(400, signal);
    return { value: placed.reduce((sum, order) => sum + order.quantity, 0) };
  },
});

function Count({ data }: WidgetProps) {
  const result = data.value?.[0];
  if (result?.shape !== 'scalar') return null;
  return <p className="tl:text-4xl tl:font-semibold">{String(result.data.value)}</p>;
}

const countType = defineWidgetType({
  type: 'count',
  name: 'Count',
  inputs: { value: { shapes: ['scalar'] } },
  component: Count,
});

const inputSchema = z.object({
  storeId: z.string().meta({ title: 'Store' }),
  region: z.enum(['eu', 'us']).default('eu').meta({ title: 'Region' }),
  product: z.string().min(1).meta({ title: 'Product', description: 'A product name.' }),
  quantity: z.number().int().min(1).default(1).meta({ title: 'Quantity' }),
  gift: z.boolean().default(false).meta({ title: 'Gift wrap' }),
});

const createOrder = defineAction({
  id: 'create-order',
  name: 'Create order',
  description: 'Adds an order to the current store.',
  inputSchema,
  invalidates: ['orders'],
  async run({ product, quantity }, { signal }) {
    await wait(700, signal);
    placed.push({ product, quantity });
  },
});

const placeOrder = defineAction({
  ...createOrder,
  confirm: 'Place this order?',
});

const outOfStock = defineAction({
  ...createOrder,
  async run(_, { signal }) {
    await wait(500, signal);
    throw new ActionError('The order was not placed.', {
      product: 'Out of stock.',
      storeId: 'This store takes no orders today.',
    });
  },
});

const refusedSilently = defineAction({
  ...createOrder,
  async run(_, { signal }) {
    await wait(500, signal);
    throw new ActionError('');
  },
});

let attempts = 0;
const flaky = defineAction({
  ...createOrder,
  async run(input, context) {
    await wait(500, context.signal);
    // Fails every other time, so Try again can be seen to work.
    if (attempts++ % 2 === 0) throw new Error('HTTP 503 from orders-internal');
    return createOrder.run(input, context);
  },
});

const syncNow = defineAction({
  id: 'create-order',
  name: 'Sync orders',
  description: 'Fetches the latest orders from the warehouse.',
  invalidates: ['orders'],
  run: (_, { signal }) => wait(700, signal),
});

function dashboardWith(
  options: FormOptions | Record<string, JsonValue>,
  extra: Partial<DashboardJson> = {},
): DashboardJson {
  return {
    version: 2,
    title: 'Orders',
    layout: {
      lg: [
        { i: 'form', x: 0, y: 0, w: 4, h: 9 },
        { i: 'count', x: 4, y: 0, w: 4, h: 3 },
      ],
    },
    widgets: [
      { id: 'form', type: 'form', title: 'New order', queries: [], options: options as never },
      {
        id: 'count',
        type: 'count',
        title: 'Units ordered',
        queries: [{ slot: 'value', dataSourceId: 'orders' }],
      },
    ],
    ...extra,
  };
}

const boundToPage = { action: 'create-order', inputs: { storeId: bind('storeId') } };

const meta = preview.meta({
  title: 'Dashboard/Form tile',
  component: Dashboard,
  args: {
    dashboard: dashboardWith(boundToPage),
    widgetTypes: [countType, formWidget],
    dataSources: [orders],
    actions: [createOrder],
    context: { storeId: 'harbor' },
    contextSchema: z.object({ storeId: z.string().meta({ title: 'store' }) }),
  },
  parameters: {
    docs: {
      description: {
        component:
          "A form tile runs one of the actions passed to `<Dashboard actions>`. Its form is generated from the action's `inputSchema`. Registering an action is not access control: `run` must still check permission on the server.",
      },
    },
  },
});

/**
 * Store follows the page, so it is shown read-only. Fill in a product and submit, with the button
 * or with Enter in a field: the action runs, the form resets and "Units ordered" fetches again,
 * because the action lists `orders` in `invalidates`.
 */
export const Default = meta.story({});

/**
 * Two bound inputs. Store comes from the page's context and Region from the Region filter above
 * the grid. Change the filter and the form's value follows it. Viewers can't edit either.
 */
export const BoundInputs = meta.story({
  args: {
    dashboard: dashboardWith(
      {
        action: 'create-order',
        inputs: { storeId: bind('storeId'), region: bindVariable('region') },
      },
      {
        variables: [
          {
            name: 'region',
            type: 'select',
            label: 'Region',
            default: 'eu',
            options: [
              { value: 'eu', label: 'Europe' },
              { value: 'us', label: 'United States' },
            ],
          },
        ],
      },
    ),
  },
});

/**
 * An action with `confirm` asks before it runs. The question replaces the button, and focus
 * goes to the question, not to Confirm, so holding Enter can't confirm by accident. Escape or
 * Cancel goes back.
 */
export const Confirm = meta.story({
  args: { actions: [placeOrder] },
});

/**
 * `run` throws an `ActionError` with a message for each of two fields. The messages show under
 * the fields, the error's own message shows above the button, and what was typed stays.
 */
export const Rejected = meta.story({
  args: { actions: [outOfStock] },
});

/**
 * `run` throws an `ActionError` with no message and no field messages. Viewers get the generic
 * message so the click doesn't look lost, but no Try again: the button is the retry.
 */
export const RejectedWithoutMessage = meta.story({
  args: { actions: [refusedSilently] },
});

/**
 * `run` throws something that isn't an `ActionError`. Viewers get a generic message and Try
 * again, and never the thrown error's text. Here the second attempt works.
 */
export const UnexpectedError = meta.story({
  args: { actions: [flaky] },
});

/** An action without an `inputSchema` needs nothing filled in, so the tile is one button. */
export const NoInputs = meta.story({
  args: {
    actions: [syncNow],
    dashboard: dashboardWith({ action: 'create-order' }),
  },
});

/**
 * The saved dashboard names an action the host didn't register, for example because this user
 * may not run it. The tile says so and offers nothing to submit.
 */
export const UnregisteredAction = meta.story({
  args: { actions: [] },
});

/**
 * Region is bound to a filter that has no default, so the tile waits until a viewer picks a
 * region. Anything typed before the filter is cleared again is still there afterwards.
 */
export const WaitingForFilter = meta.story({
  args: {
    dashboard: dashboardWith(
      {
        action: 'create-order',
        inputs: { storeId: bind('storeId'), region: bindVariable('region') },
      },
      {
        variables: [
          {
            name: 'region',
            type: 'select',
            label: 'Region',
            options: [{ value: 'eu' }, { value: 'us' }],
          },
        ],
      },
    ),
  },
});

/**
 * Actions never run while a dashboard is being edited: the form is a disabled preview. The
 * pencil opens the wizard, where step 2 picks the action and where each input comes from.
 */
export const EditMode = meta.story({
  args: { defaultMode: 'edit', onSave: fn(), onChange: fn() },
});

const bookVisit = defineAction({
  id: 'book-visit',
  name: 'Book a visit',
  inputSchema: z.object({
    email: z.email().meta({ title: 'Email' }),
    site: z.url().optional().meta({ title: 'Website' }),
    due: z.iso.date().meta({ title: 'Visit date' }),
    at: z.iso.datetime().optional().meta({ title: 'Call back at' }),
  }),
  async run(_input, { signal }) {
    await wait(700, signal);
  },
});

const withFormats = {
  actions: [bookVisit],
  dashboard: dashboardWith(
    { action: 'book-visit' },
    {
      layout: {
        lg: [
          { i: 'form', x: 0, y: 0, w: 4, h: 11 },
          { i: 'count', x: 4, y: 0, w: 4, h: 3 },
        ],
      },
    },
  ),
};

/**
 * Without `inputComponents`, tileloom's own input follows a string field's format: `z.email()`
 * gets `type="email"`, `z.url()` `type="url"` and `z.iso.date()` `type="date"`, the browser's
 * date picker. Email and URL boxes are always left to right. "Call back at" is
 * `z.iso.datetime()`, which stays a text box: a `datetime-local` input gives a value without
 * seconds or an offset, and the schema refuses it. The browser's own validation bubbles never
 * show; tileloom checks the values on blur and submit as for any other field.
 */
export const Formats = meta.story({ args: withFormats });

/**
 * The same form in a `dir="rtl"` page. Labels and the date box follow the page, and the email
 * and URL boxes stay left to right.
 */
export const FormatsRtl = meta.story({
  args: withFormats,
  decorators: [
    (Story) => (
      <div dir="rtl">
        <Story />
      </div>
    ),
  ],
});

// The rest of this file is `inputComponents`: a host app's own inputs inside tileloom's forms.
// The components below stand in for a host's design system. They are sample code, styled with
// the rules in HOST_CSS so they look nothing like tileloom's inputs.
const HOST_CSS = `
.demo-input, .demo-select { box-sizing: border-box; width: 100%; padding: 0.4rem 0.75rem;
  border: 2px solid currentColor; border-radius: 999px; background: transparent; color: inherit;
  font: inherit; text-align: start; }
.demo-input:focus-visible, .demo-select:focus-visible, .demo-switch:focus-visible {
  outline: 3px solid #2563eb; outline-offset: 2px; }
.demo-input[aria-invalid='true'], .demo-select[aria-invalid='true'] { border-color: #dc2626; }
.demo-input[readonly] { border-style: dashed; }
.demo-input:disabled, .demo-select:disabled, .demo-switch:disabled { opacity: 0.5; }
.demo-switch { width: 2.75rem; height: 1.5rem; padding: 2px; border: 2px solid currentColor;
  border-radius: 999px; background: transparent; color: inherit; }
.demo-switch::before { content: ''; display: block; width: 1rem; height: 1rem;
  border-radius: 50%; background: currentColor; transition: translate 120ms; }
.demo-switch[aria-checked='true']::before { translate: 1.25rem; }
[dir='rtl'] .demo-switch[aria-checked='true']::before { translate: -1.25rem; }
.demo-list { position: fixed; z-index: 10; margin: 0; padding: 0.25rem; list-style: none;
  border: 2px solid currentColor; border-radius: 0.75rem; background: Canvas; color: CanvasText;
  font: 0.875rem system-ui, sans-serif; }
.demo-list li { padding: 0.25rem 0.5rem; border-radius: 0.5rem; cursor: default; }
.demo-list li[data-active] { background: Highlight; color: HighlightText; }
`;

/** For fields whose schema says `format: "date"`, such as `z.iso.date()`. */
function HostDate({
  value,
  onChange,
  onBlur,
  controlProps,
  disabled,
  readOnly,
}: InputProps<'text'>) {
  return (
    <input
      {...controlProps}
      type="date"
      className="demo-input"
      value={value}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
    />
  );
}

/** One component for text and number fields: `kind` says which, and narrows `value` and `onChange`. */
function HostBox(props: InputProps<'text' | 'number'>) {
  const common = {
    ...props.controlProps,
    className: 'demo-input',
    disabled: props.disabled,
    readOnly: props.readOnly,
    onBlur: props.onBlur,
  };
  switch (props.kind) {
    case 'text':
      return (
        <input
          {...common}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
        />
      );
    case 'number':
      return (
        <input
          {...common}
          type="number"
          min={props.field.min}
          max={props.field.max}
          step={props.field.integer ? 1 : 'any'}
          value={props.value ?? ''}
          // An empty input is "no value", which is null and not 0.
          onChange={(event) =>
            props.onChange(event.target.value === '' ? null : event.target.valueAsNumber)
          }
        />
      );
  }
  return null;
}

function HostSwitch({
  value,
  onChange,
  onBlur,
  controlProps,
  disabled,
  readOnly,
}: InputProps<'boolean'>) {
  return (
    <button
      {...controlProps}
      type="button"
      role="switch"
      aria-checked={value}
      className="demo-switch"
      disabled={disabled}
      onClick={() => !readOnly && onChange(!value)}
      onBlur={onBlur}
    />
  );
}

/**
 * A select with a popup list. Focus stays on the button and `aria-activedescendant` names the
 * highlighted option. The list is portaled into the wizard's `<dialog>` when the control is
 * inside one: next to a modal dialog, anything under `document.body` can't be clicked.
 */
function HostSelect({
  field,
  value,
  onChange,
  onBlur,
  controlProps,
  disabled,
  readOnly,
}: InputProps<'select'>) {
  const listId = useId();
  const [open, setOpen] = useState<{ box: DOMRect; into: Element } | null>(null);
  const options = [...(field.required ? [] : [null]), ...field.choices];
  const [active, setActive] = useState(0);
  const show = (button: HTMLElement) => {
    if (readOnly) return;
    setActive(Math.max(0, options.indexOf(value)));
    setOpen({
      box: button.getBoundingClientRect(),
      into: button.closest('dialog') ?? document.body,
    });
  };
  const pick = (index: number) => {
    onChange(options[index] ?? null);
    setOpen(null);
  };
  return (
    <>
      <button
        {...controlProps}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open !== null}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        className="demo-select"
        disabled={disabled}
        onClick={(event) => (open ? setOpen(null) : show(event.currentTarget))}
        onKeyDown={(event) => {
          const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
          if (step) {
            // Arrow keys belong to the list, not to the page behind it.
            event.preventDefault();
            if (open) setActive((active + step + options.length) % options.length);
            else show(event.currentTarget);
          } else if (open && (event.key === 'Enter' || event.key === ' ')) {
            // Enter is used here, so the form must not submit: tileloom checks defaultPrevented.
            event.preventDefault();
            pick(active);
          } else if (open && event.key === 'Escape') {
            // Used here too, so the wizard's dialog stays open.
            event.preventDefault();
            event.stopPropagation();
            setOpen(null);
          }
        }}
        onBlur={() => {
          setOpen(null);
          onBlur();
        }}
      >
        {value === null ? 'Choose…' : String(value)}
      </button>
      {open &&
        createPortal(
          <ul
            id={listId}
            role="listbox"
            aria-labelledby={controlProps['aria-labelledby']}
            className="demo-list"
            style={{ top: open.box.bottom + 4, left: open.box.left, minWidth: open.box.width }}
          >
            {options.map((option, index) => (
              <li
                key={String(option)}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option === value}
                data-active={index === active || undefined}
                // Keeps focus on the button, so the click doesn't blur it and close the list.
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => pick(index)}
              >
                {option === null ? 'No choice' : String(option)}
              </li>
            ))}
          </ul>,
          open.into,
        )}
    </>
  );
}

// Defined once, outside any component: a new object or new components on every render would
// remount the inputs and drop focus.
const hostInputs: InputComponents = {
  text: HostBox,
  number: HostBox,
  boolean: HostSwitch,
  select: HostSelect,
  date: HostDate,
};

const deliverySchema = z.object({
  storeId: z.string().meta({ title: 'Store' }),
  product: z.string().min(1).meta({ title: 'Product', description: 'A product name.' }),
  quantity: z.number().int().min(1).max(99).default(1).meta({ title: 'Quantity' }),
  region: z.enum(['eu', 'us', 'asia']).meta({ title: 'Region' }),
  speed: z.enum(['standard', 'express']).optional().meta({ title: 'Speed' }),
  // z.iso.date() has the format "date", which picks HostDate over HostBox.
  due: z.iso.date().meta({ title: 'Deliver by' }),
  gift: z.boolean().default(false).meta({ title: 'Gift wrap' }),
});

const scheduleDelivery = defineAction({
  id: 'create-order',
  name: 'Schedule delivery',
  description: "Every control here is the host app's own. The labels and messages are tileloom's.",
  inputSchema: deliverySchema,
  invalidates: ['orders'],
  async run({ product, quantity }, { signal }) {
    await wait(700, signal);
    placed.push({ product, quantity });
  },
});

const tooSoon = defineAction({
  ...scheduleDelivery,
  async run(_, { signal }) {
    await wait(500, signal);
    throw new ActionError('The delivery was not scheduled.', {
      product: 'Out of stock.',
      due: 'The earliest date is next Monday.',
    });
  },
});

// A data source with params and a widget type with settings, so the wizard has fields to draw.
const ordersSince = defineDataSource({
  id: 'orders-since',
  name: 'Orders since a date',
  returns: 'scalar',
  paramsSchema: z.object({
    since: z.iso.date().meta({ title: 'Since' }),
    region: z.enum(['eu', 'us', 'asia']).optional().meta({ title: 'Region' }),
  }),
  query: async () => ({ value: placed.length }),
});

const labelledCount = defineWidgetType({
  type: 'labelled-count',
  name: 'Count with settings',
  inputs: { value: { shapes: ['scalar'] } },
  component: Count,
  optionsSchema: z.object({
    unit: z.string().default('orders').meta({ title: 'Unit' }),
    decimals: z.number().int().min(0).max(4).default(0).meta({ title: 'Decimals' }),
    compact: z.boolean().default(false).meta({ title: 'Compact numbers' }),
  }),
});

const withHostInputs = {
  actions: [scheduleDelivery],
  inputComponents: hostInputs,
  dashboard: dashboardWith(boundToPage, {
    layout: {
      lg: [
        { i: 'form', x: 0, y: 0, w: 4, h: 13 },
        { i: 'count', x: 4, y: 0, w: 4, h: 3 },
      ],
    },
  }),
  widgetTypes: [countType, labelledCount, formWidget],
  dataSources: [orders, ordersSince],
};

const withHostCss = (Story: () => ReactElement) => (
  <>
    <style>{HOST_CSS}</style>
    <Story />
  </>
);

/**
 * `inputComponents` swaps tileloom's inputs for the host app's, by field type (`text`, `number`,
 * `boolean`, `select`) or by a format named in the schema (`date` here, from `z.iso.date()`).
 * tileloom still draws each label, help text and error, and decides where focus goes. Submit it
 * empty: focus lands on the first control that needs fixing. Region is a popup list that uses
 * Enter itself, so Enter there picks an option and doesn't submit. Store is bound, so the text
 * component gets `readOnly`.
 */
export const HostInputs = meta.story({
  args: withHostInputs,
  decorators: [withHostCss],
});

/**
 * `run` throws an `ActionError` naming two fields. tileloom puts each message under the host
 * control, marks it with `aria-invalid` through `controlProps` and moves focus to the first.
 * The components never see the message text.
 */
export const HostInputsRejected = meta.story({
  args: { ...withHostInputs, actions: [tooSoon] },
  decorators: [withHostCss],
});

/**
 * In edit mode the components get `disabled`. A custom control isn't disabled by the fieldset
 * around the form, so it has to honor the prop. Add widget opens the wizard: "Count with
 * settings" has a data source param and settings drawn with the same components, and the popup
 * list opens inside the dialog.
 */
export const HostInputsEditMode = meta.story({
  args: { ...withHostInputs, defaultMode: 'edit', onSave: fn(), onChange: fn() },
  decorators: [withHostCss],
});

function BrokenDate(): ReactElement {
  throw new Error('HostDate needs a <CalendarProvider>');
}

/**
 * The `date` component throws while rendering. That one field falls back to tileloom's input
 * with the same value, the rest of the form keeps the host's components, and the console says
 * which component failed (in development only).
 */
export const HostInputThrows = meta.story({
  args: { ...withHostInputs, inputComponents: { ...hostInputs, date: BrokenDate } },
  decorators: [withHostCss],
});

// Filters of all four types, for the stories below. The form's Region follows the Region
// filter, so that filter is in use.
const withHostFilters = {
  ...withHostInputs,
  dashboard: dashboardWith(
    {
      action: 'create-order',
      inputs: { storeId: bind('storeId'), region: bindVariable('region') },
    },
    {
      layout: withHostInputs.dashboard.layout,
      variables: [
        { name: 'product', type: 'text', label: 'Product' },
        { name: 'minimum', type: 'number', label: 'Minimum quantity', default: 1 },
        {
          name: 'region',
          type: 'select',
          label: 'Region',
          options: [
            { value: 'eu', label: 'Europe' },
            { value: 'us', label: 'United States' },
          ],
        },
        { name: 'period', type: 'dateRange', label: 'Period' },
      ],
    },
  ),
};

/**
 * The same components draw the filter bar: `text`, `number` and `select` for those filter
 * types, and `date` twice for the date range. Region's component gets the options' texts
 * ("Europe"), and tileloom maps the choice back to its value. The bar renders with tileloom's
 * inputs first and switches once the page has loaded, never while focus is in the bar. Typing
 * applies after a pause, or at once on Enter or when focus leaves.
 */
export const HostInputsInFilterBar = meta.story({
  name: 'Host inputs in the filter bar',
  args: withHostFilters,
  decorators: [withHostCss],
});

/**
 * In edit mode, Edit filters and the settings dialog (the gear) use the `text` and `number`
 * components for their text and number boxes: Label, Name, a text or number default, and the
 * dashboard's Title. In Edit filters the Type and Default dropdowns use the `select` component,
 * which gets the texts people see ("Date range", "Europe"), and the default dates use the
 * `date` component. Region is in use by the form, so its Type and Name are read-only. The
 * Choices box and Auto-refresh stay built-in.
 */
export const HostInputsInEditFilters = meta.story({
  name: 'Host inputs in Edit filters',
  args: { ...withHostFilters, defaultMode: 'edit', onSave: fn(), onChange: fn() },
  decorators: [withHostCss],
});
