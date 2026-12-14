import { Link } from '@tanstack/react-router';
import { A, C, Code, Demo, DocPage, H2, H3, LINK, Next, NextDoc, P, Steps } from '../components';
import { REPO } from '../registry';
import { EXAMPLE_DEMO_STYLE } from '../examples/frameworks/demo-style';
import ExampleDashboard from '../examples/frameworks/ExampleDashboard';
import Step1 from '../examples/vite/Step1';
import step1Source from '../examples/vite/Step1.tsx?raw';
import Step2 from '../examples/vite/Step2';
import step2Source from '../examples/vite/Step2.tsx?raw';
import dashboardSource from '../examples/vite/dashboard.ts?raw';
import salesSource from '../examples/vite/sales.ts?raw';
import proxySource from '../examples/vite/vite.config.ts?raw';
import salesJson from '../../../public/sales.json?raw';
import vitePackage from '../../../../../examples/vite/package.json';
import exampleConfig from '../../../../../examples/vite/vite.config.ts?raw';
import exampleMain from '../../../../../examples/vite/src/main.tsx?raw';
import exampleApp from '../../../../../examples/vite/src/App.tsx?raw';
import exampleSources from '../../../../../examples/vite/src/data-sources.ts?raw';
import exampleActions from '../../../../../examples/vite/src/actions.ts?raw';
import exampleApi from '../../../../../examples/vite/src/api.ts?raw';

const EXAMPLE = `${REPO}/blob/main/examples/vite`;

const RUN = `npx degit tebinraouf/tileloom/examples/vite my-dashboard
cd my-dashboard
npm install
npm run dev`;

const VIEWER = `DEMO_USER=viewer npm run dev`;

const PRODUCTION = `npm run build
npm start`;

const CREATE = `npm create vite@latest my-app -- --template react-ts
cd my-app
npm install
npm install @tileloom/react @tileloom/widgets zod`;

const STARTER_CSS = `body { margin: 2rem; font-family: system-ui, sans-serif; }`;

const ALIGN_FIX = `.tl-root { text-align: start; }`;

const TITLE_SIZE = `:root .tl-root h2 { font-size: 1.25rem; }`;

const FETCH_BEFORE =
  'const response = await fetch(`${import.meta.env.BASE_URL}sales.json`, { signal });';
const FETCH_AFTER = `const response = await fetch('/api/sales', { signal });`;

const FORGET = `localStorage.removeItem('sales-dashboard')`;

const LIST = 'flex max-w-prose list-disc flex-col gap-2 pl-6';

/** A link to one of the example's files on GitHub. */
function File({ path }: { path: string }) {
  return (
    <A href={`${EXAMPLE}/${path}`}>
      <C>{path}</C>
    </A>
  );
}

export default function VitePage() {
  const nodeVersion = vitePackage.engines.node.replace('>=', '');
  return (
    <DocPage
      slug="vite"
      lead={
        <p className="max-w-prose">
          In a Vite single-page app, a tileloom dashboard is one component in the browser, and your
          API does the rest. This page runs the Vite example, then adds a dashboard to a new Vite
          app: it fetches its numbers over HTTP and keeps its layout after a reload. The dashboard
          below is the one the example shows.
        </p>
      }
    >
      <Demo label="Live demo: the Vite example’s dashboard">
        <div className={EXAMPLE_DEMO_STYLE}>
          <ExampleDashboard />
        </div>
      </Demo>
      <P>
        Change a filter, log a sale in the form tile, or press <strong>Edit</strong> and move a
        tile. In the example, the numbers come from its server and Save writes a file there. This
        page has no server, so both happen in your browser and are gone when you reload.
      </P>

      <H2 id="run-the-example">Run the example</H2>
      <P>
        This copies the example into a new <C>my-dashboard</C> folder, installs it from npm and
        starts it. You need Node.js {nodeVersion} or newer. There is no database and no sign-in to
        set up.
      </P>
      <Code code={RUN} label="terminal" />
      <P>Open the address Vite prints. Then try these:</P>
      <Steps>
        <li>
          <strong>Change Category or Period.</strong> Each tile asks the server again. You can watch
          the requests to <C>/api/stores/harbor/…</C> in the browser’s Network tab.
        </li>
        <li>
          <strong>Log a sale</strong> in the form tile. Revenue, Items sold per day and Top products
          load again. The sale lands on 30 November 2026, the last day of the sample data, and is
          forgotten when the server restarts.
        </li>
        <li>
          <strong>Press Edit, move a tile, press Save.</strong> The dashboard is written to{' '}
          <C>data/dashboard.json</C> and is still there after a restart. Delete the file to get the
          starter dashboard back.
        </li>
        <li>
          <strong>Start it as someone who may only look.</strong> Stop the server with Ctrl+C and
          run the command below. The Edit button is gone, the form says the account can’t use it,
          and the server refuses a save or a sale from that user.
        </li>
      </Steps>
      <Code code={VIEWER} label="terminal" />
      <P>
        On Windows, set the variable first: <C>$env:DEMO_USER = 'viewer'</C> in PowerShell, or{' '}
        <C>set DEMO_USER=viewer</C> in Command Prompt, then <C>npm run dev</C>. The variable stays
        set until you close that terminal.
      </P>
      <P>
        The production build runs on <C>http://127.0.0.1:3000</C>:
      </P>
      <Code code={PRODUCTION} label="terminal" />
      <P>
        There is no “Open in StackBlitz” link. When this page was written, the example didn’t start
        there.
      </P>

      <H2 id="add-to-your-app">Add tileloom to a Vite app</H2>
      <P>
        The example has a server, a user and a form. Your first dashboard needs none of that. The
        three steps below start from a new Vite app and end with a dashboard that fetches its data
        and keeps its layout. Steps 2 and 3 show the result running on this page.
      </P>

      <H3 id="install">1. Create the app and install</H3>
      <P>
        These commands create a React app with Vite and add tileloom. If the first one asks
        questions, keep its answers for the linter and for Vite DevTools, and answer No to “Install
        with npm and start now?”. If you already have a Vite app with React 18.2 or 19, run only the
        last line, inside it.
      </P>
      <Code code={CREATE} label="terminal" />
      <P>
        Replace everything in <C>src/index.css</C> with the line below. The starter’s styles narrow
        the page and center your own text. With tileloom 0.10.0, the version on npm today, they also
        center most of the text in the dashboard and enlarge its title. Skip this in an app that has
        its own styles.
      </P>
      <Code code={STARTER_CSS} label="src/index.css" />

      <H3 id="show-data">2. Show data from a request</H3>
      <P>
        tileloom never fetches anything itself. You write a data source, a function that gets the
        data however your app does, and tileloom calls it for each tile. To have something to fetch
        without writing a server, put a JSON file in <C>public/</C>, which Vite serves as it is.
      </P>
      <Code code={salesJson} label="public/sales.json" />
      <P>
        Two data sources read that file. One returns a single number and the other a series, the
        shapes a KPI tile and a line chart ask for.
      </P>
      <Code code={salesSource} label="src/sales.ts" />
      <P>The dashboard itself is JSON. This one has two tiles.</P>
      <Code code={dashboardSource} label="src/dashboard.ts" />
      <P>
        Replace everything in <C>src/App.tsx</C> with this. The stylesheet import is the only setup
        tileloom needs. It can go in any file, once.
      </P>
      <Code code={step1Source} label="src/App.tsx" />
      <P>
        Run <C>npm run dev</C> and open the address it prints. You should see this:
      </P>
      <Demo label="Live demo: step 2">
        <Step1 />
      </Demo>
      <P>
        The Network tab shows the requests for <C>sales.json</C>. In development there are four, two
        of them cancelled: React’s <C>StrictMode</C> mounts everything twice to find bugs, and
        tileloom aborts the first round through the <C>signal</C>. A production build asks once per
        tile.
      </P>

      <H3 id="save">3. Let people edit, and keep what they save</H3>
      <P>
        tileloom never stores anything either. When someone presses Save, it hands the dashboard
        JSON to your <C>onSave</C>, and where it goes is up to you. This version of{' '}
        <C>src/App.tsx</C> keeps it in the browser’s <C>localStorage</C>, and checks it with{' '}
        <C>loadDashboard</C> on the way back in. It also drops <C>canEdit={'{false}'}</C>, so the
        Edit button appears, and registers the bar chart as a third widget to pick in Add widget.
      </P>
      <Code code={step2Source} label="src/App.tsx" />
      <Demo label="Live demo: step 3">
        <Step2 />
      </Demo>
      <P>
        Try it in your app or in the demo above. The demo saves to this site’s <C>localStorage</C>,
        so it keeps your changes after a reload too.
      </P>
      <Steps>
        <li>
          Press <strong>Edit</strong>, then <strong>Add widget</strong>. Pick Bar chart and press
          Next. Items sold per day is already chosen as its data. Press Next, then Add.
        </li>
        <li>
          Press <strong>Save</strong> and reload the page. The bar chart is still there.
        </li>
        <li>
          To get the starter dashboard back, run this in the browser’s console and reload:
          <div className="mt-3">
            <Code code={FORGET} label="console" />
          </div>
        </li>
      </Steps>
      <P>
        <C>localStorage</C> keeps one dashboard per browser. To share one between people, send the
        JSON to your server in <C>onSave</C> and fetch it before you render, the way{' '}
        <A href="#how-the-example-works">the example</A> does.
      </P>

      <H2 id="your-api">Point it at your API</H2>
      <P>
        A real data source calls your API where the one above asks for a file. In{' '}
        <C>src/sales.ts</C>, that is one line. Change this:
      </P>
      <Code code={FETCH_BEFORE} label="src/sales.ts, before" />
      <P>to the address of your endpoint:</P>
      <Code code={FETCH_AFTER} label="src/sales.ts, after" />
      <P>
        In development your API usually runs on another port. Have Vite pass <C>/api</C> requests on
        to it, so the page only ever talks to one address:
      </P>
      <Code code={proxySource} label="vite.config.ts" />
      <P>
        Change <C>http://localhost:3000</C> to where your API listens, and restart{' '}
        <C>npm run dev</C>. The proxy is part of Vite’s own server. Where you host the built files
        there is none, so serve them and the API from the same address, or set up CORS on the API
        yourself.
      </P>
      <P>What the data source has to return for each kind of tile:</P>
      <ul className={LIST}>
        <li>
          A number: <C>{'{ value: 18240 }'}</C>, with <C>previous</C> and <C>unit</C> if you have
          them.
        </li>
        <li>
          A series: <C>{"{ x: { type: 'date' }, series: [{ key, label, points }] }"}</C>, where each
          point is <C>[x, y]</C>.
        </li>
        <li>
          A table: <C>{'{ columns: [{ key, label, type }], rows: [{ … }] }'}</C>.
        </li>
      </ul>
      <P>
        If your API answers in another form, convert it inside <C>query</C>, as <C>src/sales.ts</C>{' '}
        does.
      </P>

      <H2 id="how-the-example-works">How the example works</H2>
      <P>
        The example is the same idea with the parts a real app has: a server that owns the data, a
        saved dashboard that everyone shares, and a signed-in user. These are the files that are
        about Vite and the browser, exactly as CI tests them.
      </P>

      <H3 id="file-main">src/main.tsx</H3>
      <P>
        Mounts the app and imports tileloom’s stylesheet, then the app’s own. There is no provider
        to add.
      </P>
      <Code code={exampleMain} label="examples/vite/src/main.tsx" />

      <H3 id="file-app">src/App.tsx</H3>
      <P>
        Asks the server who is signed in and for the saved dashboard, then renders{' '}
        <C>{'<Dashboard>'}</C>. The session decides three props: <C>context</C> (the user’s store),{' '}
        <C>canEdit</C>, and which <C>actions</C> are registered. <C>onSave</C> sends the JSON to{' '}
        <C>PUT /api/dashboard</C>. If that request fails, the promise rejects and tileloom keeps the
        user’s changes on screen.
      </P>
      <Code code={exampleApp} label="examples/vite/src/App.tsx" />

      <H3 id="file-data-sources">src/data-sources.ts</H3>
      <P>
        Three data sources, each calling one endpoint. The params come from the page’s context and
        the filters above the tiles. They go into the address, and the server checks them.
      </P>
      <Code code={exampleSources} label="examples/vite/src/data-sources.ts" />

      <H3 id="file-actions">src/actions.ts</H3>
      <P>
        The action behind the “Log a sale” form. When the server refuses, its message is passed to
        the form with <C>ActionError</C>.{' '}
        <Link to="/docs/$slug" params={{ slug: 'actions' }} className={LINK}>
          Forms and actions
        </Link>{' '}
        explains actions from the start.
      </P>
      <Code code={exampleActions} label="examples/vite/src/actions.ts" />

      <H3 id="file-api">src/api.ts</H3>
      <P>
        A small <C>fetch</C> wrapper that <C>App.tsx</C>, <C>data-sources.ts</C> and{' '}
        <C>actions.ts</C> use. It has nothing to do with tileloom.
      </P>
      <Code code={exampleApi} label="examples/vite/src/api.ts" />

      <H3 id="file-config">vite.config.ts</H3>
      <P>
        The example doesn’t use a proxy. Its API is small enough to run inside Vite’s dev server as
        a plugin, so <C>npm run dev</C> is one process on one port.
      </P>
      <Code code={exampleConfig} label="examples/vite/vite.config.ts" />

      <H3 id="file-server">The server</H3>
      <P>
        The rest isn’t shown here. <C>server/</C> runs in Node.js. <C>shared/</C> is the same in
        every framework’s example, and the page imports the schemas and types in it.
      </P>
      <ul className={LIST}>
        <li>
          <File path="shared/catalog.ts" /> has the stores, the products and the zod schemas that
          the files above import: <C>contextSchema</C>, <C>categorySchema</C> and{' '}
          <C>logSaleInput</C>.
        </li>
        <li>
          <File path="shared/starter-dashboard.ts" /> is the dashboard, with its two filters, that
          is shown until someone saves one.
        </li>
        <li>
          <File path="shared/sales.ts" /> generates the sample sales and keeps the logged ones.
        </li>
        <li>
          <File path="server/api.ts" /> routes requests under <C>/api/</C> and reads their bodies.
        </li>
        <li>
          <File path="server/main.ts" /> is the production server: the built page from <C>dist/</C>{' '}
          plus the API.
        </li>
        <li>
          <File path="shared/handlers.ts" /> is what each endpoint does: check the user, check the
          input, answer.
        </li>
        <li>
          <File path="shared/dashboard-store.ts" /> reads and writes the saved dashboard. It runs{' '}
          <C>loadDashboard</C> before writing and again after reading, so a damaged file never
          reaches the page.
        </li>
        <li>
          <File path="shared/session.ts" /> says who is signed in and what they may do. The page
          uses that only to decide what to show. The server checks again on every request.
        </li>
      </ul>
      <P>
        The example leaves out sign-in, a database and a dashboard per user. Its{' '}
        <A href={`${REPO}/tree/main/examples/vite#before-you-copy-this-into-a-real-app`}>README</A>{' '}
        lists everything to add before you use it for real.
      </P>

      <H2 id="troubleshooting">Troubleshooting</H2>
      <H3 id="unstyled">The tiles have no borders and a chart shows as a table of numbers</H3>
      <P>
        The stylesheet is missing. Add <C>import '@tileloom/react/styles.css'</C> to{' '}
        <C>src/main.tsx</C> or any file that is always loaded.
      </P>
      <H3 id="centered">Tile titles, numbers and labels are centered</H3>
      <P>
        tileloom 0.10.0, the version on npm today, takes its text alignment from the page, and the
        Vite starter’s <C>#root</C> centers its text. Replace <C>src/index.css</C> as in{' '}
        <A href="#install">step 1</A>, or add this rule to your own CSS:
      </P>
      <Code code={ALIGN_FIX} label="src/index.css" />
      <P>From 0.11.0 the dashboard keeps its own alignment whatever the page sets.</P>
      <H3 id="short-row">A row of tiles stops short of the right edge</H3>
      <P>
        That can happen in tileloom 0.10.0 when the dashboard itself is between 997 and 1200 pixels
        wide. With the Vite starter’s <C>src/index.css</C>, which caps the page at 1126 pixels, that
        is every window wider than about 1000 pixels, and in the example every window wider than
        about 1030. With the CSS from <A href="#install">step 1</A> it is a window about 1060 to
        1260 pixels wide. At that width the dashboard uses a 10-column grid, and 0.10.0 rounds each
        tile’s width down, so a row can end a column before the toolbar does. Make the window wider
        or narrower and the row fills again, unless the page caps its width. 0.11.0 fills the row at
        every width. Your saved dashboard doesn’t change either way.
      </P>
      <H3 id="big-title">The dashboard title is larger than in the demo</H3>
      <P>
        In tileloom 0.10.0, your page’s rules for element types reach the dashboard’s own elements.
        The Vite starter’s <C>src/index.css</C> gives every <C>h2</C> a larger font size and a
        bottom margin, and the dashboard’s title is an <C>h2</C>, so the title grows and sits a
        little higher than the Edit button. Replace the file as in <A href="#install">step 1</A>, or
        write your heading rules for a class or a container of yours, such as <C>.article h2</C>.
      </P>
      <P>
        From 0.11.0, rules like <C>h2 {'{}'}</C> and <C>button {'{}'}</C> reach only your own
        elements, and your widgets and input components. To change tileloom’s own headings on
        purpose, start the selector with <C>:root .tl-root</C>:
      </P>
      <Code code={TITLE_SIZE} label="src/index.css" />
      <H3 id="chunk-size">The build warns that a chunk is larger than 500 kB</H3>
      <P>
        The build still succeeds. The app from this page builds to a main JavaScript file of about
        1.1 MB, 350 kB gzipped. About half of that is the charting library behind the line and bar
        widgets. To keep it away from pages that show no dashboard, load the component that renders{' '}
        <C>{'<Dashboard>'}</C> with React’s <C>lazy</C>. Vite then puts the dashboard in a file of
        its own, and the warning is about that file. The code for edit mode is already separate:
        tileloom loads it when someone first presses Edit.
      </P>
      <H3 id="twice">Requests are sent twice in development</H3>
      <P>
        <C>StrictMode</C> in <C>src/main.tsx</C> mounts components twice in development, so a
        request that starts when a component mounts is sent twice. The first one is aborted. It
        doesn’t happen in a production build.
      </P>
      <H3 id="echarts-warning">The console prints an [ECharts] warning in development</H3>
      <P>
        The message is about <C>grid.containLabel</C>. It comes from tileloom’s chart widgets, not
        from your code, and the charts are drawn as they should be.
      </P>
      <H3 id="bad-gateway">Tiles say “The server answered 502”</H3>
      <P>
        Vite’s proxy couldn’t reach your API. The tiles show Loading for a few seconds first,
        because tileloom tries a failed request again before it gives up. Check that the API is
        running and that the address in <C>vite.config.ts</C> has its port. If both are right, write
        the address the API listens on in place of <C>localhost</C>, for example{' '}
        <C>http://127.0.0.1:3000</C>.
      </P>
      <H3 id="preview">
        The example says “This dashboard couldn’t be loaded” under <C>vite preview</C>
      </H3>
      <P>
        <C>vite preview</C> serves the built page without the example’s API, so the page gets HTML
        where it expects a dashboard. Use <C>npm start</C> for the production build, or{' '}
        <C>npm run dev</C>.
      </P>
      <H3 id="node-version">The example doesn’t start on an older Node.js</H3>
      <P>
        The example’s server files are TypeScript, and Node.js runs them directly. That needs
        version {nodeVersion} or newer. tileloom itself has no such requirement. The app from{' '}
        <A href="#add-to-your-app">Add tileloom to a Vite app</A> needs only what Vite needs.
      </P>

      <Next>
        <NextDoc slug="actions">
          Add a form tile that changes data, as the example’s “Log a sale” does.
        </NextDoc>
        <NextDoc slug="frameworks">
          The same dashboard on Next.js, TanStack Start and React Router, and what differs.
        </NextDoc>
      </Next>
    </DocPage>
  );
}
