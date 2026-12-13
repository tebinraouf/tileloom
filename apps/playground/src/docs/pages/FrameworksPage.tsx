import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  A,
  C,
  Code,
  Demo,
  DocPage,
  H2,
  H3,
  Next,
  NextDoc,
  NextLink,
  P,
  Steps,
  Table,
  LINK,
} from '../components';
import { FRAMEWORKS, REPO } from '../registry';
import { EXAMPLE_DEMO_STYLE } from '../examples/frameworks/demo-style';
import ExampleDashboard from '../examples/frameworks/ExampleDashboard';
import nextPackage from '../../../../../examples/next/package.json';
import routerPackage from '../../../../../examples/react-router/package.json';
import startPackage from '../../../../../examples/tanstack-start/package.json';
import vitePackage from '../../../../../examples/vite/package.json';
import reactPackage from '../../../../../packages/react/package.json';

const BASE = import.meta.env.BASE_URL;

type FrameworkId = (typeof FRAMEWORKS)[number]['id'];

/** `>=22.18` as "22.18 or newer". */
const node = (range: string) => `${range.replace('>=', '')} or newer`;

// Read from each example's package.json when the site is built, so the page can't name a version
// CI doesn't test.
const DETAILS: Record<
  FrameworkId,
  {
    versions: string;
    node: string;
    address: ReactNode;
    loads: string;
    reads: string;
    saves: string;
    note?: ReactNode;
  }
> = {
  vite: {
    versions: `Vite ${vitePackage.devDependencies.vite}, React ${vitePackage.dependencies.react}`,
    node: node(vitePackage.engines.node),
    address: 'the address Vite prints',
    loads: 'The page fetches it from a small Node server',
    reads: 'Endpoints on that server',
    saves: 'PUT /api/dashboard',
  },
  nextjs: {
    versions: `Next.js ${nextPackage.dependencies.next} (App Router), React ${nextPackage.dependencies.react}`,
    node: node(nextPackage.engines.node),
    address: (
      <>
        the address the terminal prints (normally <C>http://127.0.0.1:3000</C>)
      </>
    ),
    loads: 'A server component',
    reads: 'The server component on the first load, then route handlers',
    saves: 'A server action',
    note: (
      <>
        The copy has no <C>.gitignore</C>. If you keep it in git, ignore <C>node_modules</C>,{' '}
        <C>.next</C>, <C>next-env.d.ts</C>, <C>data</C> (the saved dashboard) and <C>AGENTS.md</C>,
        which <C>next dev</C> writes.
      </>
    ),
  },
  'tanstack-start': {
    versions: `TanStack Start ${startPackage.dependencies['@tanstack/react-start']}, Vite ${startPackage.devDependencies.vite}, React ${startPackage.dependencies.react}`,
    node: node(startPackage.engines.node),
    address: (
      <>
        the address the terminal prints (normally <C>http://127.0.0.1:3000</C>)
      </>
    ),
    loads: 'A route loader that calls a server function',
    reads: 'The route loader on the first load, then server routes',
    saves: 'A server function',
  },
  'react-router': {
    versions: `React Router ${routerPackage.dependencies['react-router']} (framework mode), Vite ${routerPackage.devDependencies.vite}, React ${routerPackage.dependencies.react}`,
    node: node(routerPackage.engines.node),
    address: (
      <>
        the address the terminal prints (normally <C>http://127.0.0.1:3000</C>)
      </>
    ),
    loads: 'A route loader',
    reads: 'Resource routes',
    saves: 'The route’s action',
    note: (
      <>
        The terminal prints React Router’s notes about flags for version 8 and a few lines saying
        the <C>envFile</C> option is deprecated. Both are expected.
      </>
    ),
  },
};

const run = (folder: string) => `npx degit tebinraouf/tileloom/examples/${folder} my-dashboard
cd my-dashboard
npm install
npm run dev`;

const VIEWER = `DEMO_USER=viewer npm run dev`;

const INSTALL = `npm install @tileloom/react @tileloom/widgets zod`;

const LIST = 'flex max-w-prose list-disc flex-col gap-2 pl-6';

export default function FrameworksPage() {
  const peer = reactPackage.peerDependencies.react
    .replace(/\^|\.0(?!\d)/g, '')
    .replace(' || ', ' or ');
  return (
    <DocPage
      slug="frameworks"
      lead={
        <p className="max-w-prose">
          tileloom is a set of React components, so it goes wherever React runs. Four setups have a
          complete example app in the repository: the same dashboard, with a server, a signed-in
          user and a saved layout. The command below copies one and starts it.
        </p>
      }
    >
      <Code code={run('vite')} label="terminal" />
      <P>
        That is the Vite one. It needs Node.js {DETAILS.vite.node}. Open the address Vite prints.
        For another framework, change <C>vite</C> in the first line to <C>next</C>,{' '}
        <C>tanstack-start</C> or <C>react-router</C>.
      </P>
      <Table
        head={['Framework', 'Tested with', 'Needs Node.js', 'Example folder']}
        rows={FRAMEWORKS.map((framework) => [
          framework.guide ? (
            <Link key="name" to="/docs/$slug" params={{ slug: framework.guide }} className={LINK}>
              {framework.name}
            </Link>
          ) : (
            <A key="name" href={`#${framework.id}`}>
              {framework.name}
            </A>
          ),
          DETAILS[framework.id].versions,
          DETAILS[framework.id].node,
          <A key="folder" href={`${REPO}/tree/main/examples/${framework.folder}`}>
            <C>examples/{framework.folder}</C>
          </A>,
        ])}
      />
      <P>Your copy of an example installs the published tileloom from npm.</P>

      <H2 id="supported">What “tested” means here</H2>
      <P>
        On every push to <C>main</C> and every pull request, CI copies each example out of the
        repository, installs the tileloom packages built from that commit in place of the published
        ones, and runs <C>npm run build</C> and <C>npm start</C> on Node.js 26. Then it drives the
        built app in Chromium: the tiles load, a filter changes them, a sale is logged, the
        dashboard is renamed and saved, and a viewer is refused. For Next.js and TanStack Start it
        also loads the page with JavaScript turned off and checks that the numbers are already in
        the HTML. The development server you start with <C>npm run dev</C> isn’t part of that test.
        A framework is added to the table once its example passes. The versions in the table are
        read from the examples’ <C>package.json</C> files when this site is built.
      </P>

      <H2 id="the-dashboard">The dashboard they all run</H2>
      <P>
        Every example shows this dashboard for a made-up coffee-shop chain. Below it runs in your
        browser, from the same files each example keeps in its <C>shared/</C> folder. One thing
        differs: in an example the numbers are worked out on the server and the page fetches them.
        This page has no server, so they are worked out here.
      </P>
      <Demo label="Live demo: the example dashboard">
        <div className={EXAMPLE_DEMO_STYLE}>
          <ExampleDashboard />
        </div>
      </Demo>
      <Steps>
        <li>
          <strong>Change Category or Period.</strong> Every tile that shows data asks for it again
          with the new values. In an example, that is a request to the server.
        </li>
        <li>
          <strong>Log a sale.</strong> Pick a product in the form tile and press{' '}
          <strong>Log a sale</strong>. Revenue, Items sold per day and Top products load again. The
          sale lands on 30 November 2026, the last day of the sample data.
        </li>
        <li>
          <strong>Press Edit, move a tile, press Save.</strong> Drag a tile by the six-dot handle in
          its header, or focus the handle and use the arrow keys. An example writes the dashboard to
          a JSON file on its server, so the layout is still there after a restart; logged sales are
          kept in memory and are not. Here both are kept in memory and are gone when you reload.
        </li>
        <li>
          <strong>Switch to Demo Viewer.</strong> The Edit button is gone and the form says the
          account can’t use it. In an example you choose the user when you start the server, and the
          server refuses a save or a sale from the viewer even when the request is sent by hand.
        </li>
      </Steps>

      <H2 id="run-an-example">Run an example</H2>
      <P>
        Each command block copies one example into a new <C>my-dashboard</C> folder, installs it
        from npm and starts it. Nothing else is needed: there is no database and no sign-in to set
        up. The Next.js, TanStack Start and React Router examples all use port 3000, so stop one
        before you start another, or start the second one on another port with{' '}
        <C>npm run dev -- --port 3001</C>. To try a second example, run its block from outside the
        first <C>my-dashboard</C> folder and change <C>my-dashboard</C> to another name in the first
        two lines.
      </P>
      {FRAMEWORKS.map((framework) => {
        const details = DETAILS[framework.id];
        return (
          <section
            key={framework.id}
            aria-labelledby={framework.id}
            className="flex flex-col gap-3"
          >
            <H3 id={framework.id}>{framework.name}</H3>
            <Code code={run(framework.folder)} label="terminal" />
            <P>
              Needs Node.js {details.node}. Open {details.address}.{' '}
              {details.note && <>{details.note} </>}
              {framework.guide ? (
                <>
                  The{' '}
                  <Link to="/docs/$slug" params={{ slug: framework.guide }} className={LINK}>
                    {framework.name} guide
                  </Link>{' '}
                  goes through it file by file and adds tileloom to a new app.
                </>
              ) : (
                <>
                  The example’s{' '}
                  <A href={`${REPO}/tree/main/examples/${framework.folder}#readme`}>README</A> goes
                  through it file by file.
                </>
              )}
            </P>
          </section>
        );
      })}
      <P>
        Once one is running, try the same four things as in the demo above. For the last one, stop
        the server and start it as the viewer:
      </P>
      <Code code={VIEWER} label="terminal" />
      <P>
        On Windows, set the variable first: <C>$env:DEMO_USER = 'viewer'</C> in PowerShell, or{' '}
        <C>set DEMO_USER=viewer</C> in Command Prompt, then <C>npm run dev</C>. The variable stays
        set until you close that terminal.
      </P>
      <P>
        In the Next.js and TanStack Start examples, also open the page’s source (View Source).
        Revenue and Top products are already in the HTML, and the browser’s Network tab shows no
        request to <C>/api/stores/</C> on the first load. In the Vite and React Router examples the
        tiles show Loading first and fetch their data from the browser.
      </P>

      <H2 id="what-differs">What differs between them</H2>
      <P>
        The dashboard, the data and the checks are the same files in every example. What changes is
        where the framework puts the three things your app does for tileloom: load the saved
        dashboard, answer the tiles’ data requests, and save.
      </P>
      <Table
        head={[
          'Framework',
          'The saved dashboard is loaded by',
          'Tiles get data from',
          'Save goes through',
        ]}
        rows={FRAMEWORKS.map((framework) => [
          framework.name,
          DETAILS[framework.id].loads,
          DETAILS[framework.id].reads,
          framework.id === 'vite' ? (
            <C key="saves">{DETAILS.vite.saves}</C>
          ) : (
            DETAILS[framework.id].saves
          ),
        ])}
      />
      <P>In all four:</P>
      <ul className={LIST}>
        <li>
          Data sources, actions and <C>onSave</C> are functions you write, and they run in the
          browser (apart from the server data sources described below). tileloom never makes a
          request itself, so which server they call is up to you.
        </li>
        <li>
          The server checks a dashboard with <C>loadDashboard</C> before it saves it and again when
          it reads it back.
        </li>
        <li>
          The signed-in user decides the <C>context</C>, whether Edit is offered, and which actions
          are registered. The server checks each of those again on every request.
        </li>
      </ul>
      <H2 id="first-load">Data in the first response</H2>
      <P>
        Vite renders in the browser only. The other three render the page on the server first. With
        React Router the tiles show Loading in that first HTML and fetch their data in the browser.
      </P>
      <P>
        Next.js and TanStack Start also fetch the tiles’ data on the server, so Revenue and Top
        products arrive in the first HTML with their numbers, and so does the table of numbers
        behind Items sold per day, which only screen readers see. The chart itself is drawn, and the
        form tile stops showing Loading, when the page’s scripts run. Each has a second set of data
        sources in <C>server/data-sources.ts</C> (the{' '}
        <A href={`${REPO}/blob/main/examples/next/server/data-sources.ts`}>Next.js copy</A> and the{' '}
        <A href={`${REPO}/blob/main/examples/tanstack-start/server/data-sources.ts`}>
          TanStack Start copy
        </A>
        , the same file), with the same ids as the browser’s, that call the server’s own functions
        instead of making a request. <C>dashboardQueries</C> from <C>@tileloom/core/queries</C>{' '}
        lists the queries the dashboard will make, the server runs them, and the results go to the
        browser with the page. A query that fails on the server is left out, and that tile loads in
        the browser instead. After the first load, the tiles fetch in the browser, as in the other
        two examples. The root{' '}
        <A href={`${REPO}#fetching-data-on-the-server`}>README’s “Fetching data on the server”</A>{' '}
        shows the same steps for any framework.
      </P>

      <H2 id="other-frameworks">If your framework isn’t listed</H2>
      <P>
        A framework that isn’t in the table isn’t known to be broken. It has no example that CI
        runs, so nothing here promises it works. What tileloom needs:
      </P>
      <ul className={LIST}>
        <li>
          React {peer}, with <C>react-dom</C>.
        </li>
        <li>
          Its stylesheet, imported once: <C>import '@tileloom/react/styles.css'</C>.
        </li>
        <li>
          A client component to hold <C>{'<Dashboard>'}</C> and the functions you pass it. The files
          you import from <C>@tileloom/react</C> and <C>@tileloom/widgets</C> start with{' '}
          <C>'use client'</C>, so a framework with server components can import them from one.
        </li>
      </ul>
      <P>To try it in an app you already have, install the packages:</P>
      <Code code={INSTALL} label="terminal" />
      <P>
        Then paste the one-file dashboard from{' '}
        <A href={`${BASE}docs/try-it#the-code`}>Try it now</A> into a component. In a framework with
        server components, put <C>'use client'</C> on the first line of that file. If it doesn’t
        work in your framework, <A href={`${REPO}/issues`}>open an issue</A> and say which one.
      </P>

      <Next>
        <NextDoc slug="vite">
          Run the Vite example, then add a dashboard to a new Vite app step by step.
        </NextDoc>
        <NextDoc slug="try-it">
          The smallest dashboard, in one file, to edit on the page or paste into your own app.
        </NextDoc>
        <NextLink href={`${REPO}/tree/main/examples#readme`} title="The examples on GitHub">
          Every example’s source, and the contract each one keeps so CI can test it.
        </NextLink>
      </Next>
    </DocPage>
  );
}
