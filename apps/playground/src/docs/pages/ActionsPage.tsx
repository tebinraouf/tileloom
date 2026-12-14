import {
  A,
  C,
  Code,
  Demo,
  DocPage,
  H2,
  Next,
  NextDoc,
  NextLink,
  P,
  Steps,
  Table,
} from '../components';
import Step1 from '../examples/actions/Step1';
import step1Source from '../examples/actions/Step1.tsx?raw';
import Step2 from '../examples/actions/Step2';
import step2Source from '../examples/actions/Step2.tsx?raw';
import Step3 from '../examples/actions/Step3';
import step3Source from '../examples/actions/Step3.tsx?raw';
import Step4 from '../examples/actions/Step4';
import step4Source from '../examples/actions/Step4.tsx?raw';
import Step5 from '../examples/actions/Step5';
import step5Source from '../examples/actions/Step5.tsx?raw';
import Step6 from '../examples/actions/Step6';
import step6Source from '../examples/actions/Step6.tsx?raw';
import boxInputSource from '../examples/actions/box-input.tsx?raw';
import selectSource from '../examples/actions/select.tsx?raw';
import inputsSource from '../examples/actions/inputs.tsx?raw';
import ordersSource from '../examples/actions/orders.ts?raw';
import runOutsideSource from '../examples/actions/place-order.ts?raw';
import withFetchSource from '../examples/actions/create-order.ts?raw';

const BASE = import.meta.env.BASE_URL;

const INSTALL = `npm create vite@latest my-dashboard -- --template react-ts
cd my-dashboard
npm install
npm install @tileloom/react @tileloom/widgets zod`;

const STARTER_CSS = `body { margin: 2rem; font-family: system-ui, sans-serif; }`;

const SAVED_TILE = `{
  "type": "form",
  "title": "Remove last order",
  "queries": [],
  "options": { "action": "remove-last-order" },
  "id": "form-1"
}`;

const CONTEXT_INPUT = `options: {
  action: 'create-order',
  inputs: { region: { $ctx: 'region' } },
},`;

const CONTEXT_PROP = `context={{ region: 'south' }}`;

const LIST = 'flex max-w-prose list-disc flex-col gap-2 pl-6';

export default function ActionsPage() {
  return (
    <DocPage
      slug="actions"
      lead={
        <p className="max-w-prose">
          A data source reads. An action writes: it is a schema and a function that calls your API.
          Put a form tile on the dashboard and tileloom draws the form from the schema, checks what
          the viewer typed, calls your function, and reloads the tiles that show the changed data.
          Pick a product below, type a quantity and press <strong>Create order</strong>.
        </p>
      }
    >
      <Demo label="Live demo: a form that adds an order">
        <Step1 />
      </Demo>
      <P>
        The count goes up and the order appears at the top of the table. tileloom didn’t store
        anything: your function did the write, and the two tiles fetched again.
      </P>

      <H2 id="first-action">Define an action and add a form tile</H2>
      <P>
        That demo is two files. The first is sample data: an in-memory list of orders, two data
        sources that read it, and three functions that change it. They stand in for your API.
        Nothing in this file knows about actions.
      </P>
      <Code code={ordersSource} label="src/orders.ts" />
      <P>The second is the dashboard. It does three things, marked 1 to 3 in the code:</P>
      <Steps>
        <li>
          <strong>Defines the action</strong> with <C>defineAction</C>: an <C>id</C>, a <C>name</C>{' '}
          (the button says this), an <C>inputSchema</C>, the data sources it <C>invalidates</C>, and{' '}
          <C>run</C>.
        </li>
        <li>
          <strong>Adds a form tile</strong> to the dashboard JSON: a widget of type <C>form</C>{' '}
          whose <C>options.action</C> is the action’s id.
        </li>
        <li>
          <strong>Passes both to the dashboard</strong>: <C>formWidget</C> in <C>widgetTypes</C> and
          the list in <C>actions</C>.
        </li>
      </Steps>
      <Code code={step1Source} label="src/App.tsx" />
      <P>Try these in the demo at the top of the page:</P>
      <Steps>
        <li>
          <strong>Press Create order with nothing filled in.</strong> “Required” appears under both
          fields, focus moves to the first one, and <C>run</C> is not called.
        </li>
        <li>
          <strong>Pick Mug, type 50 in Quantity and press Enter.</strong> The schema says{' '}
          <C>.max(20)</C>, so the field says “Must be at most 20”. Enter in a field submits, like
          the button.
        </li>
        <li>
          <strong>Change the quantity to 2.</strong> The message goes as soon as the value is right.
          A field is first checked when you leave it; once it shows a message, it is checked again
          as you type.
        </li>
        <li>
          <strong>Press Create order.</strong> The button shows a spinner while <C>run</C> is
          working, and a second press does nothing. Then the form resets, “Done” appears beside the
          button, and the other two tiles reload.
        </li>
      </Steps>
      <P>
        <C>run</C> only ever gets input that passed <C>inputSchema</C>, with the schema’s defaults
        applied and unknown keys removed. That check runs in the browser, so it helps the viewer and
        protects nobody. Your server has to validate the request again.
      </P>

      <H2 id="run-it">Run it in your own project</H2>
      <P>
        The packages are on npm. These commands create a new React app with Vite and add tileloom.
        Vite needs Node.js 20.19 or newer (22.12 or newer on Node 22). If the first command asks
        whether to install and start now, answer No. If you already have a React 18.2 or 19 app, run
        only the last line, inside it. The examples use Zod 4.
      </P>
      <P>
        Everything on this page runs with 0.10.0, the version on npm today, except two sections that
        need 0.11.0, which isn’t released yet:{' '}
        <A href="#own-inputs-in-filters">Draw the filter bar with your inputs</A> and{' '}
        <A href="#one-component">One component for several field types</A>. Each says what happens
        with 0.10.0.
      </P>
      <Code code={INSTALL} label="terminal" />
      <Steps>
        <li>
          Create <C>src/orders.ts</C> with <A href="#first-action">the first file above</A>. Its
          Copy button takes the whole file.
        </li>
        <li>
          Replace everything in <C>src/App.tsx</C> with the second file.
        </li>
        <li>
          Replace everything in <C>src/index.css</C> with the line below. The Vite starter’s styles
          narrow the page, center your own text and enlarge the dashboard’s title. With tileloom
          0.10.0, the version on npm today, they also center most of the text in the dashboard. Skip
          this step in an app that has its own styles.
          <div className="mt-3">
            <Code code={STARTER_CSS} label="src/index.css" />
          </div>
        </li>
        <li>
          Run <C>npm run dev</C> and open the address it prints.
        </li>
      </Steps>
      <P>
        You should see a New order form beside an Orders tile showing 3 and a table of three orders.
        Create an order and the count becomes 4. With tileloom 0.10.0 and a window about 1060 to
        1260 pixels wide, a row of tiles can end a column before the Edit button; 0.11.0 fixes that.
      </P>

      <H2 id="what-the-form-shows">What the form shows for each input</H2>
      <P>
        The form has one control for each key of <C>inputSchema</C>, in the order you wrote them.
        Zod and Zod Mini schemas both work.
      </P>
      <Table
        head={['In the schema', 'In the form']}
        rows={[
          [<C>z.string()</C>, 'a text field'],
          [
            <C>z.number()</C>,
            <>
              a number field; <C>.int()</C>, <C>.min()</C> and <C>.max()</C> are checked as the
              viewer leaves the field
            </>,
          ],
          [<C>z.boolean()</C>, 'a checkbox'],
          [
            <>
              <C>z.enum([…])</C>, or a union of literals
            </>,
            'a select',
          ],
          [
            <C>{".meta({ title: 'Quantity' })"}</C>,
            <>the field’s label; without it the label is the key</>,
          ],
          [<C>{".meta({ description: '…' })"}</C>, 'help text under the field'],
          [
            <C>.default(1)</C>,
            <>
              the starting value; the label gets “(optional)”, as it does for <C>.optional()</C>
            </>,
          ],
          [
            <>
              <C>z.iso.date()</C>, <C>z.email()</C>, <C>z.url()</C>
            </>,
            <>
              a text field; the format is checked on submit, with Zod’s message, such as “Invalid
              ISO date”. <A href="#own-inputs">Your own input</A> can replace the field
            </>,
          ],
          [
            <>
              an array, a nested object, a <C>z.date()</C>
            </>,
            <>
              no control; the action has to work without it, or get it from{' '}
              <A href="#bound-inputs">a binding</A>
            </>,
          ],
        ]}
      />
      <P>
        An action with no <C>inputSchema</C> takes no input. Its tile is a single button, and{' '}
        <C>run</C> gets <C>{'{}'}</C>. The third example below has one.
      </P>

      <H2 id="refuse-and-confirm">Refuse an input, and ask first</H2>
      <P>
        A schema can’t know that a product is out of stock. Your API can, and <C>run</C> passes its
        answer on by throwing an <C>ActionError</C>. This version of <C>App.tsx</C> calls{' '}
        <C>postOrder</C>, the function in <C>orders.ts</C> that refuses Grinders and crashes on
        Kettles. It also adds a description, a default quantity and a question to confirm.
      </P>
      <Code code={step2Source} label="src/App.tsx" />
      <Demo label="Live demo: a refusal, a crash and a confirmation">
        <Step2 />
      </Demo>
      <P>
        The demos on this page share one order list, as three pages of one app would. An order you
        placed in the first demo is counted here the next time these tiles reload.
      </P>
      <Steps>
        <li>
          <strong>Order a Mug.</strong> The tile asks “Place this order?” before anything runs.
          Cancel, or Escape, goes back to the form with what you typed. Confirm runs the action.
        </li>
        <li>
          <strong>Order a Grinder.</strong> <C>postOrder</C> answers 422 and <C>run</C> throws an{' '}
          <C>ActionError</C>. Its message shows above the button. Its second argument maps input
          keys to messages, so “Grinder is out of stock.” shows under Product and focus moves there.
          What you typed stays.
        </li>
        <li>
          <strong>Order a Kettle.</strong> <C>postOrder</C> throws an ordinary <C>Error</C>. The
          tile shows “Couldn't finish this. What you entered is still here, so you can try again.”
          with a Try again button. The error’s own text, <C>orders-db-2: connection reset</C>, is
          never shown, because it could hold server detail. In development it is logged to the
          console. Try again runs the action once more without asking the question again. Create
          order, still under it, starts over and asks.
        </li>
      </Steps>
      <P>
        So throw an <C>ActionError</C> for what the viewer can fix, written for the viewer, and let
        everything else throw as it is. Messages are always rendered as text, never as HTML.
      </P>
      <P>
        With a real API, <C>run</C> looks like this. It also gets an abort <C>signal</C> and the
        dashboard’s <C>context</C>. The signal aborts when the tile goes away mid-run; by then the
        write may already have happened. This file is an illustration: no <C>App.tsx</C> on this
        page imports it (only <C>place-order.ts</C> <A href="#outside-a-dashboard">further down</A>{' '}
        does), and <C>/api/stores</C> is a route your server would have.
      </P>
      <Code code={withFetchSource} label="src/create-order.ts" />

      <H2 id="bound-inputs">Fill an input from a filter or the page</H2>
      <P>
        Some inputs shouldn’t be typed. An order placed from a dashboard filtered to North belongs
        to North. A form tile’s <C>options.inputs</C> binds an input to a filter with{' '}
        <C>{"{ $var: 'region' }"}</C>, or to the <C>context</C> prop with{' '}
        <C>{"{ $ctx: 'storeId' }"}</C>. These are the same bindings query params use. If you haven’t
        used filters yet, <A href={`${BASE}docs/variables`}>Filters and variables</A> explains the{' '}
        <C>variables</C> list in this file.
      </P>
      <Code code={step3Source} label="src/App.tsx" />
      <Demo label="Live demo: a bound input, and a form you add yourself">
        <Step3 />
      </Demo>
      <Steps>
        <li>
          <strong>Look at Region in the form.</strong> It is read-only, shows “north” and says
          “Follows the Region filter.”
        </li>
        <li>
          <strong>Switch the Region filter to South.</strong> The count, the table and the form’s
          Region all follow. Order a Mug: it is added to South.
        </li>
      </Steps>
      <P>A few rules for bound inputs:</P>
      <ul className={LIST}>
        <li>
          What is sent for a bound input is always the bound value. Nothing a viewer types can
          replace it.
        </li>
        <li>
          A plain value in <C>inputs</C>, such as <C>{"{ region: 'south' }"}</C>, is a fixed value
          and is shown read-only too, without the line under it that says where the value comes
          from.
        </li>
        <li>
          While a bound value is missing, the tile shows “Waiting for …” instead of the form, as a
          data tile does.
        </li>
        <li>
          Keys in <C>inputs</C> that the action’s schema doesn’t have are ignored.
        </li>
        <li>
          Write a binding in <C>options</C> as an object. <C>bindVariable('region')</C> returns the
          same shape, but TypeScript rejects it there, because <C>options</C> is typed as plain
          JSON.
        </li>
      </ul>
      <P>
        An input bound to the page works the same way. To try it in the file above, change the form
        tile’s <C>options</C> to read <C>region</C> from context instead of the filter:
      </P>
      <Code code={CONTEXT_INPUT} label="src/App.tsx: the form tile’s options" />
      <P>
        Then give <C>&lt;Dashboard&gt;</C> the value, as one more prop. In an app it would come from
        the page, such as the store or customer on screen:
      </P>
      <Code code={CONTEXT_PROP} label="src/App.tsx: a prop on <Dashboard>" />
      <P>
        Region in the form now shows “south” whatever the filter says, with “Filled in by this
        page.” under it. Without the prop the tile shows “Waiting for region”.
      </P>
      <P>
        Binding an input doesn’t secure it. The request still leaves the viewer’s browser, so the
        server decides which region or store they may write to.
      </P>

      <H2 id="wizard">Add a form without code</H2>
      <P>
        The last example registers a second action, Remove last order, that no tile uses yet. People
        who edit the dashboard can add a form for any registered action. In the demo above:
      </P>
      <Steps>
        <li>
          Press <strong>Edit</strong>. The New order form turns into a disabled preview that says
          “Forms don't run while you're editing.” Actions never run in edit mode.
        </li>
        <li>
          Press <strong>Add widget</strong>, pick <strong>Form</strong> and press Next.
        </li>
        <li>
          The <strong>Action</strong> select starts on Create order. Under it is a “Where Region
          comes from” picker, because a filter can fill that input. It starts on “Viewers fill it
          in”.
        </li>
        <li>
          Change Action to <strong>Remove last order</strong>. The picker goes away and the wizard
          says “This action needs nothing filled in. The tile shows one button.” Press Next, then
          Add (you can leave the title empty).
        </li>
        <li>
          Press the toolbar’s <strong>Save</strong>. The new tile is a single button.
        </li>
        <li>
          Press <strong>Remove last order</strong>. The action has <C>confirm: true</C>, so the tile
          asks ‘Go ahead with "Remove last order"?’. Confirm, and the newest order is gone from the
          count and the table. It is the newest order in the whole list, whatever its region and
          whichever demo placed it, so you may have to switch the Region filter to see the change.
        </li>
      </Steps>
      <P>
        <C>onSave</C> receives the dashboard with one more widget. The tile stores the action’s id,
        so keep ids stable once dashboards are saved:
      </P>
      <Code code={SAVED_TILE} label="saved dashboard JSON: the new form tile" />
      <ul className={LIST}>
        <li>
          The wizard offers Form only when both <C>formWidget</C> and at least one action are
          passed.
        </li>
        <li>
          A saved form tile whose action isn’t registered shows ‘The action "…" isn't registered.’
          instead of a form. The rest of the dashboard works.
        </li>
        <li>
          The form’s code, and TanStack Form with it, is downloaded only when a dashboard shows a
          form tile.
        </li>
      </ul>

      <H2 id="own-inputs">Use your own inputs</H2>
      <P>
        The form’s controls are plain <C>&lt;input&gt;</C> and <C>&lt;select&gt;</C> elements. To
        draw them with your app’s inputs, pass <C>inputComponents</C> to <C>&lt;Dashboard&gt;</C>: a
        map from a field type, or from a format named in the schema, to a component. In this form
        Quantity is a stepper and Deliver on is a date input, and both come from a file you write.
        Product has no entry in the map, so it keeps tileloom’s select.
      </P>
      <Demo label="Live demo: a form drawn with your own inputs">
        <Step4 />
      </Demo>
      <Steps>
        <li>
          <strong>Press + beside Quantity.</strong> The value goes from 1 to 2. Type 20 in the field
          and + does nothing more: the component reads <C>field.max</C>, which comes from the
          schema’s <C>.max(20)</C>.
        </li>
        <li>
          <strong>Pick a product and press Create order with no date.</strong> “Required” appears
          under Deliver on and focus moves into the date input. The message is tileloom’s, and so is
          the label. The red ring is the component’s, drawn when <C>invalid</C> is true.
        </li>
        <li>
          <strong>Type or pick a date and press Enter.</strong> Enter submits from your input as it
          does from tileloom’s. The new row reads like “Mug, due 2027-01-31”: <C>run</C> gets the
          date as a string in that form, whatever your component looks like.
        </li>
        <li>
          <strong>Press Edit.</strong> The form is a preview and your components get <C>disabled</C>
          . Then press <strong>Add widget</strong>, pick <strong>KPI</strong> and press Next twice:
          Decimal places, one of the KPI’s own settings, is drawn with your stepper. Press Cancel in
          the dialog and in the toolbar to go back.
        </li>
      </Steps>
      <P>
        This is the file with the two components. Each one gets the field, its <C>value</C> and{' '}
        <C>onChange</C>, and draws the control only. Add it to the project from{' '}
        <A href="#run-it">Run it in your own project</A>:
      </P>
      <Code code={inputsSource} label="src/inputs.tsx" />
      <P>
        And this is <C>App.tsx</C>. Replace the whole file with it. The parts about inputs are
        marked 1 to 3: a date field in the schema, the map of components, and the prop. Next to the
        first example it also gives Quantity a default, puts the date into the product name in{' '}
        <C>run</C>, and allows editing.
      </P>
      <Code code={step4Source} label="src/App.tsx" />
      <P>
        A key of the map is a field type or a format. For each field tileloom uses the component for
        its format if there is one, then the component for its type, then its own input.
      </P>
      <Table
        head={['Key', 'Used for', 'value and onChange take']}
        rows={[
          [
            <C>text</C>,
            'string fields',
            <>
              a string, <C>''</C> when empty
            </>,
          ],
          [
            <C>number</C>,
            'number fields',
            <>
              a number, or <C>null</C> when empty
            </>,
          ],
          [
            <C>boolean</C>,
            'boolean fields',
            <>
              <C>true</C> or <C>false</C>
            </>,
          ],
          [
            <C>select</C>,
            'enums and unions of literals',
            <>
              one of <C>field.choices</C>, or <C>null</C> for none
            </>,
          ],
          [
            <>
              anything else, such as <C>date</C>
            </>,
            'fields whose schema names that format',
            'what the field’s type takes',
          ],
        ]}
      />
      <P>
        A format comes from the schema and from nowhere else. Saved dashboard JSON can’t choose a
        component.
      </P>
      <ul className={LIST}>
        <li>
          Zod’s string formats name themselves: <C>z.iso.date()</C> is <C>date</C>,{' '}
          <C>z.iso.datetime()</C> is <C>datetime</C>, <C>z.email()</C> is <C>email</C> and{' '}
          <C>z.url()</C> is <C>url</C>.
        </li>
        <li>
          <C>{".meta({ format: 'color' })"}</C> names one yourself, on a field of any type. The
          component under <C>color</C> then gets what that type takes: a string for a{' '}
          <C>z.string()</C>, a number for a <C>z.number()</C>.
        </li>
        <li>
          Type the props with the field type the component is for, as in{' '}
          <C>{"InputProps<'text'>"}</C>. That is what gives <C>value</C> and <C>onChange</C> their
          types. For a component that takes more than one type, see{' '}
          <A href="#one-component">One component for several field types</A>.
        </li>
        <li>
          <C>field.label</C> is the label as the form shows it, so for a field with a default it
          ends in “(optional)”. The stepper’s buttons are named “Increase Quantity (optional)”.
        </li>
      </ul>
      <P>What a component has to do:</P>
      <ul className={LIST}>
        <li>
          Spread <C>controlProps</C> on the one element that takes focus. It carries the <C>id</C>{' '}
          and the ARIA attributes that tie the control to tileloom’s label, help text and error.
          Without it the control has no accessible name.
        </li>
        <li>
          Call <C>onBlur</C> when focus leaves the control. Fields are checked on blur and on
          submit, and a field that shows a message is checked again on each change.
        </li>
        <li>
          Honor <C>disabled</C> (edit mode) and <C>readOnly</C> (while a confirm question is open or
          the action runs, and for a bound value).
        </li>
        <li>
          <A href="#bound-inputs">A bound input</A> is shown as read-only text, whatever its type.
          It is drawn by your <C>text</C> component if the map has one, and by tileloom’s input if
          not. A <C>number</C> or format component is never used for it.
        </li>
        <li>
          Don’t render a label, help text or an error message. tileloom renders those, as text.
        </li>
        <li>
          Call <C>preventDefault()</C> on an Enter key press the control uses itself, such as one
          that picks an option from a list. Otherwise Enter in an <C>&lt;input&gt;</C> submits the
          form.
        </li>
        <li>
          Define the components and the map outside your component, as <C>App.tsx</C> does. A
          component created on every render remounts its input, and the one being typed in loses
          focus.
        </li>
      </ul>
      <P>
        A component can’t get an invalid value past the form. Whatever it sends is checked like the
        built-in input’s value: the field’s own checks, then <C>inputSchema</C>. A value of the
        wrong type, such as the DOM event passed straight to <C>onChange</C>, is ignored, and the
        console says so in development. If a component throws while rendering, that field shows
        tileloom’s input and the rest of the form keeps yours.
      </P>
      <P>
        The add-widget wizard draws its generated fields, such as a data source’s params and a
        widget’s options, with the same map. Storybook has{' '}
        <A href={`${BASE}storybook/?path=/story/dashboard-form-tile--host-inputs`}>
          a form with five host inputs
        </A>
        , including a switch and a select with a popup list.
      </P>

      <H2 id="own-inputs-in-filters">Draw the filter bar with your inputs</H2>
      <P>
        The same map draws the filter bar. This demo adds a Region filter to the last one and a{' '}
        <C>select</C> component to the map. That one entry draws both the filter and the form’s
        Product field. If you haven’t used filters yet,{' '}
        <A href={`${BASE}docs/variables`}>Filters and variables</A> explains them.
      </P>
      <P>
        This needs <C>@tileloom/react</C> 0.11.0 or later, which isn’t on npm yet. With 0.10.0, the
        version on npm today, the code below runs as it is, but the filter bar and the Edit filters
        and dashboard settings dialogs keep tileloom’s inputs. The demo on this page already runs
        the new code.
      </P>
      <Demo label="Live demo: a filter bar drawn with your own select">
        <Step5 />
      </Demo>
      <Steps>
        <li>
          <strong>Open the Region filter.</strong> It is your select: North and South under a
          disabled “Choose…” line, which it draws for a required field. Your component gets the
          options’ texts, “North” and “South”, as <C>field.choices</C>. It never sees the values{' '}
          <C>north</C> and <C>south</C> that the data sources get.
        </li>
        <li>
          <strong>Pick South.</strong> The count and the table show only south orders. tileloom maps
          the text your component sent back to the option’s value and applies the filter. This form
          doesn’t ask for a region, so the orders it creates go to North: switch back to North to
          see them.
        </li>
        <li>
          <strong>Look at Product in the form.</strong> It is drawn by the same component, with the
          five products as its choices.
        </li>
      </Steps>
      <P>Add the select to your project as its own file:</P>
      <Code code={selectSource} label="src/select.tsx" />
      <P>
        And replace <C>App.tsx</C> again. The changes are marked 1 to 3: the map’s new entry, the
        filter and the two tiles that read it. It also imports <C>bindVariable</C> and{' '}
        <C>PillSelect</C>, and drops the last version’s numbered comments.
      </P>
      <Code code={step5Source} label="src/App.tsx" />
      <P>What the filter bar uses from the map:</P>
      <Table
        head={['Filter type', 'Drawn by', 'Notes']}
        rows={[
          [<C>text</C>, <C>text</C>, ''],
          [
            <C>number</C>,
            <C>number</C>,
            <>
              no <C>field.min</C> or <C>field.max</C>
            </>,
          ],
          [
            <C>select</C>,
            <C>select</C>,
            <>
              <C>field.choices</C> are the options’ texts
            </>,
          ],
          [
            <C>dateRange</C>,
            <>
              <C>date</C>, once for each end
            </>,
            <>
              dates as <C>YYYY-MM-DD</C> strings, <C>''</C> for none. Without a <C>date</C>{' '}
              component it keeps tileloom’s date inputs, never your <C>text</C> one
            </>,
          ],
        ]}
      />
      <ul className={LIST}>
        <li>
          The bar first renders with tileloom’s inputs, also on the server, and switches to yours
          once the page has loaded. It waits while focus is anywhere in the bar, so it never
          switches while someone types.
        </li>
        <li>
          A dropdown filter keeps tileloom’s dropdown when two of its options show the same text, or
          when one shows no text. Your component couldn’t tell those options apart.
        </li>
        <li>
          A dropdown filter with a default, like Region, always has a value. Its{' '}
          <C>field.required</C> is true and tileloom ignores a <C>null</C> from your component. A
          dropdown filter without a default can be cleared with <C>null</C>, and the tiles that read
          it then wait for a value.
        </li>
        <li>
          In edit mode, the text and number boxes of the Edit filters and dashboard settings dialogs
          use your <C>text</C> and <C>number</C> components too. The dialogs’ own dropdowns, the
          Choices box and the default dates stay tileloom’s.
        </li>
        <li>
          If your component throws, that filter shows tileloom’s input and keeps focus. The rest of
          the bar keeps yours.
        </li>
      </ul>

      <H2 id="one-component">One component for several field types</H2>
      <P>
        Your design system may have one text input for both words and numbers. One component can
        draw both: put it under both keys, and switch on <C>kind</C>, the field’s type, to get the
        right <C>value</C> and <C>onChange</C>. Here the Note and Quantity fields, and the text and
        number boxes of the editing dialogs, are all drawn by one <C>BoxInput</C>.
      </P>
      <P>
        <C>kind</C> is new in <C>@tileloom/react</C> 0.11.0, which isn’t on npm yet. With 0.10.0,
        TypeScript stops at <C>props.kind</C> with “Property ‘kind’ does not exist”. The demo on
        this page already runs the new code.
      </P>
      <Demo label="Live demo: one input component for text and number fields">
        <Step6 />
      </Demo>
      <Steps>
        <li>
          <strong>Type 50 in Quantity and press Tab.</strong> “Must be at most 20” appears and the
          box gets a red ring. Your component got a number, not the text “50”: the <C>number</C>{' '}
          case turned it into one.
        </li>
        <li>
          <strong>
            Change it to 2, pick a product and a date, type “gift” in Note and press Create order.
          </strong>{' '}
          The new row reads like “Mug, due 2027-01-31 (gift)”. It is in the North region, which the
          filter shows by default.
        </li>
        <li>
          <strong>Press Edit, then Edit filters.</strong> The Region filter’s Label box is your{' '}
          <C>BoxInput</C> too. Press Cancel in the dialog and in the toolbar to go back.
        </li>
      </Steps>
      <P>Add the component as its own file:</P>
      <Code code={boxInputSource} label="src/box-input.tsx" />
      <P>
        And replace <C>App.tsx</C> once more. The changes from the last version are marked 1 to 3: a
        Note field, <C>BoxInput</C> under <C>text</C> and <C>number</C>, and a taller form tile. It
        imports <C>BoxInput</C> and no longer imports <C>Stepper</C>.
      </P>
      <Code code={step6Source} label="src/App.tsx" />
      <ul className={LIST}>
        <li>
          Name every type the component takes, as in <C>{"InputProps<'text' | 'number'>"}</C>.
          Inside <C>case 'text'</C>, <C>value</C> is a string; inside <C>case 'number'</C>, it is a
          number or <C>null</C>. No cast is needed.
        </li>
        <li>
          For a format, <C>kind</C> is the type of the field the format sits on. A <C>date</C>{' '}
          component gets <C>'text'</C>.
        </li>
        <li>
          <C>kind</C> is optional in the type, so props you build yourself, in a test say, still
          compile. tileloom always sets it. That is why the component ends with <C>return null</C>.
        </li>
        <li>
          <C>kind</C> isn’t an HTML attribute. If you spread the rest of the props onto an element,
          leave it out.
        </li>
      </ul>

      <H2 id="outside-a-dashboard">Run an action from your own code</H2>
      <P>
        The form tile is built on one function, <C>runAction</C>, and you can call it yourself: from
        your own form, a button, or a test. It validates the input, calls <C>run</C> and resolves to
        an outcome. It never rejects.
      </P>
      <Code code={runOutsideSource} label="src/place-order.ts" />
      <Table
        head={['outcome.status', 'What happened', 'It carries']}
        rows={[
          [
            <C>success</C>,
            <>
              <C>run</C> resolved
            </>,
            <>
              <C>data</C>, <C>invalidates</C>
            </>,
          ],
          [
            <C>invalid</C>,
            <>
              the input failed <C>inputSchema</C>; <C>run</C> was not called
            </>,
            <>
              <C>formErrors</C>, <C>fieldErrors</C>
            </>,
          ],
          [
            <C>rejected</C>,
            <>
              <C>run</C> threw an <C>ActionError</C>
            </>,
            <>
              <C>formErrors</C>, <C>fieldErrors</C>
            </>,
          ],
          [
            <C>error</C>,
            <>
              <C>run</C> threw anything else
            </>,
            <C>error</C>,
          ],
          [<C>aborted</C>, 'the signal you passed aborted', 'nothing'],
        ]}
      />
      <P>
        <C>runAction</C> doesn’t ask the <C>confirm</C> question and doesn’t refetch anything. Those
        are the form tile’s jobs, and yours when you call it directly. For an <C>invalid</C> outcome
        the messages are Zod’s own, such as “Too small: expected number to be &gt;=1”; the form tile
        checks fields itself first and words them more simply. Without React, install{' '}
        <C>@tileloom/core</C> and import the same functions from <C>@tileloom/core/actions</C>.
      </P>

      <H2 id="limits">What actions don’t do</H2>
      <ul className={LIST}>
        <li>
          Registering an action is not access control. You can pass only the actions a user may run,
          which keeps the others out of the wizard, but <C>run</C> ends in a request anyone can send
          by hand. Check permission on the server, every time.
        </li>
        <li>
          tileloom never writes or stores anything. It calls <C>run</C>, in the browser, and reloads
          the tiles that read the data sources in <C>invalidates</C>. Those ids aren’t checked: one
          that no tile reads does nothing.
        </li>
        <li>
          There are no optimistic updates. Tiles keep their old data until the reload finishes.
        </li>
        <li>
          The form tile is the only widget that runs actions. There are no buttons on table rows and
          no way to edit an existing record yet. Both are on the{' '}
          <A href="https://github.com/tebinraouf/tileloom/blob/main/ROADMAP.md">roadmap</A>.
        </li>
        <li>
          There is no built-in date picker and no file input. A form asks for text, numbers,
          checkboxes and selects. A date is a text field unless you give it{' '}
          <A href="#own-inputs">your own input</A>, and a file needs your own form and{' '}
          <A href="#outside-a-dashboard">
            <C>runAction</C>
          </A>
          .
        </li>
        <li>
          What <C>run</C> returns isn’t shown. After a success the tile says “Done” and resets.
        </li>
      </ul>

      <Next>
        <NextDoc slug="variables">
          The filters that bound inputs follow: declare one, bind tiles to it, and keep its value
          across a reload.
        </NextDoc>
        <NextLink
          href={`${BASE}storybook/?path=/docs/guides-actions--docs`}
          title="Every rule, in Storybook"
        >
          What the registry checks when it is built, how outcomes narrow in TypeScript, and each
          state of the form tile as a story.
        </NextLink>
      </Next>
    </DocPage>
  );
}
