# WIP: Host input components, follow-ups

Status: done, merged to main as 559fdc9; delete this branch.
Review rounds used: 0 of 3.

## Design spec

### Part 1: source comments

Files: packages/react/src/HostFilter.tsx (~18-24), packages/react/src/wizard/HostField.tsx (14-16) and the JSDoc above HostField (~128).
Build facts: initial load = index.js + chunks it imports statically; one shared lazy chunk (FieldInput) imported only by AddWidgetDialog-_, FormTile-_, EditFiltersDialog-_; HostField-_.js imports only react; HostFilter-_.js imports react and import()s HostField; index.js import()s HostFilter.
Comments must say: the bundler puts code more than one built file needs into a chunk-_; if index.js reaches it, it is in the initial load every dashboard downloads (decision 168); if only lazy files reach it, only dashboards loading one of them download it and the "shared lazy chunks" entry counts it; either way importing a tileloom module changes chunk boundaries and budgets, which is why isDev and the value lookup are repeated and the built-in input / HostField arrive as a prop or via import(). In HostFilter.tsx: every dashboard with inputComponents and a filter bar downloads HostFilter-*.js, so sharing with another lazy file would add a download to view-only dashboards. Keep wording close to tests/build-output.test.ts 446-476. Don't touch dashboard-context.ts:26. Check size-limit after.

### Part 2: dialogs.slow-inputs.test.tsx

Cause: the EditFiltersDialog card pin (useState(() => field), ~283) catches FieldInput before the wizard chunk arrives, so Field.tsx's pin is never exercised; and the test never re-renders after the host frame arrives.
Change 1 (required): let the wizard chunk settle (await act(() => vi.dynamicImportSettled())) before clicking Edit filters; type, release HostField, type again; assert same Label element, no data-host, focus kept, value has both keystrokes; keep the "next opening uses host input" part. Must fail without the Field.tsx pin.
Change 2 (recommended): second test holding back the wizard chunk (vi.doMock of './AddWidgetDialog' behind a gate, like Dashboard.wizard-chunk.test.tsx); open Edit filters, type, release, type again; same assertions. Must fail without the EditFiltersDialog pin. Own file, or resetModules + doMock per test.

### Part 3: shuffle-safe load tests

HostFilter.load.test.tsx and wizard/HostField.load.test.tsx: in beforeEach vi.resetModules(), reset counters, register counting mocks with vi.doMock (not hoisted vi.mock); import Dashboard per test with await import(); in HostField.load also import formWidget per test; widget-type and test/host-inputs can stay static; show() becomes async; drop "In this order" comments, exact counts per test. Proof: pass with --sequence.shuffle --sequence.seed for >=10 seeds incl 2,3,8,9; still fail when warm() ignores missing map / when !wanted is dropped in HostFilter.

### Acceptance

1. Comments distinguish initial-load chunk vs shared lazy chunk, cite 168 with 158.
2. Removing Field.tsx pin fails slow-inputs test. 3. Removing EditFiltersDialog pin fails a slow test.
3. Shuffled load tests pass for >=10 seeds. 5. pnpm verify passes; no budget/threshold change (root vitest needs core built).
4. No public API change, no changeset. Tick ROADMAP item. Optional short note under decision 191.

### Left out

Shuffle in CI; shared held-back-chunk helper; any change to pins/lazy loading/budgets; UI.
