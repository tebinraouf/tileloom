'use client';

// Shown when app/page.tsx throws: the dashboard file can't be read, or DEMO_USER isn't a user
// this example has. In production Next.js hides the error's message from the browser, so the
// page points at the terminal. `retry` asks the server for the page again.
export default function LoadError({ retry }: { retry: () => void }) {
  return (
    <main>
      <header>
        <h1>Coffee shop example</h1>
      </header>
      <p role="alert" className="notice">
        Couldn&apos;t load the dashboard. The terminal running the example says why.{' '}
        <button type="button" onClick={() => retry()}>
          Try again
        </button>
      </p>
    </main>
  );
}
