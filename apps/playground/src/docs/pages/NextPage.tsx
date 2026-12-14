import { Link } from '@tanstack/react-router';
import { A, C, Code, Demo, DocPage, H2, H3, LINK, Next, NextDoc, P, Steps } from '../components';
import { REPO } from '../registry';
import { EXAMPLE_DEMO_STYLE } from '../examples/frameworks/demo-style';
import ExampleDashboard from '../examples/frameworks/ExampleDashboard';
import routeSource from '../examples/next/route.ts?raw';
import salesSource from '../examples/next/sales.ts?raw';
import dashboardSource from '../examples/vite/dashboard.ts?raw';
import step1Dashboard from '../examples/next/step1/sales-dashboard.tsx?raw';
import step1Page from '../examples/next/step1/page.tsx?raw';
import storeSource from '../examples/next/step2/dashboard-store.ts?raw';
import actionSource from '../examples/next/step2/save-dashboard.ts?raw';
import step2Dashboard from '../examples/next/step2/sales-dashboard.tsx?raw';
import step2Page from '../examples/next/step2/page.tsx?raw';
import nextPackage from '../../../../../examples/next/package.json';
import exampleLayout from '../../../../../examples/next/app/layout.tsx?raw';
import examplePage from '../../../../../examples/next/app/page.tsx?raw';
import exampleClient from '../../../../../examples/next/client/dashboard.tsx?raw';
import exampleServerSources from '../../../../../examples/next/server/data-sources.ts?raw';
import exampleClientSources from '../../../../../examples/next/client/data-sources.ts?raw';
import exampleSave from '../../../../../examples/next/app/save-dashboard.ts?raw';
import exampleRoute from '../../../../../examples/next/app/api/stores/[storeId]/revenue/route.ts?raw';
import exampleConfig from '../../../../../examples/next/next.config.ts?raw';

const EXAMPLE = `${REPO}/blob/main/examples/next`;

const RUN = `npx degit tebinraouf/tileloom/examples/next my-dashboard
cd my-dashboard
npm install
npm run dev`;

const VIEWER = `DEMO_USER=viewer npm run dev`;

const OTHER_PORT = `PORT=3001 npm run dev`;

const PRODUCTION = `npm run build
npm start`;

const CREATE = `npx create-next-app@latest my-app --yes
cd my-app
npm install @tileloom/react @tileloom/widgets @tileloom/core zod`;

const STYLESHEET = `import '@tileloom/react/styles.css';`;

const LIST = 'flex max-w-prose list-disc flex-col gap-2 pl-6';

/** A link to one of the example's files on GitHub. */
function File({ path }: { path: string }) {
  return (
    <A href={`${EXAMPLE}/${path}`}>
      <C>{path}</C>
    </A>
  );
}

export default function NextPage() {
  const nodeVersion = nextPackage.engines.node.replace('>=', '');
  const nextVersion = nextPackage.dependencies.next;
  return (
    <DocPage
      slug="nextjs"
      lead={
        <p className="max-w-prose">
          In a Next.js App Router app, the server loads the saved dashboard and a client component
          renders it. This page runs the Next.js example, then adds a dashboard to a new Next.js
          app: its tiles fetch from a route handler and Save goes through a server action. The
          dashboard below is the one the example shows.
        </p>
      }
    >
      <Demo label="Live demo: the Next.js example’s dashboard">
        <div className={EXAMPLE_DEMO_STYLE}>
          <ExampleDashboard />
        </div>
      </Demo>
      <P>
        Change a filter, log a sale in the form tile, or press <strong>Edit</strong> and move a
        tile. In the example, a server component fetches the first numbers and the saved dashboard,
        and Save is a server action that writes a file. This page has no server, so all of it
        happens in your browser and is gone when you reload.
      </P>

      <H2 id="run-the-example">Run the example</H2>
      <P>
        This copies the example into a new <C>my-dashboard</C> folder, installs it from npm and
        starts it. You need Node.js {nodeVersion} or newer. There is no database and no sign-in to
        set up. The example runs on Next.js {nextVersion}.
      </P>
      <Code code={RUN} label="terminal" />
      <P>
        Open the address the terminal prints, normally <C>http://127.0.0.1:3000</C>. If another app
        already uses port 3000, Next.js picks the next free port and prints that one. To choose the
        port yourself:
      </P>
      <Code code={OTHER_PORT} label="terminal" />
      <P>Then try these:</P>
      <Steps>
        <li>
          <strong>Open the page’s source</strong> (View Source). Revenue and Top products are in the
          HTML with their numbers, and the Network tab shows no request to <C>/api/stores/</C> on
          the first load. The server fetched them.
        </li>
        <li>
          <strong>Change Category or Period.</strong> Now each tile asks a route handler, and you
          can watch the requests to <C>/api/stores/harbor/…</C>. Change it back within a minute and
          nothing is asked: the browser keeps each answer for 60 seconds.
        </li>
        <li>
          <strong>Log a sale</strong> in the form tile. Revenue, Items sold per day and Top products
          load again. The sale lands on 30 November 2026, the last day of the sample data, and is
          forgotten when the server restarts.
        </li>
        <li>
          <strong>Press Edit, move a tile, press Save.</strong> The dashboard is written to{' '}
          <C>data/dashboard.json</C> and is still there after a reload or a restart. Delete the file
          to get the starter dashboard back.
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
        <C>set DEMO_USER=viewer</C> in Command Prompt, then <C>npm run dev</C>. <C>PORT</C> works
        the same way. The variable stays set until you close that terminal.
      </P>
      <P>The production build runs on the same address:</P>
      <Code code={PRODUCTION} label="terminal" />
      <P>
        The copy has no <C>.gitignore</C>. If you keep it in git, ignore <C>node_modules</C>,{' '}
        <C>.next</C>, <C>next-env.d.ts</C>, <C>data</C> and <C>AGENTS.md</C>, which <C>next dev</C>{' '}
        writes. There is no “Open in StackBlitz” link: no example has been seen to start there yet.
      </P>

      <H2 id="add-to-your-app">Add tileloom to a Next.js app</H2>
      <P>
        The example has a signed-in user, a form and data fetched on the server. Your first
        dashboard needs none of that. The three steps below start from a new Next.js app and end
        with a dashboard that fetches its data from a route handler and saves through a server
        action.
      </P>

      <H3 id="install">1. Create the app and install</H3>
      <P>
        These commands create a Next.js app with its default answers (TypeScript, Tailwind CSS, the
        App Router, and an <C>app/</C> folder at the top) and add tileloom. If you already have an
        App Router app with React 18.2 or 19, run only the last line, inside it.
      </P>
      <Code code={CREATE} label="terminal" />
      <P>
        <C>@tileloom/core</C> is listed on its own because the server code in step 3 imports it.
        Everything in <C>@tileloom/react</C> runs in the browser.
      </P>
      <P>
        Open <C>app/layout.tsx</C> and add this line with the other imports, above the line that
        imports <C>./globals.css</C>. It is the only setup tileloom needs.
      </P>
      <Code code={STYLESHEET} label="app/layout.tsx" />
      <P>
        You don’t need to change <C>app/globals.css</C>. The dashboard takes the page’s text color,
        background and dark mode from it, and Tailwind’s reset doesn’t reach inside it.{' '}
        <C>npm run dev</C>
        still shows Next.js’s own start page at this point.
      </P>

      <H3 id="show-data">2. Show data from a route handler</H3>
      <P>
        tileloom never fetches anything itself. You write a data source, a function that gets the
        data however your app does, and tileloom calls it for each tile. Here a route handler stands
        in for your API. Create <C>app/api/sales/route.ts</C>:
      </P>
      <Code code={routeSource} label="app/api/sales/route.ts" />
      <P>
        Two data sources ask that route. One returns a single number and the other a series, the
        shapes a KPI tile and a line chart ask for. They run in the browser.
      </P>
      <Code code={salesSource} label="app/sales.ts" />
      <P>The dashboard itself is JSON. This one has two tiles.</P>
      <Code code={dashboardSource} label="app/dashboard.ts" />
      <P>
        <C>{'<Dashboard>'}</C> takes functions (the data sources and widget types), and a server
        component can’t pass functions to the browser. So it goes in a client component, a file that
        starts with <C>'use client'</C>:
      </P>
      <Code code={step1Dashboard} label="app/sales-dashboard.tsx" />
      <P>
        Replace everything in <C>app/page.tsx</C> with this. The page stays a server component and
        only places the client component.
      </P>
      <Code code={step1Page} label="app/page.tsx" />
      <P>
        Run <C>npm run dev</C> and open the address it prints, <C>http://localhost:3000</C>. You
        should see a Sales dashboard with two tiles: Revenue, $18,240.00, up 7.4% on $16,990.00, and
        a line chart of items sold per day from 24 to 30 November. In the Network tab,{' '}
        <C>npm run dev</C> shows four requests to <C>/api/sales</C>, two of them cancelled: React’s{' '}
        <C>StrictMode</C> mounts everything twice in development to find bugs, and tileloom aborts
        the first round. A production build asks once per tile.
      </P>

      <H3 id="save">3. Let people edit, and save on the server</H3>
      <P>
        tileloom never stores anything either. When someone presses Save, it hands the dashboard
        JSON to your <C>onSave</C>, and where it goes is up to you. In Next.js that is a server
        action, and the page reads the saved dashboard back on the server. Two new files and two
        changed ones.
      </P>
      <P>
        First, somewhere to keep it. This file stands in for your database: it holds one dashboard
        in the server’s memory, and checks anything it is given with <C>loadDashboard</C>.
      </P>
      <Code code={storeSource} label="app/dashboard-store.ts" />
      <P>The server action that the browser calls on Save:</P>
      <Code code={actionSource} label="app/save-dashboard.ts" />
      <P>
        Replace <C>app/sales-dashboard.tsx</C>. It now takes the saved dashboard as a prop, calls
        the server action in <C>onSave</C>, and drops <C>canEdit={'{false}'}</C>, so the Edit button
        appears. It also registers the bar chart as a third widget to pick in Add widget.
      </P>
      <Code code={step2Dashboard} label="app/sales-dashboard.tsx" />
      <P>
        Replace <C>app/page.tsx</C>. It reads the saved dashboard on every request and passes it
        down.
      </P>
      <Code code={step2Page} label="app/page.tsx" />
      <P>
        <C>connection()</C> stops <C>next build</C> from rendering the page once and serving that
        copy to everyone. New Next.js apps turn on Cache Components (<C>cacheComponents: true</C> in{' '}
        <C>next.config.ts</C>), which then needs the <C>{'<Suspense>'}</C> around it, or the build
        fails. The fallback shows only until the server has read the dashboard.
      </P>
      <Steps>
        <li>
          Press <strong>Edit</strong>, then <strong>Add widget</strong>. Pick Bar chart and press
          Next. Items sold per day is already chosen as its data. Press Next, leave the settings as
          they are, and press Add.
        </li>
        <li>
          Press <strong>Save</strong>. The terminal running <C>npm run dev</C> logs a <C>POST /</C>{' '}
          with <C>saveDashboard</C> under it.
        </li>
        <li>Reload the page. The bar chart is still there, and in a new tab too.</li>
        <li>
          Stop the server and start it again. The bar chart is gone: the store keeps it in memory.
          Replace <C>app/dashboard-store.ts</C> with your database to keep it. The example writes it
          to a file.
        </li>
      </Steps>
      <P>
        Anyone who can open the page can call <C>saveDashboard</C>, with any body, so check in it
        who is asking. The example’s <A href="#file-save">server action</A> does, and keeps one
        dashboard for everyone. A real app keeps one per user, team or customer.
      </P>

      <H2 id="how-the-example-works">How the example works</H2>
      <P>
        The example is the same idea with the parts a real app has: a signed-in user, a saved
        dashboard on disk, and the tiles’ first data fetched on the server. These are the files that
        are about Next.js, exactly as CI tests them.
      </P>

      <H3 id="file-layout">app/layout.tsx</H3>
      <P>Imports tileloom’s stylesheet, then the app’s own. There is no provider to add.</P>
      <Code code={exampleLayout} label="examples/next/app/layout.tsx" />

      <H3 id="file-page">app/page.tsx</H3>
      <P>
        A server component. It reads who is signed in and the saved dashboard, then fetches the
        tiles’ data before it renders. <C>dashboardQueries</C> from <C>@tileloom/core/queries</C>{' '}
        lists the queries the dashboard will make. The page runs them into a TanStack{' '}
        <C>QueryClient</C> made for this request, and passes the result to the browser with{' '}
        <C>dehydrate</C>. A query that fails is left out, and that tile loads in the browser
        instead. The <C>context</C> here must equal the one the client component gives{' '}
        <C>{'<Dashboard>'}</C>, or the tiles fetch again in the browser. The example doesn’t turn on
        Cache Components, so <C>connection()</C> needs no <C>{'<Suspense>'}</C> here.
      </P>
      <Code code={examplePage} label="examples/next/app/page.tsx" />

      <H3 id="file-client">client/dashboard.tsx</H3>
      <P>
        The client boundary. It takes plain JSON from the page (the saved dashboard, the session,
        the prefetched data) and adds what holds functions: the data sources, the widget types and
        the actions. The session decides three props: <C>context</C> (the user’s store),{' '}
        <C>canEdit</C>, and which <C>actions</C> are registered. Its <C>QueryClient</C> starts from
        the server’s data, and <C>staleTime: 60_000</C> stops every tile fetching again as soon as
        the page hydrates. <C>save</C> turns a refused save into a rejected promise, which is how
        tileloom knows to keep the user’s changes on screen.
      </P>
      <Code code={exampleClient} label="examples/next/client/dashboard.tsx" />

      <H3 id="file-server-sources">server/data-sources.ts</H3>
      <P>
        The data sources the page runs on the server. They have the same ids and return the same
        results as the browser’s, but they call the server’s own functions instead of making a
        request, as the signed-in user, so the same checks run. They import <C>defineDataSource</C>{' '}
        from <C>@tileloom/core</C>, because the one in <C>@tileloom/react</C> can only be called in
        the browser.
      </P>
      <Code code={exampleServerSources} label="examples/next/server/data-sources.ts" />

      <H3 id="file-client-sources">client/data-sources.ts</H3>
      <P>
        The same three data sources for the browser, used after the first load. Each asks one route
        handler. The params come from the page’s context and the filters, and the server checks
        them.
      </P>
      <Code code={exampleClientSources} label="examples/next/client/data-sources.ts" />

      <H3 id="file-route">
        <span className="break-all">app/api/stores/[storeId]/revenue/route.ts</span>
      </H3>
      <P>
        One of the route handlers those data sources ask. It only passes the request on to{' '}
        <File path="shared/handlers.ts" />, which checks the user and the input. The other routes
        are the same shape.
      </P>
      <Code code={exampleRoute} label="examples/next/app/api/stores/[storeId]/revenue/route.ts" />

      <H3 id="file-save">app/save-dashboard.ts</H3>
      <P>
        The server action behind Save. It takes <C>unknown</C>, asks the server’s own session who is
        signed in, and <C>putDashboard</C> runs <C>loadDashboard</C> on the input before it writes
        the file. It returns a status instead of throwing, because Next.js hides a thrown error’s
        message from the browser in production. tileloom’s actions (the “Log a sale” form) and
        Next.js server actions share a word and nothing else.
      </P>
      <Code code={exampleSave} label="examples/next/app/save-dashboard.ts" />

      <H3 id="file-config">next.config.ts</H3>
      <P>
        Nothing in it is for tileloom. The <C>ignoreIssue</C> entry quiets a Turbopack warning about
        the example’s dashboard file. In your app that file is your database, and the entry goes.
      </P>
      <Code code={exampleConfig} label="examples/next/next.config.ts" />

      <H3 id="file-rest">The rest</H3>
      <ul className={LIST}>
        <li>
          <File path="client/actions.ts" /> is the action behind the “Log a sale” form.{' '}
          <Link to="/docs/$slug" params={{ slug: 'actions' }} className={LINK}>
            Forms and actions
          </Link>{' '}
          explains actions from the start.
        </li>
        <li>
          <File path="client/api.ts" /> is a small <C>fetch</C> wrapper for the server’s JSON.
        </li>
        <li>
          <File path="app/error.tsx" /> is shown when <C>app/page.tsx</C> throws, for example when
          the dashboard file can’t be read.
        </li>
        <li>
          <File path="app/api/http.ts" /> reads request bodies and writes responses for the routes.
        </li>
        <li>
          <C>shared/</C> is the same in every framework’s example: the stores and products, the
          sample sales, the session, the starter dashboard, the file store and what each endpoint
          does. <File path="shared/dashboard-store.ts" /> runs <C>loadDashboard</C> before writing
          and again after reading, so a damaged file never reaches the page.
        </li>
      </ul>
      <P>
        The example leaves out sign-in, a database and a dashboard per user. Its{' '}
        <A href={`${REPO}/tree/main/examples/next#before-you-copy-this-into-a-real-app`}>README</A>{' '}
        lists everything to add before you use it for real.
      </P>

      <H2 id="troubleshooting">Troubleshooting</H2>
      <H3 id="unstyled">The tiles have no borders and a chart shows as a table of numbers</H3>
      <P>
        The stylesheet is missing. Add <C>import '@tileloom/react/styles.css'</C> to{' '}
        <C>app/layout.tsx</C>, as in <A href="#install">step 1</A>.
      </P>
      <H3 id="use-state">
        “You’re importing a module that depends on useState into a React Server Component”
      </H3>
      <P>
        The file that renders <C>{'<Dashboard>'}</C> is missing <C>'use client'</C> on its first
        line. Add it to <C>app/sales-dashboard.tsx</C>.
      </P>
      <H3 id="client-function">“Attempted to call defineDataSource() from the server”</H3>
      <P>
        A server component imported your data sources, or <C>'use client'</C> is missing from the
        file that does. Import them only from a client component, as <C>app/sales-dashboard.tsx</C>{' '}
        does. Data sources that really run on the server import <C>defineDataSource</C> from{' '}
        <C>@tileloom/core</C>, as the <A href="#file-server-sources">example’s</A> do.
      </P>
      <H3 id="prerender">The build fails with “uncached or runtime data during prerendering”</H3>
      <P>
        Cache Components is on and <C>connection()</C> is outside a <C>{'<Suspense>'}</C>. Keep the
        read in its own component inside <C>{'<Suspense>'}</C>, as <A href="#save">step 3</A>’s{' '}
        <C>app/page.tsx</C> does.
      </P>
      <H3 id="static">After a reload the production build shows the starter dashboard again</H3>
      <P>
        Without <C>connection()</C>, or something else that reads the request, <C>next build</C>{' '}
        renders <C>app/page.tsx</C> once and serves that HTML to everyone. The build output marks
        such a page ○ (Static). Await <C>connection()</C> before reading the dashboard, as in{' '}
        <A href="#save">step 3</A>.
      </P>
      <H3 id="save-error">Save says “Couldn’t save” and the terminal shows an error</H3>
      <P>
        The server action threw. tileloom keeps the dashboard in edit mode with the user’s changes,
        so they can press Save again. In production, Next.js hides the error’s message from the
        browser; the terminal running the app has it. To show the user a reason, return a status
        from the action and throw your own error in <C>onSave</C>, as the{' '}
        <A href="#file-client">example’s client component</A> does.
      </P>
      <H3 id="loading">In development the tiles stay on Loading and nothing is requested</H3>
      <P>
        You opened the new app at <C>http://127.0.0.1:3000</C>. Next.js serves its development files
        only to the address it printed, <C>localhost</C>, and the terminal warns “Blocked
        cross-origin request to Next.js dev resource”. Open <C>http://localhost:3000</C>. The
        example is the other way round: its scripts listen on <C>127.0.0.1</C> and print that.
      </P>
      <H3 id="echarts-warning">The console prints an [ECharts] warning in development</H3>
      <P>
        The message is about <C>grid.containLabel</C>. It comes from tileloom’s chart widgets, not
        from your code, and the charts are drawn as they should be.
      </P>
      <H3 id="node-version">The example doesn’t start on an older Node.js</H3>
      <P>
        The example asks for Node.js {nodeVersion} or newer. tileloom itself has no such
        requirement. The app from <A href="#add-to-your-app">Add tileloom to a Next.js app</A> needs
        only what Next.js needs.
      </P>

      <Next>
        <NextDoc slug="actions">
          Add a form tile that changes data, as the example’s “Log a sale” does.
        </NextDoc>
        <NextDoc slug="frameworks">
          The same dashboard on Vite, TanStack Start and React Router, and what differs.
        </NextDoc>
      </Next>
    </DocPage>
  );
}
