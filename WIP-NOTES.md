# WIP: Host input components for the rest of Edit filters

Roadmap item: "Host input components for the rest of Edit filters: the Type and Default dropdowns,
the default dates and the Choices box, once its chunk has room (decision 191)". Decision 198 lets
the pipeline raise a budget when justified.

## Status

- [x] Design spec (below)
- [x] Engineer
- [x] Review round 1: CHANGES REQUIRED
- [x] Review round 2: PASS (nits: noDefault JSDoc, trimmed-text duplicates, optional [data-tl-invalid] focus)

## Design spec (summary of the designer's spec; full spec in the designer's report)

User problem: with `inputComponents`, Edit filters mixes host controls (Label, Name, text/number
Default) with tileloom's built-in Type select, Default select, Choices textarea and native date
inputs. Goal: the components already written for form tiles / the filter bar draw Type, the
dropdown Default and the default dates, unchanged. No new prop, type, labels key or format name.

Field mapping:

- Type (filter not in use): `select`, field `{ key:'type', label:'Type', kind:'select', choices: visible
texts of the four types from labels.filterEditor (typeText/typeNumber/typeSelect/typeDateRange),
required:true }`. Text mapped back to text|number|select|dateRange. `null` ignored.
- Type (filter in use): read-only `text` (unchanged, decision 191).
- Default (dropdown filter): `select`, `{ key:'value', label:'Default', description: defaultHelp,
kind:'select', choices: each choice's label ?? value from current Choices, required:false }`.
  value = text of current default or null. onChange(text) -> choice value; null -> '' (no default).
  No "No default" entry passed; the host's own empty option stands in.
- Default from/to (date range): `date` ONLY (never falls back to `text`), `{ key:'from'|'to', label:
filterDateFrom/filterDateTo('Default'), description: defaultHelp on "to" only, kind:'text',
format:'date', required:false }`, value 'YYYY-MM-DD' or ''. Without a `date` key, native date inputs.
- Choices: stays built-in (a single-line host text input would strip newlines and destroy choices).
- Label, Name, text/number Default: unchanged.

States: host controls inside tileloom's frame (label/help/error). Late arrival: per-card useState
pin and per-field pin in wizard/Field.tsx still hold — a field never swaps while on screen; fields
mounted later (Default after a Type change, Add filter card) use the host's. Download fails ->
built-in, no message. Empty choices -> `choices: []`. Errors: date errors unchanged under both ends
with aria-invalid via controlProps. Filter in use: Type read-only; Default and dates editable.
Duplicate or blank choice texts (Default) or colliding Type labels -> built-in dropdown, no dev
warning. Host component throws -> that field shows the dialog's own built-in control (select or
date input) via HostField's `fallback`, never FieldInput; dev console logs existing message once.
`date` sending a non-date: stored as typed; Save refused with existing date error.

Keyboard/focus: tab order unchanged (Label, Type, (Choices), Name, Default / Default from, to,
Remove; then Add filter, Cancel, Save). Focus on open -> first input/button. After a type change
focus stays on Type. Failed Save -> first [aria-invalid]. Save/Cancel -> back to Edit filters
button. No new key handling.

A11y: names via controlProps aria-labelledby ("Type", "Default", "Default, from", "Default, to");
description defaultHelp on Default and Default,to; aria-required on Type only. No new live
announcements. No new strings.

README: replace the Edit filters paragraph with: "In the Edit filters and dashboard settings
dialogs, text and number boxes use your `text` and `number` components. In Edit filters, the Type
and Default dropdowns use your `select` component, with the visible texts as `field.choices` as in
the filter bar, and the default dates use your `date` component, as `YYYY-MM-DD` or `''`. The
Choices box and the dashboard settings' Auto-refresh dropdown stay built-in. A Default dropdown
keeps the built-in one while two choices show the same text, or one shows no text." And under
"What a component has to do": "Give a button inside your control `type="button"`. The wizard and
Edit filters are forms, and a plain button submits them."

Implementation shape (internal only):

- wizard/Field.tsx (wizard chunk): optional internal props `fallback?: ReactNode` (replaces
  <FieldInput> when no host component and as HostField's fallback) and `values?: readonly string[]`
  (stored value behind each choices text). With `fallback`, lookup only `[field.format ?? field.kind]`.
  With `values`: repeated/blank text -> return fallback; value: texts[values.indexOf(value)] ?? '';
  onChange: (text) => (text || !field.required) && props.onChange(values[texts.indexOf(text)] ?? '').
  Widen DashboardContextValue.Field type (type-only).
- EditFiltersDialog.tsx: one helper builds the built-in control; when the card's Input is the
  context Field, render <Input field values fallback={built} />, otherwise render built directly.
  Choices textarea untouched. HostField.tsx and HostFilter.tsx untouched.
- Trim first: fold date-range map and the two select() calls into one builder; build Type pairs once
  per module; maybe drop Button `hover` override if CSS variants give the same look.
- Budget: Edit filters chunk 4,484 B now; expect ~4,600-4,680 B; raise 4.5 kB -> 4.75 kB (decision
  198), with before/after numbers in a new decision. Stop rule: if over 4.75 kB after trims, ship
  Type and Default only and drop dates. Wizard ~+80-110 B within 8 kB. Others unchanged.
- Tests (next to dialogs.inputs.test.tsx): Type/Default get kind select with texts; picking stores
  value; null clears Default; null on Type ignored; duplicate/blank texts -> built-in select; dates
  get `date` with format 'date' and without a `date` key stay native even when `text` set; a throwing
  select/date shows the dialog's built-in control not FieldInput; late-arrival pins hold; Choices
  stays a textarea. Update the HostInputsInEditFilters story description.

Left out: Choices host input (textarea format or row editor = owner/new item), Auto-refresh, focus
restore after a later throw, dev warnings in this dialog, configurable "No default" text, single
date error, range picker component, opt-out prop, choiceLabels.

## Review findings

Round 1 (CHANGES REQUIRED):

1. BLOCKING: picking the current Type again wipes the filter's default.
   packages/react/src/wizard/EditFiltersDialog.tsx:396-399. Host selects (and the repo's own test
   `Radios` and the story's `HostSelect`) call onChange even for the option already shown; the Type
   handler always resets value/from/to. Fix: ignore a pick of the current type, e.g.
   `(value) => value !== type && onChange({...})`. Add a test in dialogs.inputs.test.tsx that clicks
   the checked type and expects the default kept and Save not to call onChange.
2. Non-blocking: the final commit message must record the budget raise 4.5 kB -> 4.75 kB, before/after
   sizes, and the reason (decision 198). (Coordinator does this at squash time.)
3. Non-blocking: add a new unchecked ROADMAP item for the Choices host input (multi-line format or
   row editor; owner decision).
4. Non-blocking: docs/decisions.md ~line 2518 runs ~125 chars; rewrap to ~100.
5. Non-blocking: late arrival — a card mounted before the wizard chunk keeps built-in controls for
   its whole life (incl. a Default appearing after a type change); only new cards get host controls.
   This matches decision 191's per-card pin and decision 200 says so. Accepted as intended.
6. Non-blocking, pre-existing: focus after failed Save looks only for [aria-invalid]
   (EditFiltersDialog.tsx:134); FormTile also looks for [data-tl-invalid]. Optional hardening.
