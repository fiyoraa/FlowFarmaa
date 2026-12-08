# Step 9: the remaining pages

This is the evidence record for step 9 of design pass 2: notifications,
counter pickups, counters and slots, and drug formulary, plus the route
transition and the keyboard flow tests. It follows stage A and stages B to D,
and carries the same standing rule as those sheets.

**Evidence is text and test output, not images.** No screenshots were taken,
saved or viewed, and no browser automation was installed for image capture.
Every claim below is a command you can re-run. Visual judgement is left to the
person reviewing in a browser, and the rubric lines that need it are marked
`needs visual review`.

## What changed

| Area               | Change                                                                                                                                                                                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Notifications      | Unread rows carry a bell icon, a type badge and a quiet reading order. "Mark as read" raises a toast with Undo that calls `markAsUnread`; "Mark all as read" reports the count through the plural helper. Unread-only filter with a count, empty state per filter          |
| Counter pickups    | One card per booking stating the code, status, prescription link, window and counter. An at-risk booking has a left danger bar, a "At risk" badge and the reason in words. The next action is one named verb: "Check in patient" or "Complete pickup". Status filter chips |
| Counters and slots | Two sections. Slots show date, window, counter, booked of capacity, places left as a badge, and an open or paused badge, with a per-slot pause that names what changes                                                                                                     |
| Drug formulary     | Table with a stock-style layout: SKU in mono, medication with form, strength and class underneath, flags as badges, reorder level and unit price right-aligned. Deactivate opens a dialog that names the medication and repeats the verb                                   |
| Route transition   | The shell keys the content on the pathname so the existing `route-enter` fade runs once per navigation                                                                                                                                                                     |
| Slot picker        | A custom radiogroup with native keyboard behaviour: one tab stop, arrow keys move and select, Home and End jump                                                                                                                                                            |
| Tests              | Three keyboard flows (sign in, verify, book a slot) and a page-level axe run for each of the four remaining pages                                                                                                                                                          |

## Verification results

Run from the repository root on 2026-12-08.

| Check               | Command                                                         | Result                                                                                                                                   |
| ------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck           | `npm run typecheck`                                             | pass, API and web                                                                                                                        |
| Lint                | `npm run lint`                                                  | pass, zero warnings                                                                                                                      |
| Tests               | `npm test`                                                      | 106 API and 82 web tests pass                                                                                                            |
| Build               | `VITE_DEMO_MODE=true npm run build --workspace=@flowfarmaa/web` | pass, fonts emitted, no third-party request                                                                                              |
| Dash and copy rules | `design-system.test.ts`                                         | pass                                                                                                                                     |
| Contrast            | `contrast.test.ts`                                              | 29 token pairs meet WCAG in both themes                                                                                                  |
| Accessibility       | `a11y-helpers.ts` axe runs                                      | clean on the shell, the primitives, the slot picker, and all four step 9 pages with data                                                 |
| Utility classes     | `npm run check:classes --workspace=@flowfarmaa/web`             | all 110 utility classes used in `src` exist in the built CSS                                                                             |
| 390 px layout       | `npm run check:overflow --workspace=@flowfarmaa/web`            | no horizontal overflow on 14 routes                                                                                                      |
| Runtime             | `npm run check:runtime --workspace=@flowfarmaa/web`             | 14 routes in both themes: correct tab title, one correct h1, tokens resolving, IBM Plex Sans loaded, no console error, no failed request |
| Bundle              | `node apps/web/scripts/bundle-size.mjs`                         | 249.5 kB gzipped JavaScript, 7.5 kB CSS; plus 0.7 kB this step                                                                           |

### What needs a person

- **Line 1, is the next action obvious.** Pickups show one verb per booking and
  the formulary's actions name their medication, but a person should confirm the
  reading order in a browser.
- **Line 5, could this belong to any dashboard.** The screens are table- and
  card-based, which is specific to pharmacy records; the swap test stays a
  person's call.
- **Lines 2, 8, 12 and 13** need the same visual read.

## Rubric score

Scored per screen; the four screens share one set of patterns.

| #   | Question                              | Score               | Basis                                                                                                                             |
| --- | ------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Next action obvious in 3 seconds      | 2                   | One primary action per booking; the formulary dialog repeats its verb                                                             |
| 2   | Risk visible without hunting          | 2                   | At-risk booking has a danger bar, a labelled badge and the reason; low stock surfaces through the depot pulse and formulary flags |
| 3   | Status shown with text and shape      | 2                   | Every badge has an icon or label; at-risk adds a left bar and a badge                                                             |
| 4   | Layout matches content                | 2                   | Table for the formulary, cards for bookings, two sections for counters and slots                                                  |
| 5   | Could belong to any generic dashboard | needs visual review | Table and card patterns are specific; the browser read decides                                                                    |
| 6   | Copy specific and consistent          | 2                   | Copy checks pass; "Mark as read" and "Mark all as read" are distinct verbs                                                        |
| 7   | Loading, empty and error states       | 2                   | Every data view has all three, and the empty copy says when data appears                                                          |
| 8   | Numbers aligned, consistent units     | 2                   | Reorder level, price, booked and capacity right-aligned and tabular                                                               |
| 9   | Keyboard usable, AA contrast          | 2                   | Three keyboard flows pass, slot radiogroup behaves natively, axe clean                                                            |
| 10  | Works at 390 px                       | 2                   | No overflow on 14 routes                                                                                                          |
| 11  | Motion explains change                | 2                   | Route fade only; reduced motion switches it off                                                                                   |
| 12  | Clear depth and hierarchy             | 2                   | Panel surface, raised dialogs, one focal object per section. Needs visual review                                                  |
| 13  | Intensity proportional to state       | 2                   | At-risk and paused states rise; the calm list stays quiet                                                                         |
| 14  | Every visual choice defensible        | needs visual review | Depends on the browser read                                                                                                       |

## Known gaps carried forward

- **Control heights are still mixed.** The stage B to D sheet already records
  18 controls at `h-9`, two at `h-10` and three at `h-11`. They are not changed
  here, because touching them would move layout on screens this step did not
  own. Step 10's consistency sweep decides each one against the flow it serves.
- **Cold chain is never flagged in the queue.** Unchanged from the previous
  sheet: the queue payload has no cold-chain field, so fixing it needs an API
  change that is out of scope for design work.
- **No destructive guard on deactivate beyond the dialog.** It is reversible in
  the database (reactivate is not exposed), so the dialog states the consequence
  rather than offering Undo. Matches the rule that stock and safety actions do
  not offer Undo; a person may still want a reactivate path recorded as a product
  decision.
