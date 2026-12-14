import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { A, C, Code, Demo, DocPage, H2, LINK, Next, NextDoc, P, Steps, Table } from '../components';
import { REPO } from '../registry';
import { EXAMPLE_DEMO_STYLE } from '../examples/frameworks/demo-style';
import ExampleDashboard from '../examples/frameworks/ExampleDashboard';
import vitePackage from '../../../../../examples/vite/package.json';

const RUN = `npx degit tebinraouf/tileloom/examples/vite my-dashboard
cd my-dashboard
npm install
npm run dev`;

const LIST = 'flex max-w-prose list-disc flex-col gap-2 pl-6';

/** A link to another docs page, in running text. */
function Doc({ slug, hash, children }: { slug: string; hash?: string; children: ReactNode }) {
  return (
    <Link to="/docs/$slug" params={{ slug }} hash={hash} className={LINK}>
      {children}
    </Link>
  );
}

export default function IsItForYouPage() {
  return (
    <DocPage
      slug="is-it-for-you"
      lead={
        <p className="max-w-prose">
          tileloom puts a dashboard inside your React app that your users can change: they add
          tiles, pick the data each one shows, move them around and save. The data comes from
          functions you write. Below is one running, with three things to try under it.
        </p>
      }
    >
      <Demo label="Live demo: a dashboard your users can edit">
        <div className={EXAMPLE_DEMO_STYLE}>
          <ExampleDashboard />
        </div>
      </Demo>
      <Steps>
        <li>
          <strong>Change Category.</strong> Every tile that shows sales asks its data source again.
          The data source is a function in the app’s code, not in tileloom.
        </li>
        <li>
          <strong>Press Edit, then Add widget.</strong> This is what your users get: they pick one
          of the widget types your app registered, then one of your data sources, then its settings.
          Press Cancel in the dialog, then Save in the toolbar. This demo keeps what you save in
          memory until you reload the page.
        </li>
        <li>
          <strong>Switch to Demo Viewer.</strong> Edit is gone and the form tile says this account
          can’t use it. Your app decides who may edit and which actions each user gets.
        </li>
      </Steps>

      <H2 id="fits">It fits when</H2>
      <ul className={LIST}>
        <li>
          Your product is a React app, and you want your customers or your team to build their own
          view of their data inside it, without leaving it.
        </li>
        <li>
          Your app already has an API. A data source is a function that calls it and returns a
          number, a series or a table, so REST, GraphQL or an in-memory array all work the same way.
        </li>
        <li>
          One saved dashboard should work for every customer. A tile reads values like the customer
          id from your page’s <C>context</C>, so the saved JSON names no customer. (In the wizard,
          choose the page’s value under “Where … comes from”; it starts on a fixed value for now.)
        </li>
        <li>
          You want to keep dashboards where you keep everything else. A dashboard is plain JSON with
          a version number, handed to your <C>onSave</C>. Older JSON is upgraded when it’s loaded.
        </li>
        <li>
          The dashboard should look like the rest of your app. It has no theme of its own: it takes
          your page’s colors, font and light or dark mode, and you can adjust it with <C>--tl-*</C>{' '}
          CSS variables or reuse your shadcn/ui tokens.
        </li>
        <li>
          Viewers sometimes need to change data, not only read it: a form tile runs an action you
          define, and the tiles that show that data reload.
        </li>
      </ul>

      <H2 id="something-else">Something else fits better when</H2>
      <Table
        head={['You want', 'Look at', 'Why not tileloom']}
        rows={[
          [
            'Users only drag and resize a fixed set of your own components',
            <>
              A grid library such as{' '}
              <A href="https://github.com/react-grid-layout/react-grid-layout">react-grid-layout</A>
            </>,
            'tileloom uses react-grid-layout to move and resize tiles. If you don’t need a widget picker, data loading or a saved format, the grid alone is less to learn and less to download.',
          ],
          [
            'Analysts to explore a database or warehouse with a query builder or SQL, and show the results in your app',
            'An embedded BI tool, such as Metabase or Apache Superset',
            'tileloom has no query editor and doesn’t connect to databases. Users can only pick from the data sources your code registers.',
          ],
          [
            'An internal admin app for your team, assembled mostly in a visual editor',
            'An internal-tool builder, such as Retool or Appsmith',
            'tileloom is a library inside an app you write and host. It has no hosted editor, no database connectors and no pages or navigation.',
          ],
          [
            'A dashboard in an app that isn’t React',
            'A dashboard or charting library for your framework, or an embedded BI tool',
            'tileloom’s components are React components.',
          ],
          [
            'A chart type tileloom doesn’t have yet (pie, area, scatter)',
            <>
              A charting library, or a <A href={`${REPO}/blob/main/ROADMAP.md`}>roadmap</A> item
            </>,
            '@tileloom/widgets has a KPI card, line and bar charts, a table and a list, and @tileloom/react adds a form tile. You can write your own widget type, but then you draw the chart.',
          ],
        ]}
      />

      <H2 id="does-not-do">What tileloom does not do</H2>
      <ul className={LIST}>
        <li>
          <strong>It never fetches or stores anything itself.</strong> It makes no network request
          and writes nothing to storage. Your data sources load the data, and your <C>onSave</C>{' '}
          decides where a dashboard goes.
        </li>
        <li>
          <strong>It has no users or permissions.</strong> You tell it whether the current user may
          edit (<C>canEdit</C>) and which actions they may run. Check the same rules on your server.
        </li>
        <li>
          <strong>It doesn’t filter by clicking a chart.</strong> Filters are a bar above the tiles.
          Clicking a bar to filter other tiles is on the roadmap’s “Later” list, as is exporting a
          dashboard as an image or PDF.
        </li>
        <li>
          <strong>It isn’t at 1.0.</strong> A minor version can change the API, and the changelog
          says how to move your code. To choose when that happens, ask for a range like{' '}
          <C>^0.10.0</C>; the examples’ <C>package.json</C> files accept any 0.x version. Saved
          dashboards always load in newer versions. The{' '}
          <A href={`${REPO}#stability`}>stability policy</A> says what 1.0 waits for.
        </li>
      </ul>

      <H2 id="cost">What it adds to your app</H2>
      <ul className={LIST}>
        <li>
          Three packages to install: <C>@tileloom/react</C>, <C>@tileloom/widgets</C> and <C>zod</C>
          , which your data sources use to describe their params. Apart from each other, their only
          peer dependencies are <C>react</C> and <C>react-dom</C>, version 18.2 or 19.{' '}
          <C>@tileloom/react</C> brings <C>@tileloom/core</C> with it. MIT licensed.
        </li>
        <li>
          Download size, measured in a new Vite app. A dashboard with one KPI tile builds to about
          163 kB of JavaScript gzipped, React included. A line or bar chart adds about 176 kB for
          its drawing library, ECharts. In 0.10.0 that is part of the same file. From the next
          release it is a file of its own, downloaded when the first chart draws. The README’s{' '}
          <A href={`${REPO}#what-your-app-downloads`}>What your app downloads</A> lists what each
          file holds. The wizard and the other editing dialogs are separate files, downloaded the
          first time someone opens one. The{' '}
          <Doc slug="vite" hash="chunk-size">
            Vite guide
          </Doc>{' '}
          shows how to keep the dashboard’s code off pages that don’t show one.
        </li>
        <li>
          Your framework. Vite, Next.js, TanStack Start and React Router each have an example app
          that CI builds and tests in a browser on every change. The{' '}
          <Doc slug="frameworks">Frameworks page</Doc> lists the versions.
        </li>
      </ul>

      <H2 id="try-the-example">Run the full example in two minutes</H2>
      <P>
        If it still looks like a fit, run this dashboard on your machine. The command copies the
        Vite example, with a small server, a signed-in user and a saved layout. It installs tileloom
        from npm and needs Node.js {vitePackage.engines.node.replace('>=', '')} or newer.
      </P>
      <Code code={RUN} label="terminal" />
      <P>
        Open the address Vite prints. To add a dashboard to an app you already have, start with the
        one-file dashboard on <Doc slug="try-it">Try it now</Doc>.
      </P>

      <Next>
        <NextDoc slug="try-it">
          The smallest dashboard in one file: edit it on the page, then paste it into your app.
        </NextDoc>
        <NextDoc slug="frameworks">
          Which frameworks have a tested example, and the command that runs each one.
        </NextDoc>
      </Next>
    </DocPage>
  );
}
