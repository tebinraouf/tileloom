# WIP: the built-in input follows a field's format

Roadmap item (Next): "The built-in input ignores a field's format: `z.email()` could be
`type="email"` and `z.iso.date()` `type="date"` once the shared chunk has room (decision 160)."

Status: review round 1 PASS (minor notes: playground ActionsPage docs table, half-typed optional date follow-up, story title). Merging.

## Design spec

Scope: `packages/react/src/wizard/FieldInput.tsx` only. No core, public API, labels or dashboard
JSON change.

### Mapping (only `kind === 'text'`; number keeps `type="number"` even with format date)

| format     | from                                    | type  | extra                                     |
| ---------- | --------------------------------------- | ----- | ----------------------------------------- |
| email      | `z.email()`, `z.string().email()`, meta | email | `dir="ltr"`                               |
| url        | `z.url()`, `z.httpUrl()`, meta          | url   | `dir="ltr"`                               |
| date       | `z.iso.date()`, meta                    | date  | none (Chromium lays date out LTR already) |
| other/none |                                         | text  | none                                      |

Not mapped: datetime (datetime-local yields `2026-12-24T14:30`, which `z.iso.datetime()` rejects),
time (`z.iso.time({precision:0})` rejects `14:30`), tel/e164 (follow-up), color/password/uuid/etc.
No inputMode, no autocomplete, no spellcheck/pattern/min/max.

### Values

`form-values.ts` unchanged. date value is `yyyy-mm-dd` or `""` (half-typed reads `""`, as number
inputs already do). A stored non-ISO date shows as an empty box; schema message covers it on
submit. Browser trims email and punycodes Unicode domains. URL never rendered as a link.

### Flow and states

Unchanged flow (blur/submit check, recheck on change after a message, decision 193). Default uses
`inputClass` (date is 36px vs 34px, accepted). Focus ring unchanged. Error: aria-invalid border and
message. Empty date shows browser placeholder; no new placeholder copy. Busy: onChange ignored as
today. Disabled: `<fieldset disabled>` in edit mode. Read-only bound inputs stay plain `text` (FormTile
builds `{kind:'text'}` without format) — a test must keep it. Host components still win (format,
then kind); the built-in fallback after a host component throws gets the native type too.

### Keyboard / a11y / copy

Field order unchanged; date has native segment Tab stops. Enter still submits in the form tile.
Escape closes dialog when picker closed. Focus-on-error lands on first segment. Names from
`<label htmlFor>`; aria-describedby/invalid/required unchanged. No new live-region text, no new
copy. Native bubbles never appear: keep `<form noValidate>` in wizard/settings/Edit filters; form
tile has no native form submit; do not add `required`/`pattern`/`reportValidity`. Side effect: a bad
email/url matches `:invalid` (host global `input:invalid` rules could colour it) — say so in the
changeset.

### Narrow / RTL / dark

No horizontal scroll at 320px. email/url `dir="ltr"`. Dark: do not set color-scheme; README sentence
telling dark-theme hosts to set `color-scheme`.

### Code shape

```tsx
const NATIVE: (string | undefined)[] = ['email', 'url', 'date'];
type={field.kind === 'number' ? 'number' : NATIVE.includes(field.format) ? field.format : 'text'}
dir={field.format === 'email' || field.format === 'url' ? 'ltr' : undefined}
```

Other attributes unchanged.

### Tests

Each mapped format renders its type; dir ltr only for email/url; time, datetime, color, unknown
render text; number with format date stays number; bound `z.iso.date()` input in a form tile renders
read-only text; date change stores `yyyy-mm-dd`; wizard forms keep noValidate; HostField vs
FieldInput frame comparison still passes.

### Storybook

`Formats` story in `FormTile.stories.tsx` (no inputComponents): `email: z.email()`,
`site: z.url().optional()`, `due: z.iso.date()`, `at: z.iso.datetime().optional()` (stays text).
`FormatsRtl` variant in a `dir="rtl"` wrapper.

### Size (decision 198)

Shared lazy chunk 1,212 B today vs 1.25 kB limit; with mapping + dir ≈1,258 B (worst re-roll
≈1,271 B). Trimming tried (spreading number attrs is +6 B). Raise "shared lazy chunks" in
`.size-limit.mjs` 1.25 kB → 1.3 kB. Initial load, KPI-only Vite file, README download numbers
unchanged. Update the `.size-limit.mjs` comment (limits now sum to 14.55 kB), edit decision 160's
sentence about formats, add a new decision with before/after measurements, patch changeset
(mention `:invalid`), README "Your own input components" sentence, tick ROADMAP item.

### Left out

datetime, time, tel/e164, color, password; autocomplete/inputMode; showing an invalid stored date as
text; telling half-typed from empty dates; min/max dates; native types in filter bar / Edit filters /
settings; color-scheme styling; HostField/InputProps changes.

## Review rounds

(none yet)

Done: merged to main as fc488ed, released in v0.11.0 (58eac0d). Delete this branch.
