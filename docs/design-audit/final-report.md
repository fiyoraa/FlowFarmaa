# Design pass 2: final report

Specification: `DESIGN.md` version 2. Work done on branch `design-pass-2`, not
merged. This is the closing record: what shipped, what the checks prove, what was
found and fixed at the end, and what is still open.

No screenshots were taken, saved, or viewed during the pass, and no browser
automation was installed for image capture. Every claim below is a command or a
test you can re-run. Visual judgement is left to the person reviewing in a
browser, and the lines that need it are marked `needs visual review`.

## What the pass did

The app moved from a flat, single-tone interface to one with an identity, depth,
motion, and three signature features, without touching the backend, the API
contracts, the schema, or any business rule.

| Step                     | What landed                                                                                                                                                                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Foundations            | Every colour, space, radius, shadow, and motion value as a CSS variable, exposed to Tailwind. IBM Plex Sans, Condensed, and Mono self-hosted. A gradient and shadow allowlist. A contrast test over the real token file.                                                                           |
| 2 Components             | Button, StatusBadge, SlaMeter, ThermalStrip, DepotPulse, DataTable, FilterChip, FormField, Dialog, Drawer, Toast with Undo, CommandPalette, EmptyState with illustrations, Skeleton, LiveDot, SplitView, Timeline, ChartFrame, and a dev gallery. Motion helpers, each with a reduced-motion path. |
| 3 Shell                  | An ink sidebar that collapses and remembers its state, a top bar with the depot pulse, a search trigger, notifications, a theme toggle, a user menu with Reset demo, and a slim dismissible demo bar. The command palette on Ctrl or Cmd K.                                                        |
| 4 Queue and verification | A split view with SLA meters, labelled safety badges, urgency sorting, keyboard shortcuts with a help overlay, a live indicator, and row-change highlights. Verification sits in the detail panel with safety as the focal point and a FEFO batch table.                                           |
| 5 Cold chain             | The strongest screen. A thermal strip with tick marks, a live marker, and a hatched out-of-range region. A live trace with an ice area fill, the safe band, and the excursion period hatched and labelled directly. An affected summary and per-batch Discard or Release dialogs.                  |
| 6 Analytics              | An attention strip with figures and sparklines in place of KPI tiles. Charts with a target line labelled at the edge and a one-sentence summary. A range control that remembers its choice.                                                                                                        |
| 7 Inventory and ledger   | Three right-aligned stock columns, a stock bar, an expiry badge with days left, a density toggle, and a movement hue in the append-only ledger.                                                                                                                                                    |
| 8 Patient, doctor, auth  | A five-step tracker, one next step and one action, a bottom tab bar at 390 px, a live safety panel beside the new prescription form, and a split sign-in with the demo accounts as the main element.                                                                                               |
| 9 Remaining pages        | Notifications with Undo on read, counter pickups with one named verb per booking, counters and slots with a pause that says what changes, and a formulary whose deactivate names the medication and repeats its verb. A route fade and a real radiogroup slot picker.                              |
| 10 Polish                | The self-critique below, a consistency sweep, three real fixes found at the end, and the documentation brought in line with the code.                                                                                                                                                              |

## Verification, all green

Run from the repository root on 2026-12-08.

| Check               | Command                                                         | Result                                                                                                                                         |
| ------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck           | `npm run typecheck`                                             | pass, API and web                                                                                                                              |
| Lint                | `npm run lint`                                                  | pass, zero warnings                                                                                                                            |
| Tests               | `npm test`                                                      | 106 API and 88 web tests pass                                                                                                                  |
| Sandbox build       | `VITE_DEMO_MODE=true npm run build --workspace=@flowfarmaa/web` | pass, fonts emitted, no third-party request                                                                                                    |
| Dash and copy rules | `design-system.test.ts`                                         | pass, no em dash or en dash anywhere scanned                                                                                                   |
| Contrast            | `contrast.test.ts`                                              | 34 token pairs meet WCAG in both themes                                                                                                        |
| Accessibility       | axe in `a11y`, `step9-pages-a11y`, and the keyboard flows       | clean on the shell, the primitives, the slot picker, and every page in its populated state                                                     |
| Utility classes     | `npm run check:classes --workspace=@flowfarmaa/web`             | all 110 classes exist in the built CSS                                                                                                         |
| 390 px layout       | `npm run check:overflow --workspace=@flowfarmaa/web`            | no horizontal overflow on 14 routes                                                                                                            |
| Runtime             | `npm run check:runtime --workspace=@flowfarmaa/web`             | 14 routes in both themes: tab title, one h1, tokens resolving, IBM Plex Sans loaded, no console error, no failed request                       |
| Bundle              | `node apps/web/scripts/bundle-size.mjs`                         | 251.2 kB gzipped JavaScript, 7.5 kB CSS, about 57 kB inside the 60 kB budget net of the 60 kB the guide asks to add over the measured baseline |

The dry run that measures the page title, the font, and the token resolution on
every route means the "the app still works" claim is not only a unit-test claim.

## The self-critique, and what it found

Scored against `DESIGN.md` sections 2, 4, and 12 from the code. Five weakest
points, with the file each lives in:

1. **The queue was mouse-only.** `pages/pharmacist/PharmacistQueuePage.tsx` drew
   each row as a `div` with an `onClick`. The shortcut help offered J, K, Enter,
   and V, and three of those four did nothing on a real keyboard and reached
   nothing a screen reader could announce. This is a real accessibility defect
   against lines 9 and 1. **Fixed:** each row is now a labelled `button` role with
   a tab stop, Enter and Space select it, an `aria-pressed` state, and a name that
   reads as "RX-2026-0101, Budi Santoso, Submitted. Verify." A test walks it.
2. **The queue rendered twice.** The same problem's cousin: the list was mounted
   once in the desktop split view and once in the narrow layout, hidden with
   `display: none`. A reader met every row twice and Tab stopped twice. **Fixed:**
   one list in the DOM, with the detail column appearing beside it only at xl.
   The Enter and V shortcuts no longer open a drawer on a wide screen where the
   detail is already visible. The floating Open control lost an X glyph that read
   like a Close button.
3. **Two controlled colours failed their own rule.** Measuring every pair found
   that dark `text-tertiary` on `action-subtle` was 4.35:1 (a selected row carries
   the patient MRN in tertiary), and light `ice` on the page was 2.92:1. Both are
   status-in-reverse: the values were wrong, not the rule. **Fixed:** dark
   `action-subtle` moved to `#182741` (4.74:1) and light `ice` to `#0A90AF`
   (3.42:1 on page, 3.74:1 on panel). Both pairs are locked in `contrast.test.ts`.
4. **The documentation had drifted from the code.** `docs/design-system.md` still
   described the previous pass: the `accent` token that no longer exists, a
   232 px sidebar that measures 240, a flat single-shadow elevation, 4 and 8 px
   radii, and three "deviations" that were not deviations. **Fixed:** every table
   is now the measured output of the real file, and the deviations list is seven
   rows that each say why they exist.
5. **Two primary actions bypassed the button.** `pages/doctor/DoctorPrescriptionsPage.tsx`
   had two hand-written anchors that lost the gradient, the press feedback, and
   the disabled rules. **Fixed:** a shared `ButtonLink` carries the same classes.

The two weakest lines left for the browser are 5 (could this belong to any
dashboard) and 12 (clear depth and hierarchy): a screenshot cannot stand in for a
person reading the screen, so both are `needs visual review`.

## What is not done

- **Screenshots.** None, by instruction. The review sheets say what to open and
  what to look for; the browser read is the reviewer's.
- **The client-side route fade was added late and touched the shell's fixed
  children.** The keyframe now ends at `transform: none` so a fixed child keeps the
  viewport as its containing block, but the combination has not been seen move on
  a phone. `needs visual review`, line 11.
- **Cold chain is never flagged in the queue.** The queue payload carries no
  cold-chain field, so the flag is hard-coded to false rather than faked. Fixing
  it needs an API field, which is out of scope for design work.
- **Control heights are still mixed.** 18 controls at 36 px, a few at 40 or 44 px
  in the patient and doctor flows. The v2 rules allow both, so each is a per-flow
  choice, but they have not all been walked in a browser.
- **Two off-scale spacing families remain.** The half steps (`gap-1.5`, `mt-0.5`)
  sit where the scale cannot express a 2 px optical gap between an icon and its
  label or inside a badge; they are documented as the only exception, not removed.
- **No live database was exercised.** The sandbox seeds fictional data, and the
  real API is unreachable here without local Postgres and MongoDB. The flows were
  walked through the sandbox and through tests, not against a live database.

## Merge checklist

- [ ] Branch `design-pass-2` is up to date with `main` and the checks run again
      after the rebase.
- [ ] CI is green on the branch: typecheck, lint, tests, build, and the three
      browser probes.
- [ ] The GitHub Pages sandbox build opens, signs in from the demo account list,
      and the "Simulate fridge failure" control raises an excursion on Cold chain.
- [ ] A person has opened the screens listed under "Manual visual review" below
      and recorded the rubric lines marked `needs visual review`.
- [ ] `docs/design-audit/final-report.md` and `progress.md` are on the branch.
- [ ] No `.env`, key, or token is committed.
- [ ] Merge as one branch, or squash, whichever the repository prefers. Nothing
      in the pass depends on the commit boundary.

## Manual visual review

Open `npm run dev --workspace=@flowfarmaa/web` with `VITE_DEMO_MODE=true`, sign in
from the demo list, and check:

1. **Prescription queue** as pharmacist Maya Putri. The most urgent prescription
   and its risks should be readable from the list without opening it. Tab should
   reach each row once, and J, K, V, and ? should work.
2. **Verification** inside the queue's detail panel. Safety should be the first
   thing the eye lands on, the override field should appear only when blocked, and
   the FEFO split should mark the first-to-expire batch.
3. **Cold chain** as pharmacy admin Rina Kusuma. Press "Simulate fridge failure"
   and watch FRIDGE-A2 leave range: the strip, the trace, and the affected summary
   should rise together, and reduced motion should show it instantly.
4. **Analytics**. The attention strip should lead, the waiting-time chart should
   label its target at the edge, and the range control should still be set on
   return.
5. **Patient at 390 px** as Budi Santoso. One next step, one action, the tracker,
   the slot picker's arrow keys, and the bottom tab bar.
6. **Sign in at 390 px and 1440 px** in both themes. The demo accounts should be
   the main element, and the brand panel should be hidden on the phone.

Score each screen with the rubric in `DESIGN.md` section 12 and note the lines
marked `needs visual review`. Record the findings in a new sheet under
`docs/design-audit/`.
