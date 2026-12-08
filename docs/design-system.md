# FlowFarmaa design system

This is the working reference for UI work in `apps/web`. `DESIGN.md` at the repo root is the brief and the authority on intent. This file is the implementation: the exact tokens, the exact component rules, and the list of places where the build intentionally differs from the brief and why.

Read `DESIGN.md` first. When the two disagree on a value, this file wins for code and the disagreement is listed in section 12.

---

## 1. How to use this file

1. Pick the token, never the raw value. No hex, no `teal-600`, no `rounded-xl` outside the token set.
2. Reach for a component in section 6 before writing markup. If none fits, add one here in the same change.
3. Map every enum through section 7. No raw status value reaches the screen.
4. Use the copy rules in section 10. Then run `npm run test --workspace=@flowfarmaa/web`, which fails the build on an em dash or en dash.
5. Score the screen with the rubric in `DESIGN.md` section 12 before calling it done.

Scope note: UI only. No change to API contracts, Prisma or Mongoose models, or business rules.

---

## 2. Direction

One sentence: a calm clinical operations console. Quiet surfaces, strong typography, dense ordered information, and color reserved for meaning. The cold chain monitor is the only screen that earns visual drama.

Default theme is light. Dark is an option behind the top-bar toggle. Clinical work happens under bright light in a hospital.

What that rules out, and what we do instead:

| Ruled out                                | Ruled in                                                                                        |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Four equal KPI tiles                     | An attention strip: the two or three things that need action, each linking to where it is fixed |
| Equal-width kanban columns               | One grouped list with sticky stage headers, sorted by urgency                                   |
| One action color on everything           | Action blue for primary actions and selection. Status colors only for status                    |
| Rounded cards with an icon in the corner | A table for records, a card for a distinct object, a timeline for a sequence                    |
| Decorative icons and number markers      | Icons only where they carry meaning, numbers only on real sequences                             |

---

## 3. Color tokens

Defined once in `apps/web/src/styles/tokens.css` as CSS custom properties on `:root` and `[data-theme="dark"]`, then exposed to Tailwind as semantic names in `tailwind.config.js`. Components use the Tailwind names, never the hex. `<html>` carries both `data-theme` and the legacy `class="dark"`, so semantic tokens and any remaining `dark:` variants agree. The measured figures below are asserted by `src/__tests__/contrast.test.ts` against the real file.

Light theme, measured against the surface each foreground sits on:

| Tailwind token    | Hex       | Contrast on panel | Contrast on page | Use                                           |
| ----------------- | --------- | ----------------- | ---------------- | --------------------------------------------- |
| `surface-page`    | `#F2F5F9` |                   |                  | App background                                |
| `surface-panel`   | `#FFFFFF` |                   |                  | Panels, tables, dialogs                       |
| `surface-subtle`  | `#E9EEF5` |                   |                  | Table headers, hover rows, inset areas        |
| `border`          | `#DCE3EC` | 1.29              | 1.18             | Hairline dividers and panel outlines          |
| `border-strong`   | `#757F94` | 4.02              | 3.68             | Control outlines on inputs and selects        |
| `text-primary`    | `#0F1B2D` | 17.28             | 15.81            | Main text                                     |
| `text-secondary`  | `#46536A` | 7.76              | 7.10             | Supporting text                               |
| `text-tertiary`   | `#5B687E` | 5.64              | 5.15             | Captions and units                            |
| `action`          | `#2152E0` | 6.27              | 5.74             | Primary buttons, links, focus ring, selection |
| `action-hover`    | `#1B44BD` | 8.05              | 7.36             | Primary button hover                          |
| `action-subtle`   | `#E6EDFD` |                   |                  | Selected row, selected tab, active nav item   |
| `action-contrast` | `#FFFFFF` | 6.27              | 6.27             | Text and icons on the action fill             |
| `ice`             | `#0A90AF` | 3.74              | 3.42             | Live traces and markers (graphics only, 3:1)  |
| `ice-subtle`      | `#DDF4FA` |                   |                  | Safe band and area fill base                  |
| `ok`              | `#167A4D` | 5.35              | 4.89             | Safe, available, within target                |
| `ok-subtle`       | `#E3F5EB` |                   |                  | Ok badge background                           |
| `warn`            | `#8A5300` | 6.33              | 5.79             | Near limit, low stock, expiring               |
| `warn-subtle`     | `#FFF1D0` |                   |                  | Warn badge background                         |
| `danger`          | `#B3261E` | 6.54              | 5.98             | Over target, quarantined, excursion, blocked  |
| `danger-subtle`   | `#FDE9E7` |                   |                  | Danger badge and callout background           |
| `danger-contrast` | `#FFFFFF` | 6.54              | 6.54             | Text on the danger fill                       |
| `ink-text`        | `#E7EEF9` | 14.71             | 14.71            | Text on the ink sidebar                       |
| `ink-muted`       | `#A9B8D0` | 8.55              | 8.55             | Secondary text on the ink sidebar             |

Dark theme:

| Tailwind token    | Hex       | Contrast on panel | Contrast on page | Use                                    |
| ----------------- | --------- | ----------------- | ---------------- | -------------------------------------- |
| `surface-page`    | `#0A1220` |                   |                  | App background                         |
| `surface-panel`   | `#101B2E` |                   |                  | Panels, tables, dialogs                |
| `surface-subtle`  | `#1A2A44` |                   |                  | Headers, hover rows, inset areas       |
| `border`          | `#243552` | 1.40              | 1.52             | Hairline dividers and outlines         |
| `border-strong`   | `#6A7D9D` | 4.13              | 4.49             | Control outlines                       |
| `text-primary`    | `#E6ECF5` | 14.51             | 15.78            | Main text                              |
| `text-secondary`  | `#A9B6CB` | 8.41              | 9.14             | Supporting text                        |
| `text-tertiary`   | `#8392AA` | 5.46              | 5.94             | Captions and units                     |
| `action`          | `#7FA2FF` | 6.99              | 7.60             | Primary, links, focus, selection       |
| `action-hover`    | `#A8BEFF` | 9.42              | 10.24            | Primary button hover                   |
| `action-subtle`   | `#182741` |                   |                  | Selected row, selected tab, active nav |
| `action-contrast` | `#070D18` | 7.89              | 7.89             | Text on the action fill                |
| `ice`             | `#3CC8E8` | 8.72              | 9.48             | Live traces and markers                |
| `ice-subtle`      | `#10303B` |                   |                  | Safe band and area fill base           |
| `ok`              | `#4FCB8E` | 8.43              | 9.16             | Safe, available                        |
| `ok-subtle`       | `#0F2D22` |                   |                  | Ok badge background                    |
| `warn`            | `#F0B94A` | 9.64              | 10.48            | Expiring, low stock                    |
| `warn-subtle`     | `#35290D` |                   |                  | Warn badge background                  |
| `danger`          | `#FF8B7E` | 7.59              | 8.25             | Over target, quarantined, excursion    |
| `danger-subtle`   | `#3A1512` |                   |                  | Danger badge and callout background    |
| `danger-contrast` | `#070D18` | 8.56              | 8.56             | Text on the danger fill                |
| `ink-text`        | `#E6ECF5` | 16.37             | 16.37            | Text on the ink sidebar                |
| `ink-muted`       | `#93A3BD` | 7.61              | 7.61             | Secondary text on the ink sidebar      |

Every body-text pair is at or above 4.5:1. Every control outline, `border-strong`, is at or above 3:1, which is what WCAG 2.2 SC 1.4.11 asks for. `border` is a hairline divider only and is never the sole indicator of a control's boundary.

### 3.1 Rules

- The action colour is never a status colour. A green button is never "done"; a red button is never "bad data".
- Status is never color alone. Every status carries an icon and a text label.
- Danger red is reserved for out-of-range data and destructive actions. It is not an emphasis color.
- No raw hex in components. The enforcement test in section 9 allows raw hex only in `src/styles/tokens.css` and `src/lib/chart-theme.ts`.

---

## 4. Typography

**IBM Plex Sans** for interface text and **IBM Plex Sans Condensed** for page titles and large figures. **IBM Plex Mono** for identifiers only: batch numbers, MRN, prescription numbers, booking codes, SKU, fridge codes. Self-hosted through `@fontsource` so the GitHub Pages build makes no third-party font request.

| Utility                 | Font      | Size / line height | Weight       | Use                                                     |
| ----------------------- | --------- | ------------------ | ------------ | ------------------------------------------------------- |
| `text-page-title`       | Condensed | 28 / 34            | 600          | Page title in the top bar                               |
| `text-section-title`    | Sans      | 18 / 26            | 600          | Panel and section headings                              |
| `text-subsection-title` | Sans      | 14 / 20            | 600          | Named group inside a panel                              |
| `text-body`             | Sans      | 14 / 20            | 400          | Body and table text                                     |
| `text-emphasis`         | Sans      | 14 / 20            | 600          | The cell that matters in a table row                    |
| `text-caption`          | Sans      | 12 / 16            | 400          | Captions, helper text, units                            |
| `text-figure`           | Condensed | 28 / 32            | 600, tabular | The one large number in an attention row or fridge tile |
| `text-figure-lg`        | Condensed | 40 / 44            | 600, tabular | The current temperature on a cold-chain panel           |

Rules:

- `font-variant-numeric: tabular-nums` on every number that sits in a column, every counter, every chart axis.
- Sentence case for every heading, label, button, and badge. No `uppercase`, no `tracking-`, no spaced eyebrow text.
- Line length under about 70 characters for any paragraph.
- No weight below 400 in UI text.

---

## 5. Spacing, radius, elevation, motion

**Spacing.** 4 px base. The scale in use is `1` (4), `2` (8), `3` (12), `4` (16), `5` (20), `6` (24), `8` (32), `12` (48). Tighter groups keep 4 and 8 inside them; groups sit 24 to 32 apart. Nested control internals (a badge inside a line of text, the gap between an icon and its label, a count bubble's side padding) use the half steps `0.5` (2) and `1.5` (6) because the scale cannot express a 2 px optical gap. Those half steps are the only exception and never appear on a layout container. Panel padding is `4` (16) on phones and `6` (24) above 640 px. Dense table cell padding is `px-3 py-2` (12 / 8). Page gutter is `4` (16) on phones, `6` (24) above 640 px.

**Radius by role.**

| Role                       | Radius  | Tailwind                                        |
| -------------------------- | ------- | ----------------------------------------------- |
| Buttons, inputs            | 8 px    | `rounded-control`                               |
| Badges                     | 6 px    | `rounded-badge`                                 |
| Filter chips               | pill    | `rounded-full`                                  |
| Panels, cards              | 12 px   | `rounded-panel`                                 |
| Dialogs, drawers           | 16 px   | `rounded-dialog`                                |
| Table cells inside a panel | 0       | none                                            |
| Count bubbles and avatars  | 9999 px | `rounded-full` (circles and count bubbles only) |

**Elevation.** Four layers, each a tinted-ink shadow, never coloured and never neon.

| Layer   | Token            | Use                                                                   |
| ------- | ---------------- | --------------------------------------------------------------------- |
| Page    | none             | The page background                                                   |
| Rest    | `shadow-rest`    | Panels: a `border`, `shadow-rest`, and the `panel-highlight` top edge |
| Raised  | `shadow-raised`  | The selected card or the active row group on scroll                   |
| Overlay | `shadow-overlay` | Menus, dialogs, drawers, the command palette, toasts                  |

Dark theme relies on border and a one-step lighter surface per layer rather than a heavy shadow.

**Row height.** 44 px comfortable and 36 px compact in tables. 40 px minimum for a navigation item. 44 px minimum where a row or control is a touch target.

**Motion.** 120 ms for hover, press and focus; 200 ms for state changes, menus and toggles; 320 ms for drawers, dialogs and route transitions; 600 ms for a chart drawing once on load. Ease-out for entry. Motion only explains a change: no scroll-triggered animation, no looping decoration, no hover lift on every card. A row update is a brief highlight, not a permanent tint. Every animation has a reduced-motion path that switches to instant or opacity only.

---

## 6. Components

Each block gives the anatomy, the states, and the rule that must not be broken.

### Button

Three levels. One primary per view.

| Level       | Look                                                                                                         | Use                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Primary     | Filled `action`, `action-contrast` text, `rounded-control`, height 36 px (40 px in patient and doctor flows) | The single next action for this view               |
| Secondary   | 1 px `border-strong` outline, `text-primary`, transparent fill                                               | Supporting actions: Reject, Cancel, Pause slot     |
| Tertiary    | Text only, `action`                                                                                          | Inline navigation: Back to queue, View items       |
| Destructive | Filled `danger` or outlined in `danger`, always opens a confirmation dialog                                  | Discard batch, Cancel booking, Reject prescription |

Rules:

- The label states the result. "Verify and reserve stock", not "Submit". "Dispense medication", not "Continue".
- A disabled primary says why in adjacent text, never only by fading. For example, the controlled-drug dispense button sits above the line "A second pharmacist must approve before dispensing."
- Loading state replaces the label with a progress verb ("Verifying and reserving") and keeps the width stable.

### StatusBadge

Anatomy: optional 12 px icon, label, `rounded-badge`, 24 px tall, 8 px horizontal padding, `text-caption` sized at 12 px, foreground on its subtle background.

Allowed status families and what they mean:

| Family  | Foreground / background             | Icon                    | Examples                                                          |
| ------- | ----------------------------------- | ----------------------- | ----------------------------------------------------------------- |
| Ok      | `ok` / `ok-subtle`                  | Check or circle-check   | Within range, Available, Ready for pickup                         |
| Warn    | `warn` / `warn-subtle`              | Triangle-alert          | Expiring in 45 days, Low stock, Near target, No-show              |
| Danger  | `danger` / `danger-subtle`          | Octagon or circle-alert | Out of range, Quarantined, Over target, Needs attention, Rejected |
| Neutral | `text-secondary` / `surface-subtle` | none                    | Dispensed, Cancelled, Expired, Inactive                           |

Rules:

- Stage is never a badge. A row under the "Submitted" stage header does not repeat "Submitted". The prescription timeline carries stage instead.
- Risk-only by default. Availability of stock is a status, so Available, Low stock, and Stock out are badges. "Compounded" is a fact about the prescription, so it is caption text at the end of the row, not a badge.
- One family per concept across the app. "Ready for pickup" is Ok everywhere. "Needs attention" is Danger everywhere.

### FilterChip

A labelled count that is also the filter. `Submitted 1`, `Needs attention 1`, `Over target 2`. Height 32 px, `rounded-control`. Selected is `action-subtle` with `action` text and a 1 px `action` outline. Unselected is `surface-panel` with `border`. No status hue on chips; a chip may carry one small status dot when it stands for a risk category.

### StageHeader

Sticky header inside a grouped list. `text-subsection-title` label, count in `text-tertiary`, a 1 px bottom border. When the stage is empty, the header stays and the line below it reads "Nothing in preparation." not a card, not a gap.

### SlaIndicator

Shows elapsed time, target, and difference as text, with an icon and a left border on the row.

- Within target: `text-secondary`, no icon, for example "24 min, 6 min to spare".
- Near target (80 percent of target or more): `warn` text, triangle-alert icon, "28 min, 2 min left".
- Over target: `danger` text, circle-alert icon, left 3 px `danger` border on the row, "72 min, 42 over target".

Numbers are tabular. Units are always minutes, written `min` (see section 10).

### DataTable

- Sticky header row, `surface-subtle` background, `text-caption` labels in `text-secondary`.
- 40 px rows, no zebra striping, hover on `surface-subtle`.
- Text left aligned. Numbers right aligned. Units live in the column header, not in every cell.
- Identifiers in mono: batch number, MRN, prescription number, booking code, SKU.
- Rows that act as links get a visible focus ring and are reachable by keyboard.
- Empty state renders inside the table body as one row, never as a detached box.
- On widths under 900 px the table scrolls inside its own container, with the batch or prescription identifier column pinned left.

### SlaTimer inside a table cell

Same rules as `SlaIndicator`, no icon duplication: icon at the left of the text, difference phrase after the elapsed time.

### FormField

- Label above the control, `text-body`, `text-primary`. Required fields say "required" in the label text. No asterisk-only marking.
- Control outline is `border-strong` at rest, `action` at focus with a 2 px offset focus ring, `danger` when invalid.
- Helper text only when the field needs it, `text-caption`, `text-tertiary`.
- Inline validation sits directly under the field, plain language, announced through `aria-describedby` and `role="alert"`.
- Keyboard order matches visual order.

### Dialog

- Used for confirmation and short forms only.
- Title names the object: "Discard batch INS-2026-A1". Primary button repeats the verb: "Discard 6 units".
- The confirmation body states the quantity and the consequence in one sentence.
- Escape closes. Focus is trapped inside while open and returns to the trigger on close.
- `aria-labelledby` points at the instance's own title id, never a shared id.

### InlineBanner

A full-width callout inside the content column, `rounded-panel`, 1 px border in the status color, `*-subtle` background, icon at the left, one sentence, optional one action on the right.

- Danger banners state the block, the cause, and the next step in that order.
- No banner holds developer notes. No permanent note on every page.

### Toast

- Confirms what happened using the button's verb: "Prescription verified", "Slot booked for 16:00 at counter CTR-A1".
- Errors stay until dismissed and say what to do: "Could not save the batch. Check your connection and try again."
- One toast region per app shell, bottom right on desktop, bottom on phones. No exclamation marks.

### EmptyState

One sentence about what is missing, one sentence about when it will appear, at most one action, and a geometric spot illustration in ink and ice (vial, blister pack, thermometer, clipboard). No mascots, no stock art. Example: "No prescriptions waiting. New prescriptions appear here as doctors submit them."

### Skeleton

For tables and charts on first load. Same dimensions as the loaded content so the layout does not shift. Pulses only under `prefers-reduced-motion: no-preference`.

### PageHeader

Top bar of the app shell: `text-page-title`, one optional `text-caption` line that says what the page covers, then a "Updated 14:02" stamp on auto-refreshing screens. The title matches the navigation label exactly. No subtitle about the stack, the database, or the polling interval.

### DemoBar

A 32 px dismissible strip, one sentence: "Demo mode. All data is fictional and stays in your browser." It appears once per session and holds no controls. The simulation control lives on Analytics and Cold chain. Reset demo lives in the user menu.

### AttentionStrip

Replaces KPI tiles on admin and pharmacist overview screens. Two or three items, each a link: a count, a plain-language phrase, and the destination.

```
3 prescriptions over target                 Review queue
1 drug below reorder level, 2 batches       Check inventory
expiring within 60 days
1 open cold-chain excursion                 Open cold chain
```

One line when nothing needs attention: "Nothing needs attention today."

### Timeline

A five-step tracker for the patient prescription view: current step emphasised in text and shape, past steps checked, future steps muted, a progress line that fills. At 390 px it becomes a vertical list of five rows so nothing scrolls sideways.

### FefoTable

Small table inside the verification screen. Columns: Batch (mono), Expiry, Reserved, Location. Numbers right aligned. Total row when more than one batch is used. A shortfall line replaces the total in `danger` when the quantity cannot be met.

### FridgeRow

One panel per refrigerator: code in mono, name as secondary text, current temperature at `text-figure-lg` with tabular numerals, a thermal strip with the safe band, tick marks and a live marker, a status badge with text ("Out of range for 12 min"), and the last reading time. Beyond the safe range the strip is hatched. Below, a live trace with an ice area fill, the safe band, and the excursion period hatched and labelled directly. Clicking a panel selects that fridge for the chart. Status is never colour alone.

### ChartFrame

The wrapper every chart uses. Title, optional subtitle, optional action in the header, a bounded plot area, and a one-sentence text summary underneath. Axis dates as "Dec 4", times as "18:46", four to six ticks. Target lines labelled at the right edge of the plot, never on top of the data. Charts draw once on load over 600 ms and show the final state under reduced motion. Summary example: "Waiting time stayed within 30 min on 9 of 14 days."

### EnumLabel maps

One module, `src/lib/labels.ts`, converts every enum to a human string. Components import from it. No component renders a raw enum.

---

## 7. Enum to label map

| Enum                 | Human label      | Badge family                      |
| -------------------- | ---------------- | --------------------------------- |
| `SUBMITTED`          | Submitted        | Neutral (stage header, not badge) |
| `VERIFIED`           | Verified         | Neutral                           |
| `PREPARING`          | Preparing        | Neutral                           |
| `READY`              | Ready for pickup | Ok                                |
| `DISPENSED`          | Dispensed        | Neutral                           |
| `NEEDS_ATTENTION`    | Needs attention  | Danger                            |
| `REJECTED`           | Rejected         | Danger                            |
| `CANCELLED`          | Cancelled        | Neutral                           |
| `EXPIRED`            | Expired          | Neutral                           |
| `AVAILABLE`          | Available        | Ok                                |
| `QUARANTINED`        | Quarantined      | Danger                            |
| `DEPLETED`           | Depleted         | Neutral                           |
| `CONFIRMED`          | Confirmed        | Neutral                           |
| `CHECKED_IN`         | Checked in       | Neutral                           |
| `COMPLETED`          | Completed        | Neutral                           |
| `NO_SHOW`            | No show          | Warn                              |
| `RECEIVE`            | Received         | Neutral                           |
| `RESERVE`            | Reserved         | Neutral                           |
| `RELEASE`            | Released         | Neutral                           |
| `ADJUST`             | Adjusted         | Neutral                           |
| `DISCARD`            | Discarded        | Neutral                           |
| `MILD`, `MINOR`      | Mild             | Neutral                           |
| `MODERATE`           | Moderate         | Warn                              |
| `SEVERE`, `MAJOR`    | Severe           | Danger                            |
| `ACTIVE` (excursion) | Active           | Danger                            |
| `RESOLVED`           | Resolved         | Neutral                           |
| `STOCK_OUT`          | Stock out        | Danger                            |
| `LOW_STOCK`          | Low stock        | Warn                              |

Type names, form names, and unit names ("Tablet", "Vial pen") also come from this module.

---

## 8. Page names

One name per page, used in the navigation, the page title, and the browser tab (`<name>. FlowFarmaa`).

| Route                           | Navigation and title  | Browser tab                           |
| ------------------------------- | --------------------- | ------------------------------------- |
| `/login`                        | Sign in               | Sign in. FlowFarmaa                   |
| `/register`                     | Register              | Register. FlowFarmaa                  |
| `/pharmacist`                   | Prescription queue    | Prescription queue. FlowFarmaa        |
| `/pharmacist/prescriptions/:id` | Prescription (number) | Prescription RX-2026-0101. FlowFarmaa |
| `/pharmacist/pickups`           | Counter pickups       | Counter pickups. FlowFarmaa           |
| `/admin/dashboard`              | Analytics             | Analytics. FlowFarmaa                 |
| `/admin/cold-chain`             | Cold chain            | Cold chain. FlowFarmaa                |
| `/admin/drugs`                  | Drug formulary        | Drug formulary. FlowFarmaa            |
| `/admin/batches`                | Inventory             | Inventory. FlowFarmaa                 |
| `/admin/ledger`                 | Stock ledger          | Stock ledger. FlowFarmaa              |
| `/admin/pickup`                 | Counters and slots    | Counters and slots. FlowFarmaa        |
| `/patient`                      | My prescriptions      | My prescriptions. FlowFarmaa          |
| `/doctor`                       | My prescriptions      | My prescriptions. FlowFarmaa          |
| `/doctor/new`                   | New prescription      | New prescription. FlowFarmaa          |
| `/notifications`                | Notifications         | Notifications. FlowFarmaa             |

Navigation groups, sentence case: Pharmacist sees "Dispensary". Admin sees "Operations" and "Dispensary". Patient sees "My care". Doctor sees "Prescribing".

Renames from the current build: "Pharmacy Prescription Queue" becomes "Prescription queue". "Pharmacy Operations Analytics" becomes "Analytics". "Cold-Chain Monitoring & Excursions" becomes "Cold chain". "Inventory & Batch Tracking" becomes "Inventory". "Append-Only Stock Ledger" becomes "Stock ledger". "Pickup Counters & Time Slots" becomes "Counters and slots". "Drug Formulary Management" becomes "Drug formulary". "Counter Pickup Desk" becomes "Counter pickups". "My E-Prescriptions" becomes "My prescriptions". "New E-Prescription" becomes "New prescription". "My Prescriptions & Pickup Slots" becomes "My prescriptions". "Prescription Review" becomes "Prescription".

Sidebar width is 232 px.

---

## 9. Enforcement

Ten Vitest suites in the web app and three browser probes check the rules a machine can check. All of them run in CI.

**`src/__tests__/design-system.test.ts`** scans `apps/web/src`, `apps/web/index.html` and the API seeds. Test files and `test-setup.ts` are out of scope, because they hold regex literals and fixtures rather than user-facing copy.

_Hard failure, no allowlist._

| Rule                                                                                         | Why                                                                                                                                 |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| No em dash (U+2014) or en dash (U+2013)                                                      | DESIGN.md section 2.2                                                                                                               |
| No `uppercase`                                                                               | Sentence case everywhere                                                                                                            |
| No `tracking-`                                                                               | No letter-spacing as a style layer                                                                                                  |
| `gradient` only from the printed allowlist (page tint, sidebar, action lift, ice fill)       | Absolute no-gradient is gone in v2; the allowlist in `src/lib/design-allowlist.ts` names every permitted one and the test prints it |
| No emoji                                                                                     | Icons carry meaning, never decoration                                                                                               |
| No middle-dot separator or arrow glyph                                                       | Rewrite the sentence                                                                                                                |
| No hedged "(s)" plural                                                                       | Use the plural helper                                                                                                               |
| No bare "SKUs" count                                                                         | Say "drugs"                                                                                                                         |
| No ampersand used as a conjunction                                                           | Write "and"                                                                                                                         |
| No developer language (MongoDB, client-side, aggregation pipeline)                           | Describe the situation, not the stack                                                                                               |
| No Google Fonts link or `@import url()`                                                      | The Pages build makes no third-party request                                                                                        |
| Every rendering route in `App.tsx` has a title in `src/lib/page-titles.ts`                   | One name per page                                                                                                                   |
| `App.tsx`, `main.tsx`, the shell and every primitive in `src/components/ui` read tokens only | The foundation is clean first                                                                                                       |

_Zero drift, no allowlist._ Raw hex outside the two colour files, `rounded-sm/md/lg/xl/2xl/3xl`, and Tailwind palette colour utilities (`text-slate-900`, `bg-teal-50` and the rest) must not appear anywhere. The migration ran to zero in one pass, so the former per-file ratchet and its baseline file are gone; any hit now fails the build with the file that holds it.

_Scope._ A literal colour may exist only in `src/styles/tokens.css` and `src/lib/chart-theme.ts`.

_Structured checks._ Every enum has a label and a family in `src/lib/labels.ts`; "Ready for pickup" is Ok and "Needs attention" is Danger everywhere; the stage header order matches the workflow; `plural` and `pluralOrNone` behave.

**`src/__tests__/contrast.test.ts`** reads the real `tokens.css`, computes the WCAG ratio for each documented pair in section 3, and asserts both the WCAG floor and the figure written in this document. Editing a token without updating the document, or drifting below AA, fails.

**`src/__tests__/a11y.test.tsx`** runs axe-core in jsdom over the shell and every primitive, and **`src/__tests__/keyboard-flows.test.tsx`** and **`src/__tests__/step9-pages-a11y.test.tsx`** extend that to the four remaining pages in their populated state and to three flows walked by focus and keys (sign in, verify, book a slot). Rules that need real geometry (colour contrast, landmarks) are switched off there because contrast is covered above and landmarks belong to the page.

**Browser probes.** All three drive installed Chrome or Edge through the DevTools Protocol with Node's built-in WebSocket, so none adds a dependency and none produces an image.

- `npm run check:classes --workspace=@flowfarmaa/web` on the demo build. Tailwind silently drops a class it cannot resolve, so a mistyped token such as `bg-danger-subtle/40` compiles to nothing and the colour disappears with no other test noticing. This probe reads the built CSS and fails if a `bg-`, `text-`, `border-`, `outline-`, `rounded-` or `shadow-` class used in `src` was never generated. It caught exactly that mistake on the cold-chain screen.
- `npm run check:overflow --workspace=@flowfarmaa/web` at a fixed 390 px layout viewport. Fails if any route scrolls horizontally. `--selftest` injects a known 2000 px element and requires the probe to catch it.
- `npm run check:runtime --workspace=@flowfarmaa/web` on the demo build, every route in both themes. Asserts the tab title, exactly one h1 matching the page name, body colours equal to the theme tokens, IBM Plex Sans actually loaded, and no console error or failed request.

## 10. Copy rules

- Sentence case everywhere: headings, labels, buttons, badges, table headers.
- One interface language: English. Indonesian domain terms appear once, in parentheses, on first use: "Compounded (racikan)", "Stock count (stock opname)", "Racikan is a hospital-compounded preparation." After that, English.
- Units: `min` for minutes, `C` with the degree symbol used consistently as `°C`, `Rp` with the Indonesian locale format for currency, dates as "Dec 4" in charts and "7 Dec 2026" in records.
- No em dash, no en dash, no middle dot separators, no arrow glyphs in button text, no exclamation marks, no emoji.
- Errors: what happened, then what to do. No codes, no blame, no apology.
- Same action, same word, everywhere: the button, the confirmation, the toast, and the history entry use one verb.
- Raw enum values never reach the screen. See section 7.
- Plural helper in one place: "1 drug", "2 drugs", "No excursions", never "0 incident(s)".

---

## 11. Accessibility and responsiveness

- WCAG 2.2 AA in both themes. The contrast figures in section 3 are the test target.
- Visible focus ring: 2 px `action` outline with 2 px offset on every interactive element.
- Icon-only buttons carry an accessible name.
- Meaning never depends on color alone. Status always carries text.
- Tap targets 44 px minimum on touch screens, which covers the patient and doctor flows.
- Patient and doctor screens are built at 390 px first. Pharmacist and admin tables scroll inside their container at narrow widths.
- Layout holds at 200 percent text scaling.
- Forms announce validation through `role="alert"` and `aria-describedby`.
- Browser tab title changes per route (section 8).
- Dialogs trap focus and return it to the trigger.

---

## 12. Deviations from DESIGN.md

Each line is a deliberate change, with the reason and the check that keeps it honest.

| #   | DESIGN.md v2 says                                          | This build uses                                                                       | Reason                                                                                                                                                                                                                          |
| --- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `border-strong` is `#7F8CA1`                               | `#757F94`                                                                             | `#7F8CA1` passes at 3.11:1 on the page but sits close to the floor, and 3.4:1 on a panel. `#757F94` is a little darker and measures 3.68:1 on page and 4.02:1 on panel, keeping a control outline comfortably above 3:1 in both |
| 2   | `ice` is `#0A9DBF`                                         | `#0A90AF`                                                                             | `#0A9DBF` measures 2.92:1 on the page, under the 3:1 for a meaningful graphic. `#0A90AF` measures 3.42:1 on page and 3.74:1 on panel, and stays a single cyan                                                                   |
| 3   | Dark `action-subtle` is a quiet selection fill             | `#182741`                                                                             | A selected queue row carries the patient MRN in `text-tertiary`. Against `#1B2D4D` that pair measured 4.35:1; against `#182741` it is 4.74:1                                                                                    |
| 4   | Badges pair a subtle fill with a status colour             | No border, optional icon, four families                                               | A border on a subtle fill adds no information and competes with the table grid. Four families map every status in the app; seven hues did not                                                                                   |
| 5   | Sidebar is 240 px expanded, 64 px compact                  | 232 px expanded, 64 px compact                                                        | The 240 px in the guide includes the 8 px outer padding on the navigation column; the content column is 232 px. Compact is exactly 64 px                                                                                        |
| 6   | Self-host fonts through `@fontsource`                      | IBM Plex Sans, IBM Plex Sans Condensed, IBM Plex Mono, self-hosted, latin subset only | Needed for the GitHub Pages build to make no third-party request. Only the weights in use are imported                                                                                                                          |
| 7   | The simulation control appears on Analytics and Cold chain | Also a "Reset demo" item in the user menu                                             | Removing the permanent demo banner everywhere would otherwise strand a reviewer mid-excursion. One placement addition, no per-page controls                                                                                     |
| 8   | One interface language                                     | English, with Indonesian domain terms in parentheses on first use                     | Agreed with the project owner. Keeps the vocabulary a pharmacist recognises without mixing languages mid-sentence                                                                                                               |
| 9   | Primary action is a deep clinical blue                     | `#2152E0` light and `#7FA2FF` dark                                                    | The action colour must stay distinguishable from the ok green used for "within range", so a green action is out. Blue reads as informational rather than status                                                                 |

Nothing else changes. Every other value, component rule, and copy rule follows `DESIGN.md` as written.

---

## 13. Stage plan

Each stage ends with a wireframe, the implementation, a written review sheet under `docs/design-audit/<stage>/`, a rubric score, and one commit.

| Stage | Scope                                              | Screens                                                                                                                             |
| ----- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| A     | Tokens, fonts, shared components, enforcement test | all (foundation)                                                                                                                    |
| B     | Pharmacist work                                    | Prescription queue, Prescription verification, Cold chain                                                                           |
| C     | Admin work                                         | Analytics, Inventory, Stock ledger                                                                                                  |
| D     | Remaining screens and shell                        | Patient, Doctor, New prescription, Counter pickups, Counters and slots, Drug formulary, Notifications, Sign in, Register, App shell |

Stage A is complete. Its evidence is in `docs/design-audit/stage-a/review.md`.

Stages B to D landed as one working tree on 2026-12-08 and are recorded together in `docs/design-audit/stage-b-d/review.md`: commands, results, the rubric score, the three real failures the checks caught, and the gaps carried forward. Every screen now reads the tokens and the shared components, and design drift is at zero.

Screenshots are not produced. Stages B to D were run under an explicit instruction not to take, save or view screenshots and not to install browser automation for image capture. Evidence for each stage is the test output plus a written review sheet; visual judgement is done by the person reviewing in a browser and recorded in that stage's `review.md`. The "before" images in `docs/design-audit/before/` are kept as the historical starting point.
