# WIP: Give `InputProps` a top-level `kind` (ROADMAP, decision 160)

**DONE: merged to main as 2ffce8c. This branch only needs deleting; do not resume it.**

## Status

- [x] Design spec (below)
- [x] Engineer round 1 (ActionsPage.tsx left to the docs agent: its "Type the props" bullet should mention switching on `kind`)
- [x] Review round 1: PASS (3 non-blocking nits: a host component with its own `kind` prop now gets the field type; README snippet not compiled by check:readme; dialogs test could assert the settings Title box)

## Coordinator decision on the spec

The designer recommended a required `kind` (option a). A required `kind` breaks code that builds
`InputProps` by hand (TS2741 in a host's own tests or stories). The pipeline rules forbid
breaking public-API changes, so this item ships option (b): `kind?: K`, optional in the type,
always set at runtime by HostField. `case` branches of `switch (props.kind)` narrow; exhaustive
`never` checks do not. Making it required is left for the owner to decide (e.g. at 1.0).
Everything else in the spec stands; adapt type tests, README wording, decision text and
changeset to the optional form.

## Design spec (from the design expert)

### 1. Developer problem

`InputProps` without a type argument is a union of four prop sets, discriminated only by the nested
`field.kind`. TypeScript does not narrow `value`/`onChange` from a nested property, so a component
for several field types must cast (see `AnyInput` in `packages/react/src/test/host-inputs.tsx`).
Decision 155 lets a format sit on a field of any type, so format components hit this too.

### 2. Public API (packages/react/src/input-components.ts, the only type change)

Add to each member of the `InputProps<K>` distributive union:

```ts
/** The field's type, the same as `field.kind`. Switch on it to narrow `value` and `onChange`. */
kind?: K;   // OPTIONAL in the type (coordinator decision, non-breaking); always set at runtime
```

`InputValues`, `InputComponent`, `InputComponents` unchanged.

- `kind` always equals `field.kind`, set in one place (HostField's prop builder) from `field.kind`.
- Format-keyed components (`date`, `email`, `rating`...): `kind` is the type of the field the format
  sits on, never the format name (`z.iso.date()` -> 'text'; `z.number().meta({format:'rating'})` -> 'number').
- Bound inputs in a form tile: always 'text' (FormTile already builds a `kind: 'text'` field).
- Filter bar: text filter 'text', number 'number', dropdown 'select' (visible texts as choices),
  each end of a date range 'text' with `format: 'date'`.
- Edit filters / dashboard settings dialogs: text boxes 'text', number Default 'number'.

Example (must type-check with no cast):

```tsx
import type { InputComponents, InputProps } from '@tileloom/react';

// One component for text and number fields.
function BoxInput(props: InputProps<'text' | 'number'>) {
  const common = {
    ...props.controlProps,
    className: 'my-input',
    disabled: props.disabled,
    readOnly: props.readOnly,
    onBlur: props.onBlur,
  };
  switch (props.kind) {
    case 'text':
      return (
        <input {...common} value={props.value} onChange={(e) => props.onChange(e.target.value)} />
      );
    case 'number':
      return (
        <input
          {...common}
          inputMode="decimal"
          value={props.value ?? ''}
          onChange={(e) => props.onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
      );
  }
  return null;
}

const inputComponents: InputComponents = { text: BoxInput, number: BoxInput };
```

`{ boolean: BoxInput }` must still be rejected. Destructured `({ kind, value })` + `if (kind === 'text')` narrows.

### 3. Not breaking

Components typed `InputProps<'text'>`, `InputComponent`, maps, wrappers spreading props, the old
`field.kind`+cast pattern, and code that builds props by hand all still compile (kind optional).
Spreading the rest of the props onto a DOM element writes an inert `kind="text"` attribute, no React
warning; README tells hosts to leave it out of a spread. Name stays `kind`.
Trade-off of optional: `default: const x: never = props` exhaustiveness does not work (undefined
remains); `case` branches narrow. Required `kind` is left for the owner to decide later.

### 4. Runtime and bytes

One line in the `hostProps` object built in `Frame` in `packages/react/src/wizard/HostField.tsx`
(~line 191): `kind: field.kind,`. All callers (form/FormTile.tsx Field, wizard/Field.tsx, HostFilter.tsx)
go through it; no other call site changes; HostField still imports only React and types.
Estimated: HostField chunk 1,944 B -> ~1,958 B of 2,000 B. Host filter chunk 2,213/2,250 B, form tile
3,655/4,000, wizard 7,320/8,000 name the HostField file and may move a few bytes from the hash.
Run `pnpm build && pnpm size`, record real figures. No budget may be raised.

### 5. What users see

Nothing visible changes: no new states, copy, labels, keyboard, focus, ARIA, layout or theme changes.
HostInputs / HostInputsInFilterBar stories must look the same.

### 6. Docs

- README "Your own input components", after the key/type table paragraph ending "…`select`.": a
  component can serve more than one field type; it gets `kind`, the field's type (same as `field.kind`;
  for a format, the type of the field it sits on). Name the types (`InputProps<'text' | 'number'>`) and
  `switch (props.kind)` narrows `value` and `onChange` with no cast; include the BoxInput snippet.
- README "What a component has to do": bullet "`kind` isn't an HTML attribute. If you spread the rest
  of the props onto an element, leave it out."
- Playground docs page `apps/playground/src/docs/pages/ActionsPage.tsx` (~line 490), extend the "Type
  the props…" bullet: a component for several types names them all and switches on `kind`. (If this
  file is the docs agent's site docs page, leave it alone and say so.)
- Storybook `packages/react/src/form/FormTile.stories.tsx`: merge `HostText` and `HostNumber` into one
  `HostBox` switching on `props.kind`, mapped as `text: HostBox, number: HostBox`.
- Test fixture `packages/react/src/test/host-inputs.tsx`: rewrite `AnyInput` with `switch (props.kind)`, no cast.
- docs/decisions.md: new section after decision 191, "A `kind` prop for input components", decided
  2026-12-13, follow-up to 160: decision 192 describing the above (values per caller, set in one place,
  measured bytes, optional and why, inert in DOM, README says leave it out). Append "(done in decision
  192)" to decision 160's last sentence. Tick the ROADMAP item.
- Changeset `'@tileloom/react': minor`: "Input components get `kind`, the field's type, so a component
  written for several types can `switch (props.kind)` to narrow `value` and `onChange` without a cast."

### 7. Tests

1. Type-level, in the `expectTypeOf` block at the end of `wizard/HostField.test.tsx` (compiled by
   `tsc -p tsconfig.test.json`): `InputProps<'text'>['kind']` is `'text' | undefined` (and the other
   three); a `Multi(props: InputProps)` switch where each case assigns `props.value` to a typed const and
   calls `onChange` with the right type; `TextOrNumber(props: InputProps<'text'|'number'>)` assignable to
   `{ text, number, date }` in `InputComponents`, `@ts-expect-error` for `{ boolean: TextOrNumber }`;
   hand-built props without `kind` still compile; keep the existing `toExtend<InputProps>` assertion.
2. HostField runtime: extend "names and describes the control…" to `toMatchObject({ kind: 'text', field, … })`;
   fast-check property over the existing `fields` arbitrary: `props.kind === props.field.kind` for every field.
3. form/FormTile.inputs.test.tsx: `z.iso.date()` field's `date` component gets 'text'; rating-format
   number field gets 'number'; bound number parameter's `text` component gets 'text'.
4. HostFilter.test.tsx: spies see 'text', 'number', 'select', and 'text' with `field.format === 'date'`
   for both ends of a date range.
5. wizard/dialogs.inputs.test.tsx: Edit filters' Label gets 'text', number Default gets 'number'.
6. Existing HostInputs stories and suites pass unchanged. `pnpm verify` green, no budget raised.

### 8. Left out on purpose

Narrowing on `field.kind` (TS limitation); a top-level `format` prop; safer `InputComponents[format]`
typing; stripping/renaming `kind` before a DOM spread; required `kind` (owner's call); any change to
values, conversion, warnings, focus, the filter bar adapter or built-in inputs (incl. `type="date"`).
