# WIP: the examples' api.ts treats a 2xx answer that isn't JSON as a failure

Roadmap item (Next): "`examples/vite` under `vite preview` says "This dashboard couldn't be loaded.
version: A dashboard must be a JSON object." where it should say its server isn't running."

## Status

Status: done, merged to main as 570c7fc; delete this branch.

- 2026-12-15 03:xx UTC: design spec written (below).
- Engineer round 1 done. Deviations: console error matched on first line plus stack lines; 204 test checks body === null instead of bodyUsed; decision 202 in a new section at the end of docs/decisions.md; test imports api.ts directly. Only the vite smoke was run.
- Review rounds used: 0 of 3.

## Design spec

### The problem

`vite preview` (and static hosts) answer every `GET /api/*` with `index.html`: 200, `text/html`.
A `PUT` gets 404 with an empty body. `src/api.ts` reads with `response.json().catch(() => undefined)`
and returns `undefined` for a 2xx, so `<Dashboard dashboard={undefined}>` renders tileloom's
`labels.invalidDashboard` alert. The example's own "Is the example's server running?" notice
(App.tsx, `state.status === 'failed'`) is never reached. Also: a data source answered with 200
HTML shows a crash text in the tile ("Cannot destructure property 'total'..."), and "Log a sale"
answered with 200 HTML reports success though nothing was logged.

Cases today: server running OK; connection refused -> example notice (OK); dev proxy 502 empty
-> example notice (OK); 200 HTML -> wrong; JSON 500 -> example notice (OK); GET 204 -> invalid
dashboard alert (acceptable, no server sends it).

### The change (page files only, no server change)

1. `src/api.ts`. Same bytes into `examples/next/client/api.ts`, `examples/react-router/client/api.ts`
   and `examples/tanstack-start/client/api.ts` (all four identical today; decision 123 wants them
   identical).
   - Read the body once with `await response.text()` (keeps decision 110: every body read to its end, 204 included).
   - Status outside 2xx: throw `new ApiError(status, parsedOrUndefined)`; parsed = `JSON.parse(text)` or `undefined` when that fails. Unchanged in effect.
   - Status 204: return `undefined` (`PUT /api/dashboard` relies on it).
   - Otherwise `JSON.parse(text)`; if it throws, throw `new ApiError(status, undefined, message)` with
     message `The server answered ${status} with ${what}, not JSON.` where `what` is `nothing` when
     `text === ''`, else the media type of `Content-Type` without parameters (e.g. `text/html`), else
     `no content type`. Example: "The server answered 200 with text/html, not JSON."
   - Decide by parsing, not by Content-Type; the header only goes into the message.
   - Keep the comment "JSON.parse only: what the server sends is data." Add one line: `vite preview`
     and static hosts answer unknown paths with `index.html`, so a 2xx that isn't JSON is an error.
   - `ApiError` constructor becomes `(status: number, body: unknown, message = \`The server answered ${status}.\`)`.
Doc comment: "A response the page can't use: a status outside 200 to 299, or a 2xx answer that
isn't JSON. `body`is the server's JSON answer when it sent one." Nothing else exported or renamed.`actions.ts`and`data-sources.ts`unchanged (a non-JSON 200 on an action is rethrown and the form
shows tileloom's`actionFailed`).
2. `examples/vite/src/App.tsx`, `failed` state only.
   - In the rejection handler, if the signal isn't aborted, `console.error(error)`.
   - Notice keeps its markup (`<p role="alert" className="notice">`, `<code>`, Try again button). Copy:
     "Couldn't load the dashboard. Is the example's server running? Start it with `npm run dev`, or
     `npm start` after a build. `vite preview` serves only the page, not the server. [Try again]"
3. `examples/vite/README.md`, "Run it", after the `npm start` paragraph:
   "`vite preview` serves the built page without the server, so the page says the server isn't running. Use `npm start`."
4. Tick the roadmap item. Decision note under "The Vite example": the `ApiError` widening and the
   equality check below (reverses decision 123's "nothing checks this").

### Accessibility, widths, RTL

Existing `role="alert"` stays, inserted with its content; focus not moved. One extra sentence of
inline text; already wraps at 360px and in RTL; no style change.

### Public API

No tileloom package changes. Only the example's `ApiError` gets an optional third constructor arg.
No changeset (examples only).

### Tests

- New `tests/examples-api.test.ts` (root vitest `build` project, Node env):
  - the four `api.ts` copies are byte-identical;
  - import `examples/vite/src/api.ts` (variable-import pattern from `tests/smoke-encoding.test.ts`
    if type-checking objects), stub `globalThis.fetch` with real `Response`s: 200 text/html page ->
    ApiError, status 200, body undefined, message exactly "The server answered 200 with text/html, not JSON.";
    200 empty -> "...200 with nothing, not JSON."; 200 JSON resolves; 201 `{ok:true}` resolves; 204 ->
    undefined; 422 JSON -> ApiError with that body; 502 text/plain empty -> ApiError 502 body undefined;
    rejected fetch (TypeError) passes through; `response.bodyUsed` true in every case.
- Smoke (`scripts/examples/smoke.mjs`), new step in the manager pass: "an HTML answer from /api/ says
  the server isn't running". Only if the page itself requested `GET /api/dashboard` during the pass
  (today only vite; no example name in code). `page.route('**/api/{session,dashboard}', ...)` answers
  200 with the HTML of `server.url`, reload, wait for `getByRole('alert')` with "Is the example's
  server running?", assert no alert with "This dashboard couldn't be loaded.", take exactly the
  expected `console error: ApiError: The server answered 200 with text/html, not JSON.` out of
  `problems` so any other problem still fails, unroute, wait for `quiet` before next navigation.
- Not added: a real `vite preview` run in test.mjs.

### Left out on purpose

Shape checks of 2xx JSON; a separate NotJsonError class; making `vite preview` serve the API
(blurs decision 107); any change to tileloom's `invalidDashboard` text, any server change, the
GET-204 case; copy changes in the other examples' READMEs.
