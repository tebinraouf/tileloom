# WIP: examples/vite "Try again" keeps focus

Roadmap item: In `examples/vite`, pressing "Try again" on the "Is the example's server running?"
notice unmounts the button while it retries, so focus falls to the page.

## Status

Status: done, merged to main as 3b833b9; delete this branch.

- Design spec written (below).
- Engineer round 1 done. Deviations: smoke holds both /api/session and /api/dashboard answers (they are fetched together); aria-disabled={loading || undefined} so the attribute is removed, not "false". Decision 203.
- Review round 1: PASS (nits: smoke h1-focus poll, clearer failure message, roadmap wording; wording fixed, smoke nits added to ROADMAP).
- Review rounds used: 1 of 3.

## Design spec

### Observed (Playwright, vite preview, no API server)

- The notice is `<p role="alert" class="notice">` with the Try again button inside it, so screen readers read "Try again" as part of the alert.
- Tab + Enter: focus goes to `body` (focusout with no relatedTarget). During the retry only the heading and `status "Loading the dashboard…"` exist.
- Retry fails again: the alert is announced again, focus stays on `body`.
- Retry succeeds: focus on `body`.
- 320px and dir=rtl: no sideways scroll, but in RTL the inline button lands mid-sentence through bidi reordering.
- One `console.error: ApiError: The server answered 200 with text/html, not JSON.` per failure (decision 202).

### Other examples (out of scope; new roadmap item)

- tanstack-start: `router.invalidate()` shows pendingComponent in place of errorComponent, so focus goes to body (after failure and after success).
- next: `retry()` remounts the error component; focus to body in both outcomes.
- react-router: focus stays on the button, but a second failure is silent; on success focus goes to body.
  New ROADMAP item to add: "Next, TanStack Start: Try again on the load error loses focus to body (the error component remounts or the pending component replaces it); React Router: a repeat failure is silent; all three drop focus to body on success."

### User problem

A keyboard or screen-reader user presses Try again; the button disappears, focus falls to body; if the server still isn't up they must find the button again. After a successful retry focus is nowhere. Developers copy this pattern.

### Flow

1. First failure (unchanged): alert notice, button below it (no longer inside it). Nothing takes focus on page load.
2. Pressing Try again (mouse, Enter, Space via one onClick): notice text replaced by the existing `role="status"` "Loading the dashboard…"; the button stays mounted at the same tree position, focused if it was, with `aria-disabled="true"`; further presses ignored.
3. Retrying: "Loading the dashboard…" above the button; polite status announced.
4. Retry fails again: the alert paragraph is mounted again (announced once, assertive); `aria-disabled` removed; focus never moved, Enter retries at once.
5. Retry succeeds: notice and button go, dashboard renders. If focus is then on `<body>`, move it to the page's `<h1>` (`tabIndex={-1}`, `focus({ preventScroll: true })`). Never on first load (StrictMode too), never if the user moved focus elsewhere. Same rule as tileloom's toolbar.

### States

- Default/hover/focus: native button, host-styled; no CSS added, no theme.
- Retrying: `aria-disabled="true"` (NOT the `disabled` attribute, which drops focus). Presses ignored.
- Error: alert mounted again each failure. Success: notice gone, focus on h1 (only if on body).

### Accessible names and announcements

- Button name "Try again" in every state. Button moves out of the role="alert" paragraph (alert holds only the message; fixes RTL ordering).
- No aria-describedby, no aria-busy (could silence the failure alert).
- One announcement per event: status (polite) on retry, alert (assertive) on failure, heading focus on success.

### Copy (all unchanged)

- "Try again"; "Loading the dashboard…"; "Couldn't load the dashboard. Is the example's server running? Start it with `npm run dev`, or `npm start` after a build. `vite preview` serves only the page, not the server."

### Narrow and RTL

Button on its own line after the paragraph, at the start edge. No sideways scroll at 320px. The button's vertical position may shift between text and "Loading…" (left alone).

### Files

**examples/vite/src/App.tsx** only (~12 lines, no new state, no dependency):

- import `useRef`; `const heading = useRef<HTMLHeadingElement>(null);` `<h1 ref={heading} tabIndex={-1}>`.
- Retry in progress = `state.status === 'loading' && attempt > 0` (only Try again raises `attempt`). Render sketch:

```tsx
{
  state.status === 'loading' && <p role="status">Loading the dashboard…</p>;
}
{
  state.status === 'failed' && (
    <p role="alert" className="notice">
      Couldn&apos;t load … not the server.
    </p>
  );
}
{
  /* Stays mounted while it retries, so focus stays on it. */
}
{
  (state.status === 'failed' || attempt > 0) && state.status !== 'ready' && (
    <button
      type="button"
      aria-disabled={state.status === 'loading'}
      onClick={() => {
        if (state.status !== 'failed') return;
        setState({ status: 'loading' });
        setAttempt((n) => n + 1);
      }}
    >
      Try again
    </button>
  );
}
```

The button must keep its own child slot in `<main>` so React keeps the same node.

- After a successful retry:

```tsx
useEffect(() => {
  if (state.status === 'ready' && attempt > 0 && document.activeElement === document.body)
    heading.current?.focus({ preventScroll: true });
}, [state.status, attempt]);
```

- Unchanged: api.ts (its four copies must stay identical), shared/, server/, index.css, README.
- ROADMAP.md: tick the item, add the other-examples item above.
- docs/decisions.md: new decision (203) under "The Vite example under `vite preview`": what changed and what was left out.
- No changeset (examples are private).

### Guard: extend `htmlAnswer` in scripts/examples/smoke.mjs

After the notice appears:

1. Hold the routed `/api/session` answer behind a promise so the retrying state is observed deterministically.
2. Focus Try again, press Enter. Assert button is still document.activeElement, has aria-disabled="true", and status reads "Loading the dashboard…".
3. Release the held answer. Wait for the alert again; assert focus still on the button and aria-disabled gone.
4. Splice out two expected ApiError console errors instead of one.
5. unroute, press Enter, wait for Edit, assert activeElement is the h1.
   No unit test (no test runner in the example; decision 104 keeps test code out of copied examples).

### Left out

Fixing next/tanstack-start/react-router (new roadmap item); spinner, "Trying again…" label, aria-busy, min-height; auto retry/polling; copy changes; aria-disabled styling; focus on first load; library focus items (toolbar, tile Refresh).
