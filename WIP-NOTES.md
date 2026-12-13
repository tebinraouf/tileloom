# WIP notes: host input components in the filter bar, Edit filters dialog and settings dialog

Roadmap item (ROADMAP.md, "## Next"): "Host input components in the filter bar, the Edit filters
dialog and the dashboard settings dialog, which keep tileloom's own inputs (decision 160). The
Edit filters chunk has about 40 B of its budget left"

## Status

**DONE. Merged to main as 73526c2 (2026-12-13, review round 3 PASS). Do not continue this item; delete this branch (`git push origin --delete wip/host-inputs-filters`). The delete was refused by the session's git proxy (HTTP 403) on that run.**

- 2026-12-12 09:40 UTC: design spec written (below). Engineer round 1 not started yet.
- 2026-12-13 07:xx UTC: engineer round 1 done (origin/main merged first). Deviations: new HostFilter chunk got a new 2.5 kB size entry (measured 2,471 B; spec proposed 2.25 kB, see decision 188); Edit filters chunk 4,481/4,500 B; focus-leave polling every 250 ms; others in the engineer's report.
- Review round 1 (2026-12-13): CHANGES REQUIRED, 1 blocking + 5 non-blocking (below).
- Engineer round 2 (2026-12-13): all six findings addressed; HostFilter chunk 2,204 B under a 2.25 kB entry. Remaining known gap: the first focus wait in load() is not cancelled on unmount (closing it costs ~18 B initial load); documented in decision 188.
- Review round 2 (2026-12-13): CHANGES REQUIRED, 1 blocking + 3 non-blocking (below). Round-1 findings 1, 2, 4, 5, 6 resolved; 3 partly (accepted).
- Engineer round 3 (2026-12-13): round-2 findings 1, 2, 4 fixed with tests; initial load 13,155 B, HostFilter 2,213 B.
- Review rounds used: 2 of 3.

## Reviewer's open findings

Round 1:

1. Blocking: `.size-limit.mjs` new `HostFilter-*.js` entry is 2.5 kB, above the spec's 2.25 kB
   ceiling (chunk is 2,471 B). Trim the chunk to fit 2.25 kB and set the limit to that. No owner
   sign-off for 2.5 kB exists.
2. `HostFilter.tsx` remembered focus (`focus.current`) is never cleared; clear it on blur when
   focus leaves the wrapper.
3. `HostFilter.tsx` `whenOutside` polling never stops after unmount; stop it on unmount.
4. ROADMAP follow-up for Edit filters should say the chunk has about 19 B left.
5. Decision 188 should explain the 8 B growth of shared lazy chunks.
6. README dropdown sentence should also say an option with no text keeps the built-in dropdown.

Round 2:

1. Blocking: removing `inputComponents` (set to undefined) after the adapter loaded crashes the
   dashboard: `FilterBar.tsx:354` keeps `Host` set, `HostFilter.tsx:103,121` call
   `Object.hasOwn(undefined, key)`. Fix: render `{Host && map ? <Host .../> : fields}` in
   FilterBar (no early return before hooks in HostFilters); add a rerender test expecting
   built-in fields back.
2. Module-level `composing` flag in `HostFilter.tsx:37,185-188` can stick true if a host control
   unmounts or throws mid-composition (Enter ignored, debounce never scheduled). Use
   `event.nativeEvent.isComposing` or reset on blur/unmount; at least comment the risk.
3. First wait in `load()` (`HostFilter.tsx:319-321`) still polls after unmount; accepted as
   documented in decision 188.
4. Optional: a test that fails clearly if FilterBar's field element shape (children count) that
   the adapter's cloneElement relies on changes.

## Design spec

**Verdict on the constraints:** it fits. No existing budget is raised and there is no public API
change. `inputComponents` simply applies in more places.

The designer built a throwaway prototype outside the repo and measured it (471 existing
`packages/react` tests passed against it; checked in Chromium at 1200 px, 360 px and RTL). The
prototype is a feasibility check, not production code: it has lint errors (refs read during
render in the adapter) and lacks the details marked "not in prototype" below.

Two things make it fit, and the engineer must do both:

1. **Initial load:** the filter bar hook costs about 110 B in `index.js`, against 118 B of
   headroom. Room is made by moving the arrow-key mapping and the "moved/resized" announcement of
   keyboard nudging into `keyboard-layout.ts` (wizard chunk). Keyboard nudging already waits for
   that chunk. Measured result: 13,150 B of 13,250.
2. **Edit filters chunk:** it can afford one line. Only its text and number boxes become
   host-drawn; its dropdowns, the Choices box and the two default-date inputs stay built-in
   (section 10).

If the final build doesn't fit, drop scope in this order and report; do not touch a limit: (a)
the Edit filters dialog, (b) the settings dialog.

### 1. The user problem

- **End users** see the host's inputs in form tiles and the wizard, then tileloom's native inputs
  in the filter bar and dialogs of the same dashboard. The filter bar is the most-used input
  surface, so the mismatch is most visible there.
- **Embedding developers** passed `inputComponents` to make inputs match their design system.
  They can't finish the job, and the README has to carry an exception sentence. They should not
  need new props, or to rewrite components written for form tiles.

### 2. Interaction flow

The lookup is the one from decision 154: own keys only, and a value that isn't a function or
object counts as absent.

#### Filter bar

| Filter type | Map key                           | Fallback                                                                                 |
| ----------- | --------------------------------- | ---------------------------------------------------------------------------------------- |
| text        | `text`                            | built-in                                                                                 |
| number      | `number`                          | built-in                                                                                 |
| select      | `select`                          | built-in                                                                                 |
| dateRange   | `date`, rendered twice (from, to) | built-in. It never falls back to `text`: a text box is worse than the native date picker |

1. The dashboard renders, on the server too, with the built-in filter inputs exactly as today.
2. If `inputComponents` is set, `FilterBar` requests the new lazy chunk `HostFilter-*.js` in an
   effect.
3. If any filter resolves to a host component, the adapter requests `HostField-*.js`. With no
   match, nothing more is downloaded and nothing changes. (Not in prototype, which always loads
   `HostField`.)
4. When the code has arrived and focus is not inside any `.tl-filters` element, the matching
   fields are replaced by host-drawn ones. If focus is inside, the swap waits until focus has left
   the bar. Typed drafts live in `FilterBar` state, so nothing typed is lost.
5. From then on tileloom still owns the label, error text, draft, debounce, validation, Reset and
   announcements. The host component draws the control only.

Behavior per type, same rules as the built-in:

- **Text, number:** `onChange` stores a draft and applies after 400 ms (`FILTER_DEBOUNCE_MS`).
  `onBlur` applies now. Enter applies now (section 4). A required number left empty shows
  "Required".
- **Select:** `onChange` applies at once. `null` clears the filter when it has no default, and is
  ignored when it has one.
- **Date range:** each end is the `date` component with an ISO `YYYY-MM-DD` string, `''` for
  none. Applies 400 ms after both ends are valid and ordered. "Choose both a start and an end
  date" shows only once focus has left the whole range. "The start date must be on or before the
  end date" shows as soon as it is true.
- **"Left the range"** is decided on the host's `onBlur()`: after a `setTimeout(0)`, check whether
  `document.activeElement` is still inside the range group. Do not use DOM `focusout` with
  `relatedTarget`. A date picker's portaled popup would count as leaving and show the error while
  the user is still picking.
- **IME:** the adapter listens for `compositionstart`/`compositionend` bubbling to its wrapper.
  While composing, drafts update but nothing is scheduled; composition end schedules.
- **Reset filters** is unchanged and keeps focus.

#### Edit filters dialog

1. Entering edit mode loads the wizard chunk, as today. New: once it has loaded and
   `inputComponents` is set, it requests `HostField-*.js` straight away (`warm`), before any
   dialog can be opened.
2. The author presses Edit filters and the dialog opens as today.
3. These fields are drawn by the host's component: **Label**, **Name**, **Default** of a text
   filter (`text`), **Default** of a number filter (`number`), and the read-only **Type** and
   **Name** boxes of a filter in use (`text` with `readOnly`).
4. These stay built-in: the Type dropdown, Choices, the Default dropdown, Default from/to dates.
5. Validation, the status line, Add/Remove focus moves and Save are unchanged.

#### Dashboard settings dialog

Same preload. **Title** uses the `text` component. Auto-refresh stays the built-in dropdown: it
is a picker over tileloom's presets, like the wizard's data source picker in decision 160.

### 3. States

| State                 | Filter bar                                                                                                                                                                                                               | The two dialogs                                                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default               | Host control in tileloom's field frame; widths unchanged (`tl:w-48`, range `tl:w-80`)                                                                                                                                    | Host control in `HostField`'s frame                                                                                                                                                            |
| Hover, focus          | The host's own styling; tileloom adds none                                                                                                                                                                               | Same                                                                                                                                                                                           |
| Loading               | Built-in inputs, fully usable. No spinner, no hidden area                                                                                                                                                                | Normally none, because of the preload. If the dialog opens before `HostField` arrives, the fields on screen stay built-in for that opening and later ones are the host's (decision 158's rule) |
| Download fails        | Stays built-in. No message. Not retried until reload, or until a new map object is passed                                                                                                                                | Every field stays built-in. If the wizard chunk itself failed, the same                                                                                                                        |
| Empty                 | text `''`, number `null`, select `null`, each date `''`                                                                                                                                                                  | Same value rules                                                                                                                                                                               |
| Error                 | tileloom renders the message under the control; the component gets `invalid` and `aria-invalid`. For a range, both ends are invalid and there is one visible message under the pair                                      | Message under the field, as in the wizard                                                                                                                                                      |
| Component throws      | That one filter shows its whole built-in field; for a range, both ends. Value and draft are kept. Retried when a different component is passed. Put focus on the built-in control if the field had it (not in prototype) | That one field shows the built-in input (existing `HostField` boundary)                                                                                                                        |
| Wrong-type `onChange` | Ignored, with the existing dev message                                                                                                                                                                                   | Same                                                                                                                                                                                           |
| Disabled / read-only  | `disabled: false`, `readOnly: false` always; the bar stays live in edit mode                                                                                                                                             | `disabled: false`. `readOnly: true` for Type and Name of a filter in use                                                                                                                       |
| Server render         | Built-in on the server and at hydration; swap afterwards. The bar's height may change by a few pixels if the host control's height differs                                                                               | Not applicable                                                                                                                                                                                 |

### 4. Keyboard, focus order, focus return

- **Tab order** is unchanged: filters in declared order (from, then to), then Reset filters. The
  visually hidden per-end labels are not focusable.
- **Enter in the filter bar** applies the draft now and calls `preventDefault()` when all of these
  hold:
  - the target is a text-entry `<input>` (not type button, submit, reset, checkbox or radio);
  - the target is inside the field's DOM wrapper (React also delivers key presses from portaled
    popups);
  - the event is not `defaultPrevented` and not composing;
  - the target does not have `aria-expanded="true"`.

  It is never handled for select filters. A press on a `<button>` is never prevented, so stepper
  and popup-trigger buttons still activate.

- **Label click** focuses the control (existing `HostField` behavior).
- **No swap under focus:** the filter bar swaps only while focus is outside every filter bar.
  Fields in the modal dialogs keep the input they first showed.
- **Dialog initial focus:** Edit filters still focuses `dialog.querySelector('input, button')`.
  With a host text component that is not an `<input>`, focus lands on the next native input or
  button inside the dialog. It is never dropped.
- **Save with errors** still focuses the first `[aria-invalid]`, which works when the component
  spreads `controlProps` on a focusable element (the README already requires this).
- **Focus return** is unchanged: closing a dialog returns focus to its toolbar button.

### 5. Accessible names and announcements

- **Text, number, select filter:** the control is named by tileloom's visible `<label>` through
  `controlProps['aria-labelledby']`. The error is tied through `aria-describedby`.
- **Date range:**
  - The outer `div` has `role="group"` and is labelled by the visible filter label.
  - Each end is named by its own `HostField` label, with the texts `labels.filterDateFrom(label)`
    and `labels.filterDateTo(label)` ("Period, from", "Period, to"). These are hidden with
    `sr-only`, so `aria-labelledby` still resolves.
  - `HostField`'s own error paragraph per end is hidden with `display: none` and still serves
    `aria-describedby`. One visible message sits under the pair.
  - Use child selectors on the adapter's wrapper (`tl:[&>div>label]:sr-only`,
    `tl:[&>div>p]:hidden`) so the component's own inner labels are untouched.
  - The "to" separator stays `aria-hidden`.
- **Announcements** are unchanged, with no new ones: "{label} filter applied", "{label}:
  {error}", "Filters reset", and the dialogs' status lines.

### 6. Copy

No new user-facing strings and no new `labels` keys.

New development-only console messages, each printed once per map object and filter:

- `tileloom: the date component for "{name}" called onChange with "{value}", but a date range filter takes dates as YYYY-MM-DD, or '' for none. The filter shows an error until both dates are valid.`
- `tileloom: the "{name}" filter has two options that show the same text ("{text}"), so it keeps the built-in dropdown.`

The existing `HostField` messages apply as they are. Their field key is the variable name, or
`{name}.from` / `{name}.to` for a range.

README: replace the sentence "The filter bar and tileloom's own dialogs for filters and dashboard
settings keep the built-in inputs." with:

> The same components draw the filter bar: `text`, `number` and `select` for those filter types,
> and `date`, twice, for a date range. Without a `date` component a date range keeps the built-in
> date inputs. A filter's control fills in after the page loads, and never while someone is typing
> in the bar. In the Edit filters and dashboard settings dialogs, text and number boxes use your
> `text` and `number` components. tileloom's own dropdowns, the Choices box and the default dates
> stay built-in.

Also update the first sentence of that section ("…in the form tile and the add-widget wizard")
and the matching line in `docs/storybook/actions.mdx`.

Changeset (minor): "`inputComponents` now also draws the filter bar and the text and number boxes
of the Edit filters and dashboard settings dialogs. No code change is needed."

### 7. Narrow widths and right-to-left

- Below 480 px container width, `.tl-filters` is already one column with `width: auto` on its
  direct children. The adapter must return its fields as direct children of `.tl-filters` (a
  fragment, no wrapper element). Checked at 360 px.
- Range ends keep `tl:min-w-32 tl:flex-1` inside a wrapping flex row. They sit side by side at
  360 px and wrap if the host control is wider.
- Host controls must fill their container (`width: 100%`), which is already in the README's list.
- Labels in host frames truncate like built-in ones (`tl:[&>div>label]:truncate` on the wrapper).
  The `title` tooltip is not reproduced.
- RTL: all layout is flex with logical properties and no new physical ones. Field order and the
  range mirror correctly (checked with `dir="rtl"`).

### 8. Public API

Nothing new: no prop, no type, no `labels` key. `InputComponents`, `InputProps` and `InputValues`
are unchanged. Components written for form tiles work unchanged.

```tsx
const inputComponents: InputComponents = {
  text: TextInput,
  number: Stepper,
  select: Select,
  date: DateInput,
};
<Dashboard
  dashboard={dashboard}
  dataSources={sources}
  widgetTypes={types}
  inputComponents={inputComponents}
/>;
// Form tiles, the wizard, the filter bar and the dialogs' text and number boxes now use these.
```

What a component receives. `controlProps` always has `id`, `aria-labelledby`, `aria-describedby`
(error and/or help), `aria-invalid` and `aria-required`. `onBlur` is always supplied.

| Surface, field                            | Props type             | `field`                                                                                                                       | `value` / `onChange`                    | disabled / readOnly                      |
| ----------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------- |
| Filter, text                              | `InputProps<'text'>`   | `{ key: name, label, kind: 'text', required: false }`                                                                         | draft or applied string, `''` when none | false / false                            |
| Filter, number                            | `InputProps<'number'>` | `{ key: name, label, kind: 'number', integer: false, required: hasDefault }`, no min/max                                      | `number \| null`                        | false / false                            |
| Filter, select                            | `InputProps<'select'>` | `{ key: name, label, kind: 'select', choices, required: hasDefault }`                                                         | one of `choices`, or `null`             | false / false                            |
| Filter, date range (twice)                | `InputProps<'text'>`   | `{ key: name + '.from' or '.to', label: 'Period, from' or 'Period, to', kind: 'text', format: 'date', required: hasDefault }` | `YYYY-MM-DD` or `''`                    | false / false                            |
| Edit filters: Label, Name, Default (text) | `InputProps<'text'>`   | keys `label`, `name`, `value`; `description` is the help text; `required: true` for Name only                                 | string                                  | false / true for Name of a filter in use |
| Edit filters: Type of a filter in use     | `InputProps<'text'>`   | key `type`                                                                                                                    | the type's label, e.g. "Number"         | false / true                             |
| Edit filters: Default (number)            | `InputProps<'number'>` | key `value`                                                                                                                   | `number \| null`                        | false / false                            |
| Settings: Title                           | `InputProps<'text'>`   | `{ key: 'title', label: 'Title', kind: 'text', required: false }`                                                             | string                                  | false / false                            |

**Select choices are the visible texts.** For a select filter, `field.choices` are what viewers
see (`option.label ?? option.value`), and tileloom maps the chosen text back to the option's
value. An existing host select shows "Europe", not "eu", with no change and no new `choiceLabels`
API. If two options show the same text, that filter keeps the built-in dropdown (dev message in
section 6). This was designed after the prototype, which passes option values and so shows "eu";
it is not prototyped.

### 9. Where the code lives, and bytes

Measured with `pnpm build && pnpm size` (brotli bytes):

| Budget entry                                   | Limit            | Today             | Prototype         | What changes                                                           |
| ---------------------------------------------- | ---------------- | ----------------- | ----------------- | ---------------------------------------------------------------------- |
| initial load                                   | 13,250           | 13,132 (118 left) | 13,150 (100 left) | +hook in `FilterBar`, +`Field` in context, +`warm` effect, −nudge code |
| shared lazy chunks                             | 1,250            | 1,207 (43 left)   | 1,208             | nothing; `FieldInput` untouched                                        |
| wizard chunk                                   | 8,000            | 7,095 (905 left)  | 7,294 (706 left)  | +`nudgeByKey`, +`warm`; `Field` moves to `wizard/Field.tsx`            |
| form tile chunk                                | 4,000            | 3,650             | 3,651             | nothing                                                                |
| host input chunk (`HostField-*.js`)            | 2,000            | 1,941 (59 left)   | 1,941             | **not edited at all**                                                  |
| edit filters chunk                             | 4,500            | 4,458 (42 left)   | 4,472 (28 left)   | one line                                                               |
| `@tileloom/react` total                        | 30,000           | 24,023            | 25,425            |                                                                        |
| **new:** host filter chunk (`HostFilter-*.js`) | proposed 2.25 kB | none              | 1,653             | the adapter                                                            |

The 2.25 kB proposal allows about 250 B for what the prototype lacks: the two-stage load, the two
dev messages, `useId` ids and the label mapping. Set it to 2 kB if the final file is under that.

The pieces:

1. **`packages/react/src/HostFilter.tsx`** (new lazy chunk, its own budget entry)
   - Imports React and types only, like `HostField.tsx`. Extend the build test that enforces this.
   - Gets `HostField` at run time with `import('./wizard/HostField')`, never a static import. A
     static import from another lazy entry would make the bundler split a new `chunk-*` file into
     the 1.25 kB shared entry.
   - It does not import `cn` or the dashboard context, for the same reason (decision 158). Class
     names are plain strings, and it repeats `isDev`.
   - Default export is `(setHost) => Promise<void>`: it waits until focus is outside
     `.tl-filters`, then calls `setHost(() => HostFilters)`, and swallows failures.
   - `HostFilters({ now, fields, edit, flush })` maps `now.variableDefinitions`. For each it
     renders either `fields[i]` (the built-in element) or the host field: a wrapper `div` carrying
     the width class, the Enter and composition listeners and a `ref`, with `<HostField … />`
     inside.
   - The `fallback` passed to `HostField` is a tiny component that reports the failure in an
     effect, so the adapter then renders the whole built-in field. Remember which `as` failed, so
     a new component is retried.
   - It calls the existing `edit(variable, parts, event)` with a structural stand-in,
     `{ currentTarget: { validity: {} }, nativeEvent: { isComposing } }`, so `edit` in `index.js`
     does not change at run time. Only its parameter type widens.

2. **`FilterBar.tsx`** (in `index.js`), about +110 B. This shape was the cheapest of four tried:

   ```tsx
   const { …, inputComponents: map } = useDashboardContext();
   const [Host, setHost] = useState<typeof HostFilters>();
   useEffect(() => {
     if (map) void import('./HostFilter').then((module) => module.default(setHost), () => {});
   }, [map]);
   const now = { variableDefinitions, drafts, errors, labels, onCommit, announce, values, map };
   const latest = useRef(now);            // one object literal, where there were two
   useEffect(() => { latest.current = now; });
   const fields = variableDefinitions.map(/* today's body, unchanged */);
   …{Host ? <Host {...{ now, fields, edit, flush }} /> : fields}
   ```

   Don't add helper functions or shared class constants to save bytes. Both were measured and
   made the brotli size larger.

3. **The byte-saving move** (required), about −125 B from the initial load:
   - `WidgetTile.EditControls` calls `onNudge([event.key, event.shiftKey])` for unmodified keys
     starting with `Arrow`, and still calls `preventDefault()`.
   - `keyboard-layout.ts` gains `nudgeByKey(items, widget, [key, resize], cols, type, labels)`,
     returning `[nextLayout, announcement] | null`. It holds the `ARROWS` table and the
     `widgetMoved`/`widgetResized` text. Return `null` for an unknown key.
   - `Dashboard.applyNudge` shrinks to calling it, then `edit(...)` and
     `setAnnouncement(result[1])`. The queue of early key presses is unchanged.
   - There is no user-visible change. Update the `keyboard-layout` and `Dashboard` tests.

4. **Dialogs**
   - Move the wizard's `Field` and its module-level `HostField` variable into `wizard/Field.tsx`,
     with `warm(map)` (the existing `import('./HostField')`, now idempotent). Re-export both from
     `AddWidgetDialog.tsx`.
   - `Dashboard.tsx` keeps the loaded wizard module in state (`setWizard`), replacing
     `nudgeLayout` state. It puts `Field: wizard?.Field` into the context value, which is internal
     and not exported. It runs
     `useEffect(() => wizard?.warm(inputComponents), [wizard, inputComponents])`.
   - `DashboardSettingsDialog`: `<Field>` in place of `<FieldInput>` for Title.
   - `EditFiltersDialog`: in `FilterCard`,
     `const { Field: Input = FieldInput } = useDashboardContext();` and `<Input` inside the
     `input()` helper. Nothing else in that file.
   - The wizard keeps its own `warm` call for a map that arrives late.

5. **`.size-limit.mjs` and build tests**
   - Add: `'@tileloom/react host filter chunk (loaded when a dashboard with filters has inputComponents, unminified)'`,
     path `packages/react/dist/HostFilter-*.js`, `rolldown: false`.
   - In `tests/build-output.test.ts`: the callers of the `HostField` chunk become AddWidgetDialog,
     FormTile, HostField and HostFilter. Add "one `HostFilter` chunk, imported only by `index.js`,
     behind `import()`". The "counted by no entry" test must see the new entry.

6. **Tests to add**
   - Each filter type with host components: debounce, Enter, blur, required number, half-filled
     and reversed range, focus moving between the two ends, IME, Reset, select `null` with and
     without a default, duplicate labels.
   - A slow download while someone is typing (same element, still focused; swapped after blur). A
     failed download. A throwing component. Server render and hydration with a map, with no
     warning.
   - Edit filters and settings with host text and number; the read-only Name and Type; opening
     before `HostField` has arrived.
   - Stories: "Host inputs in the filter bar" and "Host inputs in Edit filters" beside the
     existing host-input stories.
   - Record the outcome as a new decision in `docs/decisions.md`, and check off the roadmap item.

### 10. Deliberately left out

- **An opt-out prop** (for example, host inputs in forms but built-in filters). Every prop costs
  bytes in the tightest budget, and with labels passed as `choices` an upgrade has no functional
  hazard. It can be added later without breaking anything.
- **A single range-picker component** (a `dateRange` key taking `{ from, to }`). It is a new value
  type outside the four field kinds. It can be added later as a new key that wins over `date`.
- **Edit filters: Type dropdown, Default dropdown, Default from/to dates, Choices.** Each needs
  its own built-in fallback inside a chunk with 28 B left. Choices is multi-line, which no field
  kind covers. Add these as a roadmap follow-up for when the chunk has room.
- **Settings: Auto-refresh**, and the wizard's own pickers. These pick among tileloom's own
  choices, as decision 160 said.
- **`choiceLabels` on `InputProps`.** Not needed with the label mapping above.
- **Rendering host inputs on the server**, or hiding the bar until they load. The built-in inputs
  are usable at once; the cost is a brief restyle after load.
- **A module-level cache so a remounted filter bar starts with host inputs.** It costs
  initial-load bytes and risks a hydration mismatch. A remount swaps within a frame because the
  chunk is cached.
- **A stricter focus search in Edit filters** (`[data-tl-invalid]`, first focusable in the frame),
  and a `title` tooltip on truncated labels in host frames. No bytes for the first; the second is
  minor.
- **Any edit to `HostField.tsx` or `FieldInput.tsx`.** Both are within 60 B of their limits.
