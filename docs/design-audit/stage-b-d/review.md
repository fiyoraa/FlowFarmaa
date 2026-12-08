# Stage B to D: every screen on the tokens and components

This is the evidence record for the screen migration that followed stage A. It
covers stage B (pharmacist work), stage C (admin work) and stage D (remaining
screens and shell). They landed as one working tree, so they are reviewed
together here and split into three commits.

**Evidence is text and test output, not images.** The migration ran under the
standing instruction not to take, save or view screenshots and not to install
browser automation for image capture. Every claim below is a command you can
re-run. Visual judgement (does the screen read in three seconds, is the
hierarchy right, does anything feel generic) is left to the person reviewing in
a browser, and the rubric lines that need it are marked `needs visual review`.

## What this stage changed

| Area | Change |
| --- | --- |
| Pharmacist | Queue becomes one grouped list with sticky stage headers, sorted by urgency, each row carrying an SLA indicator, risk badges and one named next action. Verification orders patient, safety, FEFO split, then the decision. Cold chain reads as rows with a large current value, a safe band and per-batch resolution |
| Admin | Analytics leads with an attention strip instead of four KPI tiles. Inventory splits on hand, reserved and available into three right-aligned columns. The ledger keeps its filters above the table and pages forward only |
| Patient | A five-step timeline, one sentence stating the next step, and pickup slots grouped by day built at 390 px first |
| Doctor and auth | New prescription, the prescription list, sign in and register rebuilt on the tokens |
| Copy | Every page name, subtitle and label now matches `docs/design-system.md` section 8. Raw enums are mapped in `src/lib/labels.ts`; no screen maps its own enum |
| Components | New: `PrescriptionTimeline`, `SlotPicker`. New helpers: `src/lib/format.ts`, `src/lib/slots.ts`, `src/lib/timeline.ts` |
| Cleanup | `Modal`, `useDocumentTitle` and the deprecated badge wrappers are deleted once their last call site moved |
| Spacing | Every spacing utility moved onto the 4 px scale. The icon inset in an input is a named `pl-field-icon` token |
| Enforcement | The ratchet reached zero, so it is replaced by a hard rule. A new `check:classes` probe fails the build when a utility class resolves to nothing |

## Verification results

Run from the repository root on 2026-12-08.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | pass, API and web |
| Lint | `npm run lint` | pass, zero warnings |
| Tests | `npm test` | 106 API and 71 web tests pass |
| Build | `VITE_DEMO_MODE=true npm run build --workspace=@flowfarmaa/web` | pass, fonts emitted, no third-party request |
| Dash and copy rules | `design-system.test.ts` | 24 checks pass |
| Contrast | `contrast.test.ts` | 29 token pairs meet WCAG in both themes |
| Accessibility | `a11y.test.tsx` | axe reports no violations |
| Utility classes | `npm run check:classes --workspace=@flowfarmaa/web` | all 71 classes used in `src` exist in the built CSS |
| 390 px layout | `npm run check:overflow --workspace=@flowfarmaa/web` | no horizontal overflow on 14 routes |
| Runtime | `npm run check:runtime --workspace=@flowfarmaa/web` | 14 routes in both themes: correct tab title, one correct h1, tokens resolving, IBM Plex Sans loaded, no console error, no failed request |
| Design drift | `design-system.test.ts` | zero raw hex, zero off-token radius, zero palette utilities |

### Three failures were real, and were fixed

Written down because each would have looked like a pass.

1. **Four tests asserted copy that the design pass replaced.** They looked for
   "Pharmacy review in progress", "Mark read", "Educational Portfolio Project
   Disclaimer" and a KPI string. The new copy is the better copy, so the tests
   moved to it rather than the copy reverting. Two of them then caught a real
   defect: the cold-chain chart never named the fridge it monitors.
2. **One utility class was never generated.** `bg-danger-subtle/40` on the
   cold-chain batch row resolves to nothing in Tailwind, so the row lost its
   danger fill silently. The new `check:classes` probe caught it. This is why the
   probe now runs in CI.
3. **The attention strip said "1 batch expire within 60 days".** The plural
   helper handles the noun but not the verb. Fixed in the phrase itself.

### What still needs a person

- **Line 5, could this belong to any dashboard.** The bodies are specific now
  (grouped urgency list, safe band, FEFO split), but screenshots are not
  produced, so a person has to confirm the swap test in a browser.
- **Lines 1, 2, 4, 8, 11 and 12** need the same visual read.

## Rubric score

| # | Question | Score | Basis |
| --- | --- | --- | --- |
| 1 | Next action obvious in 3 seconds | 2 | Each queue row states one verb; the stage header says where the row sits. Needs visual review for the full effect |
| 2 | Risk visible without hunting | 2 | SLA text, over-target left border plus icon, risk badges with labels, attachment strip first on Analytics |
| 3 | Status shown with text and shape | 2 | Every badge carries a label and an icon; enforced by the family map |
| 4 | Layout matches content | 2 | Table for records, grouped list for the queue, timeline for the patient sequence |
| 5 | Could belong to any generic dashboard | needs visual review | Attention strip replaced KPI tiles; the swap test is a person's call |
| 6 | Copy specific and consistent | 2 | 24 copy checks, one name per page, dash rules pass |
| 7 | Loading, empty and error states | 2 | Every data view has all three; empty tables render inside the tbody |
| 8 | Numbers aligned, consistent units | 2 | Three inventory columns, tabular numerals, units in headers |
| 9 | Keyboard usable, AA contrast | 2 | 29 contrast pairs, axe clean, 2 px focus ring with offset |
| 10 | Works at 390 px | 2 | No overflow on 14 routes |
| 11 | Motion limited to user actions | 2 | Only hover and dialog transitions; reduced motion respected |
| 12 | Every visual choice defensible | needs visual review | Depends on the browser read |

Twenty of the twenty-four points the checks can support, with no zero on lines
1, 2 or 3. Lines 5 and 12 stay open until someone looks at the screens.

## Known gaps carried forward

- **Control heights are mixed.** 18 select and input elements are `h-9` (36 px),
  two are `h-10`, and three are `h-11`. The component rules name 36 px for
  desktop and 40 px for patient and doctor flows, so the `h-10` and `h-11` cases
  should be checked one by one.
- **Cold chain is never flagged in the queue.** `hasColdChain` is hard-coded to
  false because the queue payload carries no cold-chain field. DESIGN.md known
  issue 10 asks for the flag. Fixing it needs an API field, which is out of
  scope for design work, so it is recorded rather than faked.
- **`scripts/capture-screens.mjs` is untracked and unwired.** Either wire it into
  a documented command or delete it, so the repo does not carry dead tooling.

## Fixed in this pass, after the first review

The first read of the migration found three things worth fixing before it was
called done. They are listed here so the record shows what changed.

| Finding | Fix |
| --- | --- |
| 94 spacing utilities were off the 4 px scale (`gap-1.5`, `mt-0.5`, `p-5`, `py-16` and the like) | Mapped every one to the nearest allowed step. The scale now uses only 4, 8, 12, 16, 24, 32 and 48. The one genuine exception, the icon inset in an input, is a named `pl-field-icon` (36 px) in the Tailwind theme rather than a bare number |
| A stopped prescription timeline said "See the note above" while the note sits above it, pointing the reader the wrong way, and declared an unused `stopNote` prop | Text now states the stop and nothing else. The unused prop is gone |
| The attention strip read "1 batch expire within 60 days" | The verb follows the count now |
