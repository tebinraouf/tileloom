# WIP: form tile loose ends

Status: review round 1 PASSED (1 of 3 rounds). Non-blocking nits recorded as a ROADMAP follow-up.

# Design spec: form tile loose ends (ROADMAP "Next", parts 1 to 5, with part 5 also closing the later "submit ignores a click" item)

I reproduced all five issues in Chromium with Playwright. Then I built a prototype in a throwaway copy of the repo, measured it with size-limit and ran the existing form and wizard tests against it. No new public API, no new labels and no budget changes are needed. The repo is untouched (`git status` is clean). The scratch Vite server I started has been stopped.

## Reproductions

I used a scratch Vite harness over the package sources. The action schema has `quantity: z.number().int().min(1).max(20)` and a controlled `mode` toggle.

- **Part 5:** I typed 50 in Quantity and pressed Enter, and "Must be at most 20" appeared. I changed the value to 2 and the message stayed while typing. Clicking the button gave mousedown, then blur, then the message was removed. The button moved from y=383 to y=361 (22px), the click was lost (`aria-busy` absent, live region still "Fix 1 field to continue."), and the second click ran.
- **Part 1:** I submitted, switched to edit at 300ms, and the run ended at 2s. The live region still said "Working…" and Product still said "Tea", in edit mode and after going back to view.
- **Part 2:** `throw new ActionError('')` left the tile unchanged with no message, and the live region was `""`, because `announce([].join(' '))` clears it.
- **Part 3:** A schema whose `superRefine` adds "Orders are closed today." twice showed it twice, announced it twice, and React logged "Encountered two children with the same key".
- **Part 4:** I saved `{ $ctx: 'shop.id' }` (a dot path, which the wizard never offers) on a form input and on a data param.
  - Form: the picker said "Viewers fill it in", but the summary "Viewers fill in Product, Quantity." left Store out, so the two contradicted each other. The binding was saved back.
  - Data: the picker said "A value set here" and showed an empty, required Store box. Next skipped validating it, I typed "typed-by-author", and Save wrote back `{"$ctx":"shop.id"}`. The typed value was dropped without a word.
  - At runtime the binding works: the tile showed "harbor". So it is a binding made in code that the wizard does not offer, not a broken one.

## Size budgets

The prototype has every change below except the per-field dedupe in part 3 (about 10 B more). Measured with brotli, before → after:

| Budget             | Before   | After    | Limit    |
| ------------------ | -------- | -------- | -------- |
| Form tile chunk    | 3,651 B  | 3,723 B  | 4,000 B  |
| Wizard chunk       | 7,323 B  | 7,371 B  | 8,000 B  |
| Initial load       | 13,140 B | 13,145 B | 13,250 B |
| Shared lazy chunks | 1,200 B  | 1,200 B  | 1,250 B  |

- The initial-load change is only the new hashed chunk names (decision 168), since `index.js` code doesn't change.
- Host input, host filter and Edit filters chunks are unchanged.
- No label is added, so the initial load gains no copy. This is why every message below reuses an existing label.

The prototype diff, for reference only and not to be committed, is at `/tmp/claude-0/-home-user-tileloom/839ac686-3762-5424-8d69-65f310b439ce/scratchpad/prototype.diff`. All 37 form tile tests and the AddWidgetDialog tests pass with it.

---

## Part 1: a run that finishes after edit mode starts

**User problem.** A viewer submits and the author then presses Edit. The write happens, but the form still holds what was typed, which invites a duplicate record once editing ends. Screen reader users are left with "Working…" in the live region for good.

**Decision.** This stays within decision 79 ("result is not shown"); the existing test `FormTile.test.tsx:567-587` asserts that nothing says "done".

- **When editing starts during a run,** the tile clears the live region (`announce('')`).
  - It does this at edit start, not when the run ends. Entering edit mode announces nothing of its own, so clearing then can't cut off "Updated X" or "Change undone" spoken later in the session.
- **When the run ends while editing:**
  - On `success`: `form.reset()` (the write happened), data sources are refetched as today, nothing is shown and nothing is announced.
  - On `error` / `invalid` / `rejected`: the values are kept and nothing is shown or announced. They are still there when editing ends, so the viewer can submit again.
  - On `aborted`, or when the tile unmounted: nothing, as today.

**Flow.**

1. The viewer submits. The live region says "Working…" and the button shows the spinner.
2. The author presses Edit. The fieldset is disabled, "Forms don't run while you're editing." shows, and the live region is emptied.
3. The run resolves. The spinner stops; on success the fields go back to their defaults and tiles reading the `invalidates` sources refetch.
4. The author goes back to view. The form is empty, with no "Done" and no messages.

**States.** The disabled preview is unchanged. The spinner is visible inside the disabled fieldset while running, as today. Focus is never moved.

**Where it lives today.**

- `packages/react/src/form/FormTile.tsx:121-125`: `editingNow`.
- `:133-137`: the focus effect. Put the new effect beside it: `useEffect(() => { if (editing && running.current) announce(''); }, [editing, announce]);`
- `:155-157`: render-time clearing when editing starts.
- `:172`: `announce(labels.formWorking)`.
- `:192`: the early return. Split it so `editingNow.current` returns after `if (outcome.status === 'success') form.reset();`.
- `packages/react/src/Dashboard.tsx:237-240`: `announce('')` clears the region.
- `Dashboard.tsx:773-775`: the region itself.

## Part 2: an `ActionError` with no message and no field messages

**User problem.** The host refused the input, but the viewer sees and hears nothing. It looks as if the click did nothing.

**Decision.** When a `rejected` or `invalid` outcome leaves no form message and no field message to show, the tile shows and announces the existing generic copy, `labels.actionFailed`:

> "Couldn't finish this. What you entered is still here, so you can try again."

This is the same text, icon and placement (the `AlertTriangle` row above the button) as an unexpected error, but without a Try again button.

- An `ActionError` is a deliberate refusal. Re-running the same input with Try again, which skips `confirm`, is the wrong affordance. The submit button is the retry, and the copy already says "you can try again".

**Cases that count as "nothing to show":**

- `new ActionError('')`
- `new ActionError('', {})`
- fieldErrors whose values are all empty strings or non-strings (core already drops these, `packages/core/src/actions.ts:123-128`)

Field messages on keys the tile has no field for already become `key: text` form messages, so they never fall back.

**Focus and announcements.**

- Focus is not moved, the same as any form-level message today. It stays on the button, or in the input when Enter was used.
- The fallback is announced once through the dashboard live region.
- The values are kept.

**Where.** `FormTile.tsx:203-216` builds `messages`, `count` and `announce(...)`. Add `if (!count && !messages.length) messages.push(labels.actionFailed);` before `setResult`.

**Docs to touch.**

- The JSDoc at `packages/react/src/labels.ts:150` ("Shown and announced when an action throws anything but an ActionError"): add "or an ActionError with nothing to show".
- README.md:549-551 and docs/storybook/actions.mdx:69-71: one clause, "An ActionError with no message at all shows the generic message, without Try again."

## Part 3: two identical form-level messages share a React key

**User problem.** The same sentence is shown and spoken twice. With duplicate keys, React may also duplicate or drop nodes on the next update.

**Decision.** Deduplicate, keeping first-seen order: `const messages = [...new Set([...formErrors, ...unshownFieldLines])]`.

- The same goes for messages inside one field: `[...new Set(messages)].join(' ')` at `FormTile.tsx:204-206`, so "Out of stock. Out of stock." becomes one.
- With unique messages, `key={message}` at `FormTile.tsx:340-342` stays valid and correct, because the list is replaced as a whole and never reordered. No index keys.

**Announcement.** It is built from the deduplicated list, so each sentence is spoken once.

**Where.** `FormTile.tsx:209-212` (messages), `:215` (announce), `:340-342` (render).

## Part 4: wizard, a saved `$ctx` binding to a key the picker doesn't offer

**User problem.** The picker claims "Viewers fill it in" (form) or "A value set here" (data param, with an editable box). Save then quietly writes the old binding back and throws away anything the author typed.

**Decision: show it honestly and keep it.** I chose this over dropping or flagging it as an error.

- The key may be a dot path, a key the host passes but didn't put in `contextSchema`, or a schema key whose type no longer fits. In all of these the tile can work at runtime; it worked in the reproduction.
- If the key is really missing, the tile already says "Waiting for shop.id" at runtime.
- This follows decision 16 (what's set in code is kept) and mirrors decision 63 (a gone filter gets an extra selected option and is written back until the author picks something else). The difference: decision 63 marks the filter case red because it certainly waits, and here tileloom can't tell, so the sentence is the normal muted one.

**What the wizard shows (step 2, per input or param), with no new labels:**

- **Extra option, selected:** `labels.contextValue(name)`, where `name` is the key's `.meta({ title })` label when the key is in `contextSchema`, or else the raw `$ctx` text. Example: "The page's shop.id".
- **Sentence under the picker (muted):** `labels.boundToContext(param.label, name)`, for example "Store follows the page's shop.id."
  - On a form input, followed by `formInputLocked`: "Viewers see the value but can't change it." This is exactly what a normal context binding shows.
- **Data param:** no value box, as for any bound param.
- **Form:** the summary "Viewers fill in …" keeps leaving it out, which now agrees with the picker.
- **No contextSchema at all, and no filters:** the picker now appears with two options (fixed value or "Viewers fill it in", plus the kept binding) instead of nothing. For a form this means the row is no longer `null`.

**What is saved.**

- Untouched: the binding exactly as loaded, `default` included (`writeBindings` already keeps an identical `$ctx`).
- The author picks another binding: that binding is saved.
- The author picks the first option: for a data param the box appears and is validated on Next like any fixed value, and the literal is saved; for a form, the input is left to viewers.
- Once the author switches away, the extra option leaves the list (as in decision 63). Cancel restores it. Nothing changes without a visible step.

**Keyboard and accessibility.**

- It is a native `<select>` with its existing label "Where Store comes from" and existing focus order. No `aria-describedby` change is needed, since the sentence is informational, as for normal bindings.

**Narrow widths, right-to-left and host labels.**

- At 360px the native select truncates the long option text and the sentence wraps.
- In right-to-left, a raw key path is Latin text in a right-to-left sentence; the label functions are host-translatable, and nothing needs special handling.
- `labels.contextValue` can now receive a raw key path. Update its JSDoc at `labels.ts:64` ("a context key's label, or the saved key itself when the wizard doesn't offer it"). This is a doc change, not a type change.

**Where it lives today in `packages/react/src/wizard/AddWidgetDialog.tsx`:**

- `:146-152`: `valuesFrom` turns any `$ctx` into `ctx:key`.
- `:290-295`: `validateStep` skips bound params, which is why the box was never validated.
- `:499-506`: `boundTo`, `filter`, `lost`.
- `:507-518`: the choices. Add `...(boundTo || ctxKey === null ? [] : [[binding, labels.contextValue(name)]])`.
- `:520`: the form row returns `null` when there are no choices.
- `:533`: `value=`. It becomes just `binding`, because every non-empty binding now has an option.
- `:540-567`: the sentence or the field. Change `boundTo || filter` to `name || filter`, with `boundToContext(param.label, name)`.
- `:571`: the `typed` summary.
- `:318-332` and `:363-388`: the form and data save paths.
- `:695-703`: `writeBindings`.

## Part 5 (both roadmap items): the submit button ignores the first click after a field message

**User problem.** A mouse user fixes a value and clicks the button. Blur removes the message, the button jumps 22px up from under the pointer, and the click is lost. On touch the same thing happens.

**Decision: keep the button still at click time by clearing the message as soon as the value is fixed, while typing.** This is the "reward early, punish late" pattern.

- Once a field shows a client message, each change re-checks that field, using the existing `checkValue` through the field's blur validator.
  - If the value is now valid, the message goes away at once.
  - If it is still invalid, the message updates to the current problem.
  - After a message has cleared, no new one appears until the next blur or submit. So emptying a required field mid-edit doesn't flash "Required".
- This matches what the tile already does with server-side field messages, which clear on the first change (`setResult(null)`, `FormTile.tsx:323`).
- **Implementation:** in the `onChange` at `FormTile.tsx:320-326`, after `api.handleChange(value)`, add `if (api.state.meta.errors.length) api.validate('blur');`. TanStack Form's change cause doesn't run `onBlur`, which is why the blur error survived typing. A valid `validate('blur')` also clears the submit error (form-core `FieldApi.validateSync`).
- The validators at `:303-308` stay `{ onBlur: check, onSubmit: check }`.

**Flow (the roadmap repro).**

1. Type 50 and press Enter. The message appears, "Fix 1 field to continue." is announced, and focus goes to Quantity (unchanged).
2. Backspace to 5. The message disappears and the button moves up while the viewer is typing, with the pointer elsewhere.
3. Type the value 2.
4. Click the button. The run starts on the first click.

This was verified with the prototype at 1100px LTR, 360px and RTL.

**States, focus and announcements.**

- `aria-invalid` and the error id in `aria-describedby` drop as the message clears. Nothing extra is announced, which is standard for inline validation.
- Enter, focus-on-first-invalid and the "Fix N fields" announcement are all unchanged.
- It works the same for host input components (decision 157), because validation lives in `form.Field`, not in the input.

**Rejected alternatives.**

- **Reserving a message line per field:** about 22px of dead space per field in small grid tiles, and still wrong when a message wraps to two lines at 360px.
- **`mousedown` `preventDefault` on the submit button:** it would stop the blur, so a host component that commits its value on blur would submit a stale value. That is wrong data in a write, which is unacceptable. It also keeps the on-screen keyboard up on mobile.

**Known remaining case, documented and not fixed.** A value is invalid but no message is showing yet, and the viewer clicks the button. Blur adds the message, the button moves down and that click is lost. The viewer sees the same message submit would have shown, and the button keeps focus, so Enter or Space submits. What's missing is focus moving to the field and the "Fix 1 field" announcement. Fixing this needs blur to know where focus is going, which the input `onBlur` contract (`() => void`) doesn't carry.

## Public API

None. There is no new prop, type, label key or export, and no dashboard JSON or schema change. There are two behaviour notes for the changeset (patch, `@tileloom/react`):

- an empty `ActionError` now shows `actionFailed`;
- `labels.contextValue` may get a raw `$ctx` key in the wizard.

## Tests to add (in jsdom unless noted)

- **Part 1:**
  - The live region is empty right after edit mode starts mid-run.
  - After a success that ends while editing, Product is `''` both in edit mode and back in view, and there is no "Done".
  - After a rejection that ends while editing, the values are kept and nothing shows back in view.
  - The existing test at `FormTile.test.tsx:567` still passes.
- **Part 2:**
  - `ActionError('')`, `ActionError('', {})` and `ActionError('', { product: '' })` each show and announce `actionFailed`.
  - There is no "Try again" button, the values are kept and focus is unchanged.
- **Part 3:** two identical `formErrors` give one paragraph and one spoken sentence, and a `console.error` spy sees no key warning. Do the same for one field's duplicate messages.
- **Part 4:** with a saved `{ $ctx: 'shop.id' }` on a form input and on a data param:
  - "The page's shop.id" is selected and the sentence is shown.
  - There is no value box.
  - Save writes it unchanged, keeping a `default` when present.
  - Choosing "A value set here" shows the box, which is validated on Next and saved as a literal.
  - Choosing "Viewers fill it in" drops it.
  - Also run the "no `contextSchema`" variant.
- **Part 5:**
  - After Enter shows "Must be at most 20", typing a valid value removes the message with no blur.
  - Typing another invalid value updates the text.
  - Once cleared, emptying the field shows nothing until blur.
  - The pointer-shift itself can only be checked in a real browser. An optional Playwright check: measure the button's y, then mouse down and up on it once.

## Deliberately left out

- Announcing or showing the outcome of a run that ends while editing. It would reverse decision 79 and its test; this is the owner's call.
- Keeping the "not offered" option listed after the author switches away (it needs the saved bindings per row; decision 63 doesn't keep it either).
- Marking unoffered `$ctx` keys as errors. This applies to bindings made in code only; a schema-declared key that no longer fits is shown the same way.
- A new label for any of this.
- A Try again button for an empty `ActionError`.
- Trimming whitespace-only `ActionError` messages in core (the core actions entry has its own 1.5 kB budget; a follow-up).
- The lost click when a blur makes a message appear (see Part 5).
- The same duplicate-key pattern in the wizard's `schemaIssues` list (`AddWidgetDialog.tsx:651-655`, `key={issue}`); same one-line Set fix, as a follow-up.
- Any change to `runAction`, the core outcome shapes, the size budgets, or the styling or theme.

**Docs to update when building:** a new decision (193) in docs/decisions.md citing 63, 76, 77 and 79 and the measured bytes, plus ticking both ROADMAP items.
