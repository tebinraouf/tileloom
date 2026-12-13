# WIP: Host input components, test gaps found in review

Roadmap item: "Host input components, test gaps found in review: the wizard test for a slow
download doesn't fail if a field is swapped after it rendered (query the input again and check it
is the same element and still has focus); no wizard test for a failed download; the own-property
check on the misnamed-key message is untested; and a comment in `tests/build-output.test.ts` says
every dashboard downloads each `chunk-*` file, which is not true of the one the wizard and the
form tile share"

Status: DONE. Merged to main as 4c545a2. Delete this branch; do not continue it.

Coordinator decision: keep optional part (b) of gap 2 and add the sentence to decision 158.

## Design spec

### Developer problem

Three guarantees from decisions 158 and 159 have no test that would catch a regression:

1. A wizard field keeps the input it first showed.
2. The wizard survives a failed `HostField` download.
3. The misnamed-key warning ignores inherited names.

Also, a test title in `tests/build-output.test.ts` still says every dashboard loads all the
`chunk-*` files, which decision 168 made untrue.

### Failed download today (intended, no behaviour change)

The wizard opens and works with built-in inputs for every field; no user-facing message, no
alert, no tileloom console message (only the browser's own resource error). Focus goes to the
step heading as usual. The next time the wizard opens it requests the file again (unlike the
form tile, which does not retry until reload). Matches decisions 158 and 191.

### Gap 1: the slow-download test can't catch a swapped field

File: `packages/react/src/wizard/AddWidgetDialog.slow-inputs.test.tsx`. Strengthen the existing
test. Today it re-queries straight after `chunk.arrive()`, before anything re-renders `Field`, and
`toHaveValue('ab')` passes on a detached old input. Mutation that passes today: in
`wizard/Field.tsx` replace `const [Host] = useState(() => HostField);` with
`const Host = HostField;`.

After `await user.type(store, 'b');` replace `expect(store).toHaveValue('ab')` with:

```ts
// Typing re-renders the field, so a swap would show here.
const after = within(dialog).getByRole('textbox', { name: 'Store' });
expect(after).toBe(store);
expect(after).not.toHaveAttribute('data-host');
expect(document.activeElement).toBe(store);
expect(after).toHaveValue('ab');
```

Keep the existing checks right after the chunk arrives and the step-3 check that `prefix` has
`data-host="text"`. With the mutation it must fail at `expect(after).toBe(store)`.

### Gap 2: no wizard test for a failed download

New file `packages/react/src/wizard/AddWidgetDialog.offline-inputs.test.tsx`, shaped after
`form/FormTile.offline-inputs.test.tsx`. Same `revenue` source, `kpi` widget, `empty` dashboard
as the slow test. Render `<Dashboard defaultMode="edit" onChange={onChange}
inputComponents={{ text: TextInput }}>` with:

```ts
const net = vi.hoisted(() => ({ online: false }));
vi.mock('./HostField', async (original) => {
  if (!net.online) throw new Error('Failed to fetch dynamically imported module');
  return original();
});
```

Spy on `console.error` without silencing it.

Test (a) "keeps the built-in inputs, working, when the host-input chunk can't be downloaded":

1. Click "Add widget"; find the dialog named "Add a widget".
2. `await act(() => vi.dynamicImportSettled())`.
3. Choose "KPI", click "Next". Textbox "Store" has no `data-host`.
4. Click "Next" with Store empty. Store has accessible description "Required";
   `document.activeElement` is the "Next" button (decision 157).
5. `user.type(store, 'a')`; `document.activeElement` is `store`.
6. Click "Next". Textboxes "Title" and "prefix" have no `data-host`.
7. Type "Store A" in Title, click "Add". No dialog remains;
   `onChange.mock.lastCall[0].widgets[0]` matches
   `{ title: 'Store A', queries: [{ params: { storeId: 'a' } }] }`.
8. No `console.error` call whose first argument starts with `tileloom:`.
9. `screen.queryByRole('alert')` is null.

Part (b) "the next opening tries again": set `net.online = true`, open the wizard again, walk to
step 2; textbox "Store" has `data-host="text"`. Add to decision 158 in docs/decisions.md: "The
wizard asks for the file again the next time it opens."

Mutations that must make it fail: removing the `() => {}` rejection handler from `warm()` in
`wizard/Field.tsx` (unhandled rejection); a handler that sets `HostField` to a placeholder; any
`tileloom:` log or alert on failure; latching the failure (part b).

### Gap 3: the own-property check behind the misnamed-key message

File `packages/react/src/wizard/HostField.test.tsx`, same describe block as "says which keys are
not components or look misnamed, once per object", after "says nothing about a key set to
undefined":

```ts
it('says nothing about a key named after something every object inherits', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  // A computed key, so __proto__ is an own key and not the object's prototype.
  const map = {
    text: TextInput, constructor: TextInput, toString: TextInput,
    hasOwnProperty: TextInput, valueOf: TextInput, ['__proto__']: TextInput,
    checkbox: Switch,
  } as unknown as InputComponents;
  expect(Object.keys(map)).toContain('__proto__');
  render(<Held field={text} as={TextInput} map={map} />);
  expect(error.mock.calls.map(([m]) => m)).toEqual([
    'tileloom: inputComponents has a "checkbox" key, but no field type has that name. Field types are text, number, boolean and select. Did you mean "boolean"?',
  ]);
});
```

(`checkbox` is a positive control.) Mutation: `Object.hasOwn(MISNAMED, name)` to
`name in MISNAMED` in `HostField.tsx` must make it fail.

### Gap 4: wording in `tests/build-output.test.ts` (around lines 446-449)

Replace the comment and test title with:

```ts
  // `chunk-*` files hold code that more than one built file needs. A view-only dashboard
  // downloads only the ones `index.js` imports statically: the initial load. The chunk with
  // `FieldInput` is downloaded only by the wizard, the form tile and Edit filters, and the
  // shared lazy chunks entry counts it (decision 168). Code that only the wizard or only the
  // form tile calls lives in their own files (decision 158), so it costs neither budget.
  it('keeps code with one caller out of the shared chunk-* files', () => {
```

Assertions unchanged.

### Changeset

None (tests and comments only; direct commit to main).

### Left out

- Any behaviour or copy change on a failed download.
- `dialogs.slow-inputs.test.tsx` (Edit filters): same pattern, but the Field.tsx mutation doesn't
  make it fail; needs its own investigation.
- Source comments in `HostFilter.tsx:19-20` and `wizard/HostField.tsx:15` that say a split-off
  chunk is loaded by every dashboard: candidate one-line follow-up for the roadmap.

## Review round 1: CHANGES REQUIRED

1. Blocking: `packages/react/src/wizard/AddWidgetDialog.offline-inputs.test.tsx` lines 83-104,
   test "the next opening tries again" depends on test (a) running first (Field.tsx caches the
   module-level `HostField`). Run alone it passes even with the latching mutation; with
   `--sequence.shuffle --sequence.seed=3` test (a) fails. Fix: fold part (b) into the end of
   test (a) (after "Add", set `net.online = true`, reopen the wizard, walk to step 2, expect
   Store `data-host="text"`), or move (b) to its own file that first fails offline, then goes
   online and reopens. Reset `net.online` in `afterEach` if the flag stays shared.

Non-blocking: line 84 title reads oddly as a top-level title if (b) stays separate; line 35
module-level `console.error` spy never restored (fine).

Everything else (mutations 1-3, spec coverage, security, pnpm verify) passed.

Note for later: under `--sequence.shuffle` (seeds 3, 9) two tests in `packages/react/src/wizard/HostField.load.test.tsx` fail on main too; pre-existing, not part of this item.
