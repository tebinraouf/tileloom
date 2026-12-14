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
import Step1 from '../examples/variables/Step1';
import step1Source from '../examples/variables/Step1.tsx?raw';
import Step2 from '../examples/variables/Step2';
import step2Source from '../examples/variables/Step2.tsx?raw';
import Step3 from '../examples/variables/Step3';
import step3Source from '../examples/variables/Step3.tsx?raw';
import dashboardSource from '../examples/variables/dashboard.ts?raw';
import ordersSource from '../examples/variables/orders.ts?raw';

const BASE = import.meta.env.BASE_URL;

const INSTALL = `npm create vite@latest my-dashboard -- --template react-ts
cd my-dashboard
npm install
npm install @tileloom/react @tileloom/widgets zod`;

const STARTER_CSS = `body { margin: 2rem; font-family: system-ui, sans-serif; }`;

const SAVED_BINDING = `"params": {
  "region": { "$var": "region" },
  "from": { "$var": "period.from" },
  "to": { "$var": "period.to" },
  "search": { "$var": "search" },
  "minTotal": { "$var": "minTotal", "default": null }
}`;

const SAVED_VARIABLE = `{ "name": "chartProduct", "type": "text", "label": "Chart product" }`;

const LIST = 'flex max-w-prose list-disc flex-col gap-2 pl-6';

export default function VariablesPage() {
  return (
    <DocPage
      slug="variables"
      lead={
        <p className="max-w-prose">
          A variable is a value the dashboard asks its viewers for: a region, a date range, a search
          term. Declare one in the dashboard JSON and a filter bar appears above the grid. When a
          viewer changes a filter, every tile bound to it reloads. Change <strong>Region</strong>{' '}
          below to see it.
        </p>
      }
    >
      <Demo label="Live demo: one filter">
        <Step1 />
      </Demo>

      <H2 id="first-filter">Declare a variable and bind a param</H2>
      <P>
        That demo is two files. The first is sample data: three data sources that filter an
        in-memory list of orders by the params they are given. You only need to read its{' '}
        <C>paramsSchema</C>. Nothing in it knows about variables.
      </P>
      <Code code={ordersSource} label="src/orders.ts" />
      <P>The second is the dashboard. It does two things, marked 1 and 2 in the code:</P>
      <Steps>
        <li>
          <strong>Declares the variable</strong> in <C>variables</C>, with a name, a type and a
          default. The filter bar is drawn from this list. There is no filter component to render
          yourself.
        </li>
        <li>
          <strong>Binds a param to it</strong> with <C>bindVariable('region')</C>. When the tile
          loads, tileloom puts the filter’s current value in that param and calls your data source.
        </li>
      </Steps>
      <Code code={step1Source} label="src/App.tsx" />
      <P>
        Both tiles bind <C>region</C>, so both reload when it changes. They keep showing the old
        numbers until the new ones arrive, so the dashboard doesn’t flash.
      </P>

      <H2 id="run-it">Run it in your own project</H2>
      <P>
        The packages are on npm. These commands create a new React app with Vite and add tileloom.
        Vite needs Node.js 20.19 or newer (22.12 or newer on Node 22). If the first command asks
        whether to install and start now, answer No. If you already have a React 18.2 or 19 app, run
        only the last line, inside it.
      </P>
      <Code code={INSTALL} label="terminal" />
      <Steps>
        <li>
          Create <C>src/orders.ts</C> with <A href="#first-filter">the first file above</A>. Its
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
        You should see a Region select above two tiles. With North, Orders shows 303. Switch to
        South and it shows 151. With tileloom 0.10.0 and a window about 1060 to 1260 pixels wide, a
        row of tiles can end a column before the Edit button; 0.11.0 fixes that.
      </P>

      <H2 id="more-filters">Add a date range, a search box and an optional filter</H2>
      <P>
        There are four variable types: <C>select</C>, <C>dateRange</C>, <C>text</C> and{' '}
        <C>number</C>. This step uses all of them and adds a table. The dashboard is getting long,
        so it moves to its own file.
      </P>
      <Code code={dashboardSource} label="src/dashboard.ts" />
      <P>
        <C>App.tsx</C> shrinks to the component. It now keeps the dashboard in state and passes{' '}
        <C>canEdit</C> and <C>onSave</C>, which you will use in the next section.
      </P>
      <Code code={step2Source} label="src/App.tsx" />
      <Demo label="Live demo: four filters">
        <Step2 />
      </Demo>
      <P>Try these in the demo above, or in your own copy:</P>
      <Steps>
        <li>
          <strong>Change Period.</strong> Set the start date to 1 October 2026. One filter feeds two
          params here: <C>bindVariable('period.from')</C> and <C>bindVariable('period.to')</C> each
          give one end as a <C>'YYYY-MM-DD'</C> string. All three tiles reload.
        </li>
        <li>
          <strong>Type “mug” in Product.</strong> The filter applies when you stop typing for a
          moment, press Enter or leave the field. Only the table reloads, because only its{' '}
          <C>search</C> param is bound to this variable.
        </li>
        <li>
          <strong>Type 150 in Minimum total, then clear it.</strong> The table shrinks to the large
          orders, then shows all of them again. This variable has no default, so it can be empty.
          While it is, the table’s data source gets <C>null</C>, the second argument of{' '}
          <C>bindVariable('minTotal', null)</C>, and treats that as no minimum. Without the fallback
          the table would show “Waiting for Minimum total” instead of rows until the viewer sets the
          filter.
        </li>
        <li>
          <strong>Set an end date before the start date.</strong> A message appears under the field
          and the tiles keep the last range that worked. Your data source is never called with a
          range that runs backwards.
        </li>
        <li>
          <strong>Press Reset filters.</strong> Every filter goes back to its declared default.
        </li>
      </Steps>
      <P>
        A filter with a <C>default</C> always has a value, so viewers can’t clear it. Leave the
        default out, as <C>minTotal</C> does, when “no filter” should be possible.
      </P>

      <H2 id="edit-filters">Add a filter without code</H2>
      <P>
        You wrote those four variables in <C>dashboard.ts</C>. People who edit the dashboard can add
        their own from a dialog. It needs no new prop: every dashboard that can be edited has an{' '}
        <strong>Edit filters</strong> button in edit mode. In the four-filter demo above:
      </P>
      <Steps>
        <li>
          Press <strong>Edit</strong>, then <strong>Edit filters</strong>. The dialog has one card
          for each filter. On these four, Name and Type can’t be changed, because widgets already
          read them and a new name would break their bindings.
        </li>
        <li>
          On the Region card, change <strong>Default</strong> to South.
        </li>
        <li>
          Press <strong>Add filter</strong> at the bottom. A card called filter1 appears. Type{' '}
          <C>Chart product</C> in its Label and replace its Name with <C>chartProduct</C>. Leave
          Type as Text.
        </li>
        <li>
          Press <strong>Save</strong> in the dialog. Region now shows South, Orders drops from 150
          to 73, and a Chart product box sits at the end of the filter bar. Typing in it does
          nothing yet, because no widget reads it. The next section binds one.
        </li>
      </Steps>
      <P>
        Saving the dialog is one edit, like moving a tile. <strong>Undo</strong> takes all of it
        back. The toolbar’s <strong>Save</strong> hands your <C>onSave</C> the dashboard with the
        new list in <C>variables</C>, where the added filter is one more plain object:
      </P>
      <Code code={SAVED_VARIABLE} label="saved dashboard JSON: the new entry in variables" />
      <ul className={LIST}>
        <li>
          The types are called Text, Number, Dropdown and Date range in the dialog. A dropdown’s
          choices are typed one per line, as <C>north</C> or, to show viewers other text, as{' '}
          <C>north = North</C>.
        </li>
        <li>
          Removing a filter that widgets read is allowed. Their bindings stay as they are, and those
          tiles show “Waiting for region” (or whichever name it had) until an editor points them at
          another filter or adds one with the same name.
        </li>
        <li>
          New filters go to the end of the bar. The dialog can’t reorder them. The order is the
          order of <C>variables</C> in the JSON.
        </li>
        <li>
          The dialog’s code is downloaded the first time someone presses Edit filters, so viewers
          never pay for it.
        </li>
      </ul>

      <H2 id="wizard">Bind a new widget without code</H2>
      <P>
        People who edit the dashboard don’t write <C>bindVariable</C> either. The add-widget wizard
        offers each filter that fits a param. In the same demo:
      </P>
      <Steps>
        <li>
          Press <strong>Edit</strong> if you aren’t in edit mode already, then{' '}
          <strong>Add widget</strong>.
        </li>
        <li>
          Pick <strong>Bar chart</strong> and press Next. Under “Data for Bars”, Orders per day is
          already chosen, because it is the only source a bar chart can draw.
        </li>
        <li>
          Under “Where Region comes from”, choose <strong>The Region filter</strong>.
        </li>
        <li>
          Under “Where From date comes from”, choose <strong>The Period filter's start date</strong>
          . Under “Where To date comes from”, choose <strong>The Period filter's end date</strong>.
        </li>
        <li>
          Under “Where Product contains comes from”, choose{' '}
          <strong>The Chart product filter</strong>, the one you added in the last section. If you
          skipped that section, leave this picker as it is. Leave the Minimum total picker as it is
          too.
        </li>
        <li>
          Press Next, then Add. The new tile, titled Bar chart, lands below the table. Press the
          toolbar’s <strong>Save</strong>, then change Region or Period: the bar chart follows.
        </li>
        <li>
          Type “mug” in <strong>Chart product</strong>. Only the bar chart reloads, because it is
          the only widget that reads the filter you made.
        </li>
      </Steps>
      <P>
        A tile that is already on the dashboard can be bound the same way. Press{' '}
        <strong>Edit</strong> again, then the pencil button on the tile. Press Next to reach the
        same pickers, change them, then press Next and Save in the dialog.
      </P>
      <P>
        The wizard only lists filters whose values the param accepts. That is why From date also
        offered the Region, Product and Chart product filters: it is a text param. A text param can
        read a text or select filter, or one end of a date range. A number param can read a number
        filter. A select param can read a select filter when it accepts every one of that filter’s
        options.
      </P>
      <P>
        What <C>onSave</C> receives is plain JSON. A bound param is stored as a reference to the
        filter, never as the value the viewer picked:
      </P>
      <Code code={SAVED_BINDING} label="saved dashboard JSON: the table’s params" />

      <H2 id="keep-filters">Keep filters after a reload</H2>
      <P>
        Filter values live inside <C>&lt;Dashboard&gt;</C> and start from the defaults on every
        load. tileloom never reads or writes the URL or browser storage. Two props let your app do
        it: <C>initialVariables</C> gives the starting values, and <C>onVariablesChange</C> tells
        you when a viewer changes one. This version of <C>App.tsx</C> keeps them in localStorage. It
        stores the filters only. The dashboard is still in React state, so a widget or filter you
        added in edit mode is gone after a reload; to keep it, store what <C>onSave</C> gives you
        the same way.
      </P>
      <Code code={step3Source} label="src/App.tsx" />
      <Demo label="Live demo: filters that survive a reload">
        <Step3 />
      </Demo>
      <P>
        Change a filter in this last demo and reload the page. The other two demos start over. This
        one comes back as you left it.
      </P>
      <ul className={LIST}>
        <li>
          <C>initialVariables</C> is read once, when the dashboard mounts. To load other values
          later, remount the dashboard with a new <C>key</C>.
        </li>
        <li>
          You don’t have to validate what you read back. A name the dashboard doesn’t declare, or a
          value that doesn’t fit its variable, is ignored, and that filter starts at its default.
          Nothing is converted: the string <C>"5"</C> is not a value for a number variable.
        </li>
        <li>
          <C>onVariablesChange</C> gets every variable that has a value, including those still at
          their default. It is called on a change, not on mount. Passing the same object back as{' '}
          <C>initialVariables</C> restores the same filters.
        </li>
        <li>
          To put filters in a shareable link, use the same two props with the query string instead
          of localStorage. The{' '}
          <A href={`${BASE}storybook/?path=/docs/guides-dashboard-variables--docs`}>
            variables guide in Storybook
          </A>{' '}
          has that version.
        </li>
      </ul>

      <H2 id="types">The four types</H2>
      <Table
        head={['type', 'Value', 'Control', 'Without a default']}
        rows={[
          [<C>text</C>, 'a string', 'text input', <>starts as an empty string</>],
          [<C>number</C>, 'a finite number', 'number input', 'has no value'],
          [
            <C>select</C>,
            <>
              the <C>value</C> of one of its <C>options</C>
            </>,
            'select',
            'has no value; the select shows “Choose…”',
          ],
          [
            <C>dateRange</C>,
            <C>{"{ from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' }"}</C>,
            'two date inputs',
            'has no value',
          ],
        ]}
      />
      <P>
        Every variable takes a <C>name</C> (letters, digits and underscores, starting with a letter,
        64 characters at most), a <C>type</C>, and an optional <C>label</C> and <C>default</C>. A
        select also needs <C>options</C>. A date range holds calendar dates with no time or time
        zone, and both ends are included. Your data source decides what a day means.
      </P>
      <P>
        A tile bound to a variable that has no value waits, unless the binding has a fallback. A
        wrong declaration, such as a default that isn’t one of the options, is an error and the
        dashboard shows it instead of loading.
      </P>

      <H2 id="limits">What variables don’t do</H2>
      <ul className={LIST}>
        <li>
          Edit filters comes with edit mode. There is no prop that hides it or limits it to some
          editors: anyone who gets <C>canEdit</C> can add, change and remove filters. It can’t
          rename or retype a filter that widgets read, and the wizard can’t give a binding a
          fallback. Both are still done in the JSON, as <C>bindVariable('minTotal', null)</C> is
          above.
        </li>
        <li>
          A variable can’t stand in for page context. Use <C>bind('customerId')</C> and the{' '}
          <C>context</C> prop for what your page knows, such as the tenant or customer on screen.{' '}
          <C>$var</C> never reads context and <C>$ctx</C> never reads a variable, even when the
          names match, so an edited or imported dashboard can’t swap the customer id for a filter.
        </li>
        <li>
          A filter is not access control. The select limits what the control offers. Your API still
          has to check that the viewer may see the region it is asked for.
        </li>
        <li>
          Filter values are never saved with the dashboard. <C>onSave</C> gets the declarations as
          they were. Reset filters goes back to the declared defaults, not to{' '}
          <C>initialVariables</C>.
        </li>
        <li>
          Bindings work on top-level params only. A <C>{'{ "$var": … }'}</C> object nested inside an
          array or another object is sent to your data source as it is.
        </li>
      </ul>

      <Next>
        <NextDoc slug="try-it">
          The other kind of binding: a store picker on the page drives every tile through{' '}
          <C>context</C>.
        </NextDoc>
        <NextLink
          href={`${BASE}storybook/?path=/docs/guides-dashboard-variables--docs`}
          title="Every rule, in Storybook"
        >
          The size limits, the labels you can translate, what happens when the dashboard changes
          under set filters, and using variables without React.
        </NextLink>
      </Next>
    </DocPage>
  );
}
