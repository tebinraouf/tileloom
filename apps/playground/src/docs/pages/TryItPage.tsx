import { A, C, Code, Demo, DocPage, H2, Next, NextLink, P, Steps } from '../components';
import { REPO } from '../registry';
import App from '../examples/TryIt';
import source from '../examples/TryIt.tsx?raw';

const BASE = import.meta.env.BASE_URL;

const INSTALL = `npm create vite@latest my-dashboard -- --template react-ts
cd my-dashboard
npm install
npm install @tileloom/react @tileloom/widgets zod`;

const STARTER_CSS = `body { margin: 2rem; font-family: system-ui, sans-serif; }`;

// The example is plain HTML outside the dashboard, as it would be in a new app. These rules
// only tidy its picker and JSON panel for this page; the dashboard itself is left alone.
const DEMO_STYLE =
  'flex flex-col gap-4 [&_details]:text-sm [&_pre]:mt-2 [&_pre]:max-h-80 [&_pre]:overflow-auto [&_pre]:rounded-lg [&_pre]:bg-stone-100 [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs dark:[&_pre]:bg-stone-950 [&_select]:rounded-md [&_select]:border [&_select]:border-stone-400 [&_select]:bg-transparent [&_select]:px-2 [&_select]:py-1 [&_summary]:cursor-pointer [&_summary]:font-medium [&>label]:text-sm [&>label]:font-medium';

export default function TryItPage() {
  return (
    <DocPage
      slug="try-it"
      lead={
        <p className="max-w-prose">
          The box below is a real tileloom dashboard running in your browser. Press{' '}
          <strong>Edit</strong>, change it, and press <strong>Save</strong>. There is nothing to
          install, and the full code is further down the page.
        </p>
      }
    >
      <Demo label="Live demo">
        <div className={DEMO_STYLE}>
          <App />
        </div>
      </Demo>

      <H2 id="things-to-try">Six things to try</H2>
      <Steps>
        <li>
          <strong>Switch the store.</strong> Both tiles load new numbers. Their <C>storeId</C> param
          is bound to a value from the page instead of being saved as a fixed id, so one dashboard
          works for every store.
        </li>
        <li>
          <strong>Press Edit and move a tile.</strong> Drag it by the six-dot handle in its header,
          or resize it from the bottom-right corner. With the keyboard, focus the handle and use the
          arrow keys to move and Shift with the arrow keys to resize.
        </li>
        <li>
          <strong>Add a widget.</strong> Press Add widget, pick Bar chart and press Next. Orders per
          day is already chosen as its data. Under “Where storeId comes from”, choose “The page's
          storeId” so the new tile follows the store picker too. Press Next, then Add (you can leave
          the title empty). The forms you just filled in were generated from the data source’s and
          the widget’s schemas.
        </li>
        <li>
          <strong>Undo it.</strong> Press the Undo button, or Ctrl+Z (⌘Z on a Mac). It steps back
          through every change since you pressed Edit. Redo, or Ctrl+Shift+Z, brings it back.
        </li>
        <li>
          <strong>Rename the dashboard.</strong> The gear button opens Dashboard settings, where you
          can change the title and make every tile reload on a timer. Press Save in the dialog to
          apply it.
        </li>
        <li>
          <strong>Press Save, then open the JSON.</strong> “The JSON your app received from onSave”
          under the dashboard shows exactly what your app would store. Cancel throws the changes
          away instead.
        </li>
      </Steps>
      <P>
        Reload the page and your changes are gone. That is on purpose: tileloom never stores
        anything. This demo keeps the saved dashboard in React state. Your app decides where it
        really goes.
      </P>

      <H2 id="how-it-works">What the demo is made of</H2>
      <P>Three things, all passed to one component:</P>
      <ul className="flex max-w-prose list-disc flex-col gap-2 pl-6">
        <li>
          Data sources are functions you write that return data. tileloom calls them and never makes
          a network request itself. The three in this demo read from an array in memory.
        </li>
        <li>
          Widget types draw the data. The demo registers the KPI, line chart, bar chart, table and
          list from <C>@tileloom/widgets</C>. You can add your own.
        </li>
        <li>
          The dashboard JSON says which widgets exist, where they sit and what data each one asks
          for. It is the only thing your users edit and the only thing you save.
        </li>
      </ul>

      <H2 id="the-code">The code</H2>
      <P>
        This is the whole demo, in one file. It is the same file this page runs, so it cannot fall
        out of date.
      </P>
      <Code code={source} label="src/App.tsx" />

      <H2 id="run-it-yourself">Run it in your own project</H2>
      <P>
        These commands create a new React app with Vite and add tileloom. Vite needs Node.js 20.19
        or newer (22.12 or newer on Node 22). If the first command asks whether to install and start
        now, answer No. If you already have a React 18.2 or 19 app, run only the last line, inside
        it.
      </P>
      <Code code={INSTALL} label="terminal" />
      <Steps>
        <li>
          Replace everything in <C>src/App.tsx</C> with <A href="#the-code">the code above</A>. Its
          Copy button takes the whole file.
        </li>
        <li>
          Replace everything in <C>src/index.css</C> with the line below. The Vite starter’s styles
          narrow the page, center your own text and enlarge the dashboard’s title. With tileloom
          0.10.0, the version on npm today, they also center the titles and numbers in every tile.
          Skip this step in an app that has its own styles.
          <div className="mt-3">
            <Code code={STARTER_CSS} label="src/index.css" />
          </div>
        </li>
        <li>
          Run <C>npm run dev</C> and open the address it prints.
        </li>
      </Steps>
      <P>
        You should see the same dashboard as on this page, with a plain store picker above it and
        the JSON panel below. With tileloom 0.10.0 and a window about 1060 to 1260 pixels wide, a
        row of tiles can end a column before the Edit button; 0.11.0 fixes that. tileloom has no
        theme of its own: the dashboard takes its font and colors from the page around it, so it
        changes as you style your app.
      </P>

      <Next>
        <NextLink href={`${BASE}playground`} title="Open the playground">
          The same editor on a full page, with more sample data. It saves to your browser’s
          localStorage, so your layout survives a reload.
        </NextLink>
        <NextLink href={`${REPO}#quickstart`} title="Connect your own API">
          The README quickstart swaps the in-memory arrays for <C>fetch</C> calls and loads a saved
          dashboard safely.
        </NextLink>
      </Next>
    </DocPage>
  );
}
