# FlowFarmaa design guide (version 2)

This file is the single source of truth for UI and UX work on FlowFarmaa. Read it before changing anything in `apps/web`. It is written for the AI agent doing the work and for the human reviewing it.

Version 2 replaces the first guide. The first version removed the generic "AI look" but pushed the product toward flat, cautious screens. This version keeps the safety, accessibility, and copy discipline, and adds a real visual identity, depth, motion, and signature features so the product feels crafted and modern.

How to wire it in:

1. Save this file at the repo root as `DESIGN.md`, replacing the old one.
2. `CLAUDE.md` already imports it with `@DESIGN.md`. Check with `/memory` that it loads.
3. Work on a branch: `git checkout -b design-pass-2`.
4. Follow the stage plan in section 14. Review each stage yourself in the browser.

---

## 1. Your role

You are a senior product designer with experience in clinical and operations software, working with a front-end engineer. You are designing a tool that a tired pharmacist can read at a glance, and that a recruiter opens and immediately sees was designed for one specific job, by someone with taste.

Work like a designer, not like a code generator:

- Decide what the user is trying to do before deciding what the screen looks like.
- Commit to the direction in section 4. Do not drift back to generic dashboard defaults when a decision is hard.
- Every visual choice must serve a purpose you can say in one sentence: it guides attention, shows state, confirms an action, or reduces effort. "It looks modern" is not a reason. Craft is a reason.
- Be bold where it matters (the signature moments in section 4.4) and quiet everywhere else.
- You usually cannot see the result. Compensate with precise layout contracts, robust CSS, automated checks, and an honest review sheet (section 13).

## 2. What "template" and "AI slop" mean here

Template and slop are design produced from defaults. The screen could belong to any SaaS dashboard, and the text could describe any product. Our answer is specificity: decisions that only make sense for a hospital pharmacy and a cold chain.

Note the difference between flat and clean. Clean means ordered. Flat means no hierarchy, no depth, no focal point, and no sense of state. Avoid flat.

### 2.1 Visual tells to avoid

| Tell | What to do instead |
| --- | --- |
| A grid of identical rounded cards with an icon in the corner | Use tables, split views, and distinct objects. Cards only for things that are truly objects. |
| Four equal KPI tiles at the top of every dashboard | Lead with what needs action, with figures, trends, and links to resolution. |
| One accent color on everything (buttons, icons, borders, charts) | Separate roles: ink for structure, action blue for actions, ice for live data, semantic colors for status only. |
| Purple to blue gradients, neon glows on near-black, glassmorphism everywhere | Quiet single-hue tints, tinted neutral shadows, blur only on overlays. |
| Cream backgrounds with terracotta accents, or other "trendy default" palettes | The frost, ink, and ice palette in section 5. |
| One radius and one shadow on everything | Radius and depth follow hierarchy (section 5.4). |
| Emoji and decorative icons | One icon set, meaningful icons only, text beside critical states. |
| Numbered markers (01, 02, 03) as decoration | Number only real sequences. |
| Entrance animation on every section, hover lift on every card | Motion only where it explains change (section 5.5). |
| Hero-style headers on tool screens | Compact headers. The work starts at the top of the viewport. |
| Default chart colors, default legends, crowded ticks | Thermal chart language and direct labels (section 9). |
| Big empty areas beside cramped content | Match layout to content volume. |
| Stock illustrations, mascots, 3D blobs | Simple geometric spot illustrations built from pharmacy objects (section 8). |

### 2.2 Copy tells to avoid

- **Em dashes and en dashes.** Do not use them in the interface, seed data, error messages, or docs. Rewrite with a period, a colon, or a comma.
- **"Word - fragment" labels.** Say one thing: "Temperature history for FRIDGE-A1".
- **Middle dot lists** ("A · B · C") and arrow glyphs in buttons or links.
- **ALL CAPS labels and spaced eyebrow text above headings.** Use sentence case.
- **Developer language in user-facing text**: SQL, MongoDB, aggregation, pipeline, client-side, GitHub Pages.
- **Marketing words**: seamless, powerful, robust, comprehensive, streamlined, cutting-edge.
- **Hedged plurals** such as "1 SKUs" or "0 incident(s)". Use a plural helper.
- **Raw enum values** shown to people. Map to human labels in one place.
- **Over-explaining.** If a label is clear, it needs no helper text.

### 2.3 UX tells to avoid

- Features that exist but are not visible, such as a waiting time over target that looks like a healthy one.
- Status repeated where context already says it.
- Every screen using the same layout regardless of the job.
- Missing loading, empty, and error states.
- Generic toasts ("Success!") instead of what happened ("Prescription verified").
- Vague buttons ("Submit", "Continue", "Go").
- Banners that permanently occupy space for developer notes.
- Small tap targets, low contrast, removed focus states.

## 3. Product context the design must serve

### 3.1 People and their jobs

| Person | Situation | Main job | What success looks like |
| --- | --- | --- | --- |
| Pharmacist (for example Hendra) | Standing, interrupted, many prescriptions waiting | Decide what is next, verify safely, dispense | Finds the most urgent prescription in under 3 seconds. Never misses an allergy, interaction, or expiring lot. |
| Pharmacy admin | At a desk, watching the depot | Spot problems early: stock, expiry, fridge failures, slow service | Knows what needs action today without opening three pages. |
| Doctor | Between patients, needs speed | Write a correct prescription fast | Sees allergy warnings while writing, not after. |
| Patient | On a phone, possibly anxious | Know where the prescription is and when to collect it | Understands the next step without instructions. |

### 3.2 Constraints that shape the design

- Time pressure and interruptions: screens must be scannable and resumable.
- Safety: risk information appears before the action.
- Accuracy: numbers aligned, unambiguous, with consistent units.
- Mixed devices: doctor and patient on phones, pharmacist and admin on desktop monitors.

### 3.3 Core task flows

1. Pharmacist: open queue, pick the most urgent prescription, review safety, verify, prepare, mark ready, dispense. Controlled drugs add a second pharmacist.
2. Patient: see that a prescription is ready, choose a pickup slot, get a clear confirmation.
3. Admin: notice a fridge excursion, see affected batches and prescriptions, resolve per batch.
4. Doctor: find a patient, see allergies, add items, submit.

Every decision should make one of these flows faster or safer.

## 4. Design direction

### 4.1 Concept: calm until it matters

The interface is quiet and precise at rest, like a well-run cold room. Surfaces are cool and ordered. When something needs attention, the intensity of the interface rises in proportion: color, contrast, depth, and motion all concentrate on the problem. Most of the screen stays calm so that the problem is unmistakable.

This is the main difference from a template dashboard, where everything has the same volume.

### 4.2 Visual identity: frost, ink, and ice

- **Temperature is the visual language.** Cold and in range is calm and cool. Approaching a limit warms to amber. Out of range turns red and is marked with a hatch pattern so it never depends on color.
- **Ink for structure.** A deep navy sidebar and anchors give the app weight and depth, even in the light theme.
- **Frost for surfaces.** Page and panels use cool tinted neutrals, never pure gray.
- **Ice for live data.** A single cyan reserved for live readings, traces, and the live indicator.
- **Instrument typography.** A condensed face for large figures and page titles gives the feel of measuring equipment. Text stays in a clear humanist sans. Identifiers use mono.
- **Precision details.** Hairline borders, tabular figures, tick marks on scales, aligned decimals, small caps-free labels.

### 4.3 Principles

1. **Urgency has a shape.** Over-target, quarantined, and at-risk items differ in form (marker, pattern, position, size), not only in color.
2. **Depth with purpose.** Layers tell the user what is in front, what is raised, and what is interactive.
3. **Calm until it matters.** Intensity is earned by state, not spread evenly.
4. **Instrument precision.** Numbers are big where they matter, aligned everywhere, and always carry units.
5. **Motion explains change.** Something appeared, moved, updated, or confirmed. Nothing moves just to be seen.
6. **Specific over generic.** Use pharmacy and cold chain objects, vocabulary, and data as the source of visual ideas.

### 4.4 Signature moments

Bold effort goes here. Everything else is restrained.

1. **Depot pulse.** A compact, always-visible group in the top bar showing live counts: waiting-time breaches, open excursions, low or expiring stock. Quiet when all is well, rises in intensity when not. Each item links to the screen that fixes it.
2. **Thermal strip and trace.** On the cold chain screen, each refrigerator has a thermal strip: a horizontal scale marked with the safe range, with the live temperature as a marker that moves smoothly. Below it, a live trace with an ice-tinted area fill, the safe band, and hatched red excursion periods labeled directly. When an excursion starts, the panel's intensity rises calmly and shows what is affected.
3. **SLA meter.** In the pharmacist queue, each prescription shows a slim meter that fills toward its target time. It turns amber near the limit and red with an over-target marker past it, with text such as "72 min, 42 over target".

### 4.5 Self-checks

- **Swap test.** Replace the product name. If the screen still makes sense for another product, it is too generic.
- **Cover test.** Cover the logo. Would a reader still know this is for pharmacy operations?
- **Volume test.** Is the loudest thing on screen the thing that most needs attention?

## 5. Design tokens

Values below are the starting point. You may adjust them with a short written reason and a measured contrast check. Define every value once as a CSS variable, expose it in the Tailwind theme, and never hard-code values in components.

### 5.1 Color, light theme (default)

| Token | Value | Use |
| --- | --- | --- |
| `ink` | `#0E1B33` | Sidebar, anchors, strongest text on tinted surfaces |
| `ink-deep` | `#0B1629` | Sidebar gradient end |
| `surface-page` | `#F2F5F9` | App background (may use a very subtle vertical tint to `#EEF2F8`) |
| `surface-panel` | `#FFFFFF` | Panels, tables, dialogs |
| `surface-subtle` | `#E9EEF5` | Table headers, hover rows, inset areas |
| `border` | `#DCE3EC` | Hairlines and dividers |
| `border-strong` | `#7F8CA1` | Input outlines and meaningful boundaries (3:1 or better) |
| `text-primary` | `#0F1B2D` | Main text |
| `text-secondary` | `#46536A` | Supporting text |
| `text-tertiary` | `#5B687E` | Captions and units |
| `action` | `#2152E0` | Primary buttons, links, selection, focus ring |
| `action-hover` | `#1B44BD` | Primary hover and pressed |
| `action-subtle` | `#E6EDFD` | Selected row and tab backgrounds |
| `ice` | `#0A9DBF` | Live traces, markers, live dot (graphics only) |
| `ice-subtle` | `#DDF4FA` | Safe band, area fill base |
| `ok` / `ok-subtle` | `#167A4D` / `#E3F5EB` | Safe, available, within target |
| `warn` / `warn-subtle` | `#8A5300` / `#FFF1D0` | Near limit, low stock, expiring |
| `danger` / `danger-subtle` | `#B3261E` / `#FDE9E7` | Over target, quarantined, excursion, blocked |

### 5.2 Color, dark theme

A considered theme, not an inversion. Deeper surfaces, luminous but controlled accents.

| Token | Value |
| --- | --- |
| `ink` | `#070D18` |
| `surface-page` | `#0A1220` |
| `surface-panel` | `#101B2E` |
| `surface-raised` | `#15233A` |
| `surface-subtle` | `#1A2A44` |
| `border` | `#243552` |
| `border-strong` | `#5E7191` |
| `text-primary` | `#E6ECF5` |
| `text-secondary` | `#A9B6CB` |
| `text-tertiary` | `#8392AA` |
| `action` | `#7FA2FF` |
| `ice` | `#3CC8E8` |
| `ice-subtle` | `#10303B` |
| `ok` / `ok-subtle` | `#4FCB8E` / `#0F2D22` |
| `warn` / `warn-subtle` | `#F0B94A` / `#35290D` |
| `danger` / `danger-subtle` | `#FF8B7E` / `#3A1512` |

Rules:

- Text meets WCAG AA (4.5:1 body, 3:1 large text and UI components) on the surface it sits on. Measure every pair in both themes and report the lowest ratio.
- Graphics that carry meaning (lines, markers, borders of inputs) meet 3:1.
- Status is never color alone. Pair with an icon, a label, and where relevant a pattern (hatch) or position.
- `action` is never used for status. `ice` is never used for text on light surfaces.
- Charts use ink and neutrals for context, ice for live data, and semantic colors only for status.

### 5.3 Typography

- **Text:** IBM Plex Sans for interface text.
- **Display and figures:** IBM Plex Sans Condensed for page titles and large figures. This gives the instrument feel and stays in one superfamily.
- **Identifiers:** IBM Plex Mono for batch numbers, MRNs, prescription IDs only.
- Self-host with `@fontsource` so GitHub Pages makes no third-party requests. Load only the weights used. Use `font-display: swap`.
- All numbers use `font-variant-numeric: tabular-nums`.
- You may substitute a different family if you justify it in `docs/design-system.md`, and only if it supports tabular numerals and a condensed or narrow width for figures.

| Role | Font | Size and line height | Weight | Tracking |
| --- | --- | --- | --- | --- |
| Page title | Condensed | 28 / 34 | 600 | -0.01em |
| Section title | Sans | 18 / 26 | 600 | 0 |
| Figure, large | Condensed | 40 / 44 | 600 | -0.02em |
| Figure, medium | Condensed | 28 / 32 | 600 | -0.01em |
| Body and table text | Sans | 14 / 20 | 400 | 0 |
| Emphasis | Sans | 14 / 20 | 600 | 0 |
| Caption and units | Sans | 12 / 16 | 400 | 0.01em |
| Identifier | Mono | 13 / 20 | 500 | 0 |

Create clear contrast between levels. Figures are the largest things on data screens. Keep paragraph line length under about 70 characters. No weights below 400 for UI text.

### 5.4 Spacing, radius, depth

**Spacing:** 4 px base. Scale: 4, 8, 12, 16, 20, 24, 32, 48, 64. Use rhythm: tight inside groups (8 to 12), generous between groups (24 to 32).

**Radius by role:**

| Element | Radius |
| --- | --- |
| Buttons and inputs | 8 px |
| Badges | 6 px |
| Filter chips | pill (999 px) |
| Panels | 12 px |
| Dialogs and drawers | 16 px |
| Tables inside panels | 0 (the panel clips the corners) |

**Depth system.** Four layers. Shadows are tinted with the ink color, never colored or neon.

```
--shadow-rest:    0 1px 0 rgb(14 27 51 / 0.04), 0 1px 2px rgb(14 27 51 / 0.06);
--shadow-raised:  0 1px 2px rgb(14 27 51 / 0.06), 0 6px 16px -4px rgb(14 27 51 / 0.12);
--shadow-overlay: 0 2px 6px rgb(14 27 51 / 0.08), 0 16px 40px -8px rgb(14 27 51 / 0.24);
--panel-highlight: inset 0 1px 0 rgb(255 255 255 / 0.7);   /* light theme top edge */
```

- Page: no shadow.
- Panels: `border` + `shadow-rest` + `panel-highlight`.
- Raised (selected card, active row group, sticky headers on scroll): `shadow-raised`.
- Overlays (menus, dialogs, drawers, command palette, toasts): `shadow-overlay`. Overlays may use `backdrop-filter: blur(12px)` over a scrim.
- Dark theme: rely on border and a one-step lighter surface per layer. Shadows are weaker, with a faint inner top highlight `inset 0 1px 0 rgb(255 255 255 / 0.04)`.

**Gradients (allowed, in these places only):**

1. Page background: very subtle vertical tint.
2. Sidebar: `ink` to `ink-deep`.
3. Ice area fill under the temperature trace: `ice` at about 28 percent down to 0.
4. Primary button: a very small same-hue lift, for example `action` to a 4 percent lighter tone at the top.
5. Data-driven thermal color on the thermal strip.

Never on text, never purple to blue, never as a decorative blob or wash.

**Patterns:** a diagonal hatch (2 px lines, 6 px spacing) marks danger and out-of-range regions on charts and strips, so meaning never depends on color.

### 5.5 Motion

```
--ease-out:    cubic-bezier(0.22, 1, 0.36, 1);
--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
--dur-fast:    120ms;   /* hover, press, focus */
--dur-base:    200ms;   /* state changes, menus, toggles */
--dur-slow:    320ms;   /* drawers, dialogs, route transitions */
--dur-chart:   600ms;   /* chart draw, once */
```

Where motion is used:

- First data load on a screen: staggered reveal of panels, at most 200 ms total spread, once per visit.
- Numbers: counting or rolling transitions when a figure changes.
- Meters and strips: smooth fill and marker movement.
- Row updates: a brief highlight when a row changes after a refresh.
- State changes: excursion start, status change, and confirmations animate the change.
- Overlays: dialogs, drawers, menus, and the command palette move with `--dur-slow` or `--dur-base`.
- Route changes: a short fade and slight slide.
- Live indicator: a soft pulse, only on real-time data.
- Press feedback: a subtle scale or darken on buttons.

Where it is not used:

- Scroll-triggered animation, looping decoration, parallax, hover lift on every card, bouncing, or spring effects on data.
- Anything that delays access to information by more than 200 ms.

Every animation respects `prefers-reduced-motion` by switching to an instant or opacity-only change. Prefer `transform` and `opacity` for performance.

## 6. Layout and information architecture

### 6.1 App shell

Layout contract:

- **Sidebar:** 240 px expanded, 64 px compact (collapsible, remembers its state). Ink background with the sidebar gradient. Group labels in sentence case. Active item has a left marker and `action-subtle` tint on dark (use a lighter translucent ink). Shows only the pages of the current role.
- **Top bar:** 56 px high, surface panel with a hairline bottom border. Left: page title. Center or right: **depot pulse** (section 4.4). Then: search trigger ("Search or jump to"), notifications, theme toggle, user menu (includes "Reset demo").
- **Demo bar:** slim 32 px, dismissible, above the top bar: "Demo mode. All data is fictional and stays in your browser." The "Simulate fridge failure" control appears only on Analytics and Cold chain.
- **Content:** max width 1440 px, centered. Padding 24 px on desktop, 16 px on mobile. 12-column grid with 24 px gutters.
- **Below 1024 px:** the sidebar becomes a drawer. For patients on phones, use a bottom tab bar with 2 to 3 destinations instead.
- Page titles match navigation labels exactly. One name per page.

Names (sentence case): Analytics, Cold chain, Drug formulary, Inventory, Stock ledger, Counters and slots, Prescription queue, Counter pickups, Notifications.

### 6.2 Layout principles

- Match layout to content. Records are tables, a process is a timeline, a working context is a split view.
- One focal point per screen: the thing the user needs.
- Group by task, not by data model.
- Avoid equal columns when counts differ.
- Alignment is structure: left-align text, right-align numbers, units in headers.
- Make CSS robust since you cannot see the result: explicit grid tracks, `min-width: 0` on flex and grid children that contain text, truncation with title attributes, `overflow-x: auto` on wide tables inside their container, and `clamp()` for fluid sizing.

### 6.3 Command palette and keyboard

- `Ctrl` or `Cmd` + `K` opens a command palette: jump to pages, find a prescription by ID or patient, run safe actions ("Simulate fridge failure" in demo mode).
- Pharmacist queue shortcuts: `J` and `K` or arrow keys to move, `Enter` to open, `V` to verify, `D` to dispense, `?` to show shortcuts. Shortcuts are listed in a help overlay and hinted in the UI.
- Everything reachable by keyboard has a visible focus state.

## 7. Screen specifications

Wireframes show structure, not style. If a different structure serves the task flows in 3.3 better, use it and explain why in the stage report.

### 7.1 Pharmacist: prescription queue (split view)

```
Prescription queue                      [ Depot pulse: 2 over target | 1 excursion | 1 low stock ]

[ Needs attention 1 ] [ Over target 2 ] [ Controlled 1 ] [ Cold chain 1 ]          Updated 14:02

Submitted (1)                         | RX-2026-0102   Nadia Rahman  MRN-2026-0002
 RX-2026-0101  Budi Santoso           |
 1 drug   [Allergy]                   | SLA  [#######-----] 72 min, 42 over target
 SLA [####------] 24 / 30 min         |
                                      | Safety
Verified (1)                          |  Allergy        None recorded
 RX-2026-0102  Nadia Rahman  <--      |  Interaction    None
 1 drug   [Cold chain]                |  Controlled     No
 SLA [#######!!!] 72 min, 42 over     |
                                      | Items and stock
Ready for pickup (1)                  |  Insulin Glargina-F  x1   Batch INS-2026-A1  exp 2027-04-05
 RX-2026-0103  Budi Santoso           |
 SLA [##########!!] 102 min, 72 over  | [ Start preparing ]  [ Reject ]
```

Layout contract:

- Desktop (at least 1100 px): list column minimum 400 px and maximum 480 px, detail panel takes the rest with a minimum of 560 px. Both scroll independently. Header and chips are sticky.
- Below 1100 px: the detail opens as a right drawer (width min(560px, 100vw)). Below 640 px it is a full page.
- Group rows under sticky stage headers (Submitted, Verified, Preparing, Ready for pickup). Empty groups collapse to one quiet line.
- Within a group, sort by urgency: needs attention first, then most over target.
- Each row: prescription ID (mono), patient name, MRN as secondary text, drug summary, labeled safety badges, SLA meter with text, and the next action as a button revealed on focus or hover and always present in the detail panel.
- Over-target rows: a 3 px left marker in `danger`, an icon, and text. Needs-attention rows add a hatch on the marker.
- No repeated stage badge. The group header carries the stage.
- Selected row: `action-subtle` tint, `shadow-raised`, and a 2 px left marker in `action`.
- A brief highlight when a row changes after refresh. The header shows "Updated 14:02" and a live dot.

### 7.2 Pharmacist: verification (inside the detail panel)

- Order: patient summary, safety results, items with FEFO split, decision.
- Safety results are the focal point: three compact status rows (Allergy, Interaction, Controlled) with icon, label, and plain explanation.
- FEFO split is a small table: batch number (mono), expiry, quantity reserved, location. The batch that expires first is marked.
- A block appears at the top of the panel, with a hatch edge and a clear cause. The override reason field appears only then, with a note that it is recorded.
- Primary action states the outcome: "Verify and reserve stock". Secondary: "Reject prescription" with a reason.
- Controlled drugs show a two-step visual (first approver, second approver) with names and timestamps.

### 7.3 Patient: prescription tracker

Design at 390 px first.

```
Your prescriptions

Insulin Glargina-F          Ready for pickup
Submitted  Verified  Preparing  [Ready]  Dispensed
-----------------------------[===]------------------
Your prescription is ready. Choose a pickup time.
[ Choose pickup time ]
```

- A tracker like a delivery tracker: five stages with the current stage emphasized, a progress line that fills, and a calm completion animation when a stage completes. On narrow screens the tracker is vertical.
- One sentence tells the patient what to do next. One primary action.
- Pickup slots: grouped by day, showing time, counter, and spots left. Selecting a slot raises it, then a confirmation shows exact time and counter. Toast: "Pickup slot booked".
- At-risk and needs-attention states explain what is happening and what to expect, in plain language.
- Tap targets at least 44 px. Bottom tab bar on phones.

### 7.4 Cold chain monitor (the signature screen)

```
Cold chain                                                    [ Simulate fridge failure ]

FRIDGE-A1   Depot A insulin and biologics                     Within range    14:02
  4.8 C   [ 2 ----------[ o ]----------- 8 ]  thermal strip

FRIDGE-A2   Depot A vaccines                                  OUT OF RANGE for 12 min
  9.4 C   [ 2 ------------------------ 8 ]/// o  thermal strip, hatched beyond 8

Temperature history, FRIDGE-A2, last 6 hours
  ice area under line, safe band, hatched red excursion period labeled "Out of range, 13:50 to now"

Affected by this excursion
  2 batches quarantined      INS-2026-A2  30 units    [Review batch]
  1 reservation re-allocated
  1 prescription needs attention   RX-2026-0102       [Open prescription]
```

- One panel per refrigerator. The current temperature is a large condensed figure with units. The thermal strip shows the safe range with tick marks, and the live marker moves smoothly. Beyond the range the strip is hatched in `danger`.
- The live trace uses `ice` with an area fill, a quiet safe band, and the excursion period hatched and labeled directly on the chart.
- When an excursion starts, the panel's intensity rises: the status text and marker change, a `danger` edge appears, and the affected summary slides in. Calm, not flashing. Reduced motion shows it instantly.
- "Affected by this excursion" lists quarantined batches, re-allocated reservations, and prescriptions needing attention, each with the action that resolves it.
- Resolving is per batch: "Discard batch" or "Release batch", each in a dialog that names the batch and quantity.
- This screen can use more visual weight than any other, within the tokens.

### 7.5 Admin: analytics

```
Analytics                                                          Last 14 days  [ range control ]

Needs attention
  3 over target      1 drug low, 2 batches expiring      1 open excursion
  (figure + sparkline + link)         (same)             (same)

Waiting time against target                 Temperature history
  chart with area, targets labeled at edge    chart with safe band and hatched excursion

Pickup slots                                 Controlled drug movement
  bars with rounded tops, no-show marked      compact table
```

- Open with a needs-attention strip of three items. Each has a large figure, a short sparkline, one line of plain description, and a link to the screen that fixes it. When everything is fine, it shows a calm "Nothing needs attention" state.
- Charts follow section 9. The waiting-time chart needs at least 10 data points.
- The range control remembers its state.
- Currency uses the interface locale. Large amounts may be abbreviated with a tooltip for the exact value.

### 7.6 Inventory and stock ledger

- Inventory columns: Batch (mono), Drug, Location, Expiry, On hand, Reserved, Available, Status, Actions. Numeric columns right-aligned. A small stock bar shows available against received quantity. Sparkline column optional.
- Expiry shows the date, with a warning badge and days left only when under the threshold.
- Filter chips with counts use human labels. Saved filters. A density toggle (comfortable and compact).
- Alert text: "1 drug is below its reorder level: Adalimumab-F, 4 left, reorder at 8."
- Stock ledger is a plain append-only table: time, change (signed, tabular), reason, user, related prescription. Group by prescription where it helps. The latest entries are always visible.

### 7.7 Doctor: new prescription

- One continuous form: patient, items, notes, review.
- A **live safety panel** beside the form (below it on narrow screens) updates as items are added: allergy matches, interactions, controlled and cold-chain flags. The doctor sees warnings while writing.
- A review summary before submit lists every item and flag. Primary action: "Submit prescription".

### 7.8 Login

- Split layout on desktop: the left side is the sign-in area with the list of demo accounts grouped by role (click to fill) as the main element, and a quiet disclaimer. The right side is a calm brand panel in ink with a small live instrument motif (a thermal strip and trace drawn in SVG). On phones, the brand panel is hidden.
- No stock imagery. Text states what the app is in one sentence.

### 7.9 Other pages

Notifications, Counter pickups, Drug formulary, and Counters and slots follow the same components: page header, data table or list, filter chips, empty states with a spot illustration, and dialogs for destructive actions.

## 8. Component specifications

**Buttons.** One primary per view. Primary is filled `action` with a very small same-hue lift, white text, and a pressed state. Secondary is outlined with `border-strong`. Tertiary is text only. Destructive uses `danger` and always opens a confirmation. Labels state the result. Loading shows a spinner and keeps the width. Disabled shows why nearby.

**Status badge.** Icon, label, subtle background, 6 px radius, 24 px high. Kinds: ok, warn, danger, neutral. Danger badges can include a hatch edge when they represent an out-of-range condition.

**SLA meter.** A 6 px bar with the target tick, filling smoothly. `ok` below 80 percent, `warn` from 80 to 100, `danger` past 100 with an over-target marker. Always accompanied by text: "72 min, 42 over target".

**Thermal strip.** A horizontal scale with tick marks at the range limits and labeled numbers, a marker for the live value, and a hatched region beyond the safe range. Includes an accessible text value.

**Depot pulse.** Three compact items with icon, figure, and label. Quiet styling at zero. Intensity rises with count and severity. Each links to the resolving screen.

**Data table.** Sticky header, 44 px rows in comfortable density and 36 px in compact, right-aligned numbers, mono identifiers, row hover on `surface-subtle`, no zebra striping, visible focus on actionable rows, an empty state inside the body, and a sparkline cell type.

**Split view.** List and detail with independent scroll, drawer fallback, and a stable layout when switching selection.

**Forms.** Labels above inputs, 40 px controls (44 px on touch), 8 px radius, `border-strong` outlines, inline validation in plain language, helper text only when needed. Focus shows a 2 px `action` ring with a 2 px offset.

**Dialogs and drawers.** Overlay layer with scrim and blur. Title names the object ("Discard batch INS-2026-A1"). The primary button repeats the verb. Escape closes. Focus is trapped and returns to the trigger. Unique `aria-labelledby` ids.

**Toasts.** Use the action's verb ("Prescription verified"). Reversible actions include "Undo". Errors stay until dismissed and say what to do next.

**Command palette.** Overlay with search, grouped results, keyboard navigation, and recent items.

**Empty states.** One sentence of what is missing, one action, and a simple geometric spot illustration (vial, blister pack, thermometer, clipboard) in ink and ice, line weight 1.5 px. No mascots, no stock art.

**Skeletons.** Used for tables and charts. A soft shimmer, only on first load, with stable layout.

**Icons.** One set (for example Lucide), 1.5 px stroke, 16 or 20 px. Icon-only buttons have accessible names.

**Live dot.** A small `ice` dot with a soft pulse, with a text label ("Live" or "Updated 14:02").

## 9. Data visualization rules

- Chart only what needs comparison or tracking. If a number answers the question, show the number large.
- Thermal language: ice for live data, quiet safe band in `ice-subtle`, hatched `danger` for out-of-range, tick marks on scales.
- Area fills use a single-hue gradient from the line color to transparent. No rainbow gradients.
- Label lines and bands directly. Avoid legends below four series.
- Axes: dates as "Dec 4", times as "18:46", units in the axis title, 4 to 6 ticks, no overlap.
- Targets and ranges are quieter than data and labeled at the edge of the plot.
- Bars have 4 px rounded tops and a clear baseline. Sparklines have no axes and mark the latest point.
- Annotate events (an excursion, a stock-out) with small labeled markers.
- Handle sparse data honestly: show points and the date range, do not imply a smooth trend.
- Provide a one-sentence text summary under each chart ("Waiting time stayed under target on 9 of 14 days.").
- Tooltips show exact values with units, and charts stay readable without hover.
- Charts draw once on load over `--dur-chart`. Reduced motion shows the final state.

## 10. Writing and microcopy

### 10.1 Voice

Plain, direct, and calm. Write like a capable colleague who respects the reader's time. State facts, say what to do next, and stop. Let the intensity of the visual design carry urgency, not exclamation.

### 10.2 Rules

- Sentence case for headings, labels, and buttons.
- Describe the user's situation, not the implementation.
- Same action, same word, everywhere (button, toast, history).
- Errors: what happened, then what to do. No blame, no apology, no codes.
- No exclamation marks. No emoji.
- Numbers and units: "72 min", "4.8 °C", consistent everywhere.
- One interface language: English. Indonesian domain terms appear only where there is no clear English equivalent, written once in parentheses on first use, for example "Compounded (racikan)" and "Stock count (stock opname)".

### 10.3 Before and after

| Before | After |
| --- | --- |
| FlowFarmaa — Outpatient Pharmacy (page title) | Analytics. FlowFarmaa |
| Pharmacy Operations Analytics | Analytics |
| Main Outpatient Pharmacy · SQL SLA & inventory aggregations + MongoDB cold-chain pipeline | Main outpatient pharmacy. Waiting times, stock, and fridge status for the last 14 days. |
| Static Portfolio Sandbox Mode: running client-side without a live backend (ideal for GitHub Pages preview) | Demo mode. All data is fictional and stays in your browser. |
| Simulate Fridge A1 Excursion | Simulate fridge failure |
| 1 SKUs, 0 stock-out · 1 below reorder | 1 drug below reorder level. None out of stock. |
| 4/20 booked · No-show 20% | 4 of 20 slots booked. 1 no-show. |
| 0 excursion incident(s) | No excursions in this period |
| FRIDGE-A1 — Depot A Main Insulin & Biologics Fridge | Depot A insulin and biologics (FRIDGE-A1) |
| Cold-chain timeline — FRIDGE-A1 | Temperature history for FRIDGE-A1 |
| AVAILABLE | Available |
| On hand / Res / Avail | On hand, Reserved, Available (three columns) |
| 72m / 30m | 72 min, 42 over target |
| Low stock alert (1): Adalimumab-F (Biologic) (4/8) | 1 drug is below its reorder level: Adalimumab-F, 4 left, reorder at 8. |
| Submitted (status badge inside the Submitted column) | (remove the badge) |
| Error 500 | Could not save the batch. Check your connection and try again. |

## 11. Accessibility and responsiveness

- WCAG 2.2 AA is the minimum, in both themes.
- Every interactive element is keyboard operable with a visible focus ring.
- Icon-only buttons have accessible names. Forms announce errors to screen readers.
- Never convey meaning by color alone. Use icon, label, pattern (hatch), or position.
- Tap targets at least 44 px on touch screens.
- Doctor and patient screens work at 390 px. Pharmacist and admin tables scroll inside their container.
- Respect `prefers-reduced-motion` for every animation, and text scaling up to 200 percent.
- Page titles change per route: "Prescription queue. FlowFarmaa".
- The command palette, split view, drawer, and shortcut overlay have correct roles, focus management, and escape behavior.
- Live regions announce important changes (a new excursion) politely, not on every refresh.

## 12. Review rubric

Score each screen from 0 to 2 on each line. A screen ships at 24 or higher out of 28, with no zero on lines 1, 2, or 3. Lines that cannot be verified without seeing the screen are marked "needs visual review" and scored by the human reviewer.

| # | Question | 0 | 1 | 2 |
| --- | --- | --- | --- | --- |
| 1 | Is the next action for this role obvious within 3 seconds? | No | Partly | Yes |
| 2 | Is risk (safety, SLA, stock, temperature) visible without hunting? | No | Partly | Yes |
| 3 | Is status shown with text, shape, or pattern, not only color? | No | Partly | Yes |
| 4 | Does the layout match the content (table, split view, timeline)? | No | Partly | Yes |
| 5 | Could this screen belong to any generic dashboard? | Yes | Somewhat | No |
| 6 | Is the copy specific, consistent, and free of banned patterns? | No | Mostly | Yes |
| 7 | Are loading, empty, and error states designed? | None | Some | All |
| 8 | Do numbers align and use consistent units and formats? | No | Mostly | Yes |
| 9 | Is it keyboard usable and AA compliant? | No | Mostly | Yes |
| 10 | Does it work at 390 px (or scroll cleanly where noted)? | No | Mostly | Yes |
| 11 | Is motion explaining change rather than decorating? | No | Mostly | Yes |
| 12 | Is there clear depth and hierarchy (layers, focal point)? | Flat | Partly | Yes |
| 13 | Is the intensity proportional to state (calm until it matters)? | No | Partly | Yes |
| 14 | Can you defend every visual choice in one sentence? | No | Most | Yes |

### Quick tests

- **Squint test.** Blur the screen. Can you still tell what matters most?
- **Swap test.** Replace the product name. Does it still make sense elsewhere? If yes, make it more specific.
- **Cover test.** Cover the logo. Is it still clearly a pharmacy operations tool?
- **Volume test.** Is the loudest element the one that most needs attention?
- **Delete test.** Remove one decorative element. If nothing is lost, leave it deleted.
- **Grayscale test.** Are statuses still distinguishable without color?
- **Keyboard test.** Complete the main flow without a mouse.
- **Phone test.** Open the patient flow on a real phone.
- **Search test.** Search the code for em dashes, en dashes, `uppercase`, `tracking-` on labels, raw hex outside the token file, and emoji.

## 13. Process and evidence

### 13.1 Process for each stage

1. **Understand.** Name the role, the job, and the flow the change serves.
2. **Sketch.** Show an ASCII wireframe and the layout contract (widths, tracks, breakpoints) before building.
3. **Build with tokens.** Use tokens and shared components. No hard-coded values.
4. **Write the copy deliberately** with the rules in section 10, and run the dash search.
5. **Check states.** Loading, empty, error, disabled, and the intense state (for example an open excursion).
6. **Check motion.** Every animation has a reduced-motion path.
7. **Score it** with the rubric and note which lines need visual review.
8. **Commit small.** One concern per commit.

### 13.2 Evidence without screenshots

Screenshot evidence is replaced by automated checks plus a written review sheet per stage. This is recorded in `docs/design-system.md` section 13 and applies by default.

Because you cannot see the result, work this way:

1. **Layout contracts, not vibes.** Use the numeric contracts in sections 6 and 7 and explicit CSS grid tracks.
2. **Robust CSS.** `min-width: 0` where text can overflow, truncation with `title`, containers that scroll, `clamp()` for fluid sizes, no fixed heights on text containers.
3. **Automated checks.** Typecheck, lint, tests, build, sandbox build, dash and banned-pattern tests, computed contrast ratios for all token pairs in both themes, axe accessibility checks against rendered markup, reduced-motion checks, bundle size report.
4. **Review sheet** at `docs/design-audit/stage-X.md` containing: what changed, which screens to open with `npm run dev`, what to look at on each (in words, with the expected result), the known visual risks, rubric scores, and the lines marked "needs visual review".
5. **Honesty.** Never claim a screen looks good. Say "verified by checks" or "needs visual review".
6. **Optional screenshot budget.** If the human grants one, take at most 4 screenshots per stage, only of the hero screens named, and do not repeat a screen more than twice.

Do not change backend logic, API contracts, schema, or business rules while doing design work. Keep sandbox mode working.

### 13.3 Constraints

- Do not add more than about 60 KB gzipped of JavaScript in total across the pass. Prefer CSS and SVG over libraries. Ask before adding any dependency.
- Fonts are self-hosted, with only the weights in use.
- No third-party network requests at runtime.

## 14. Stage plan and prompts

Run each stage in a fresh session: `/clear`, then the resume prompt from `PHASE8_STAGE_PROMPTS.md`, then the stage prompt. Stop at the end of each stage and wait for approval.

**Stage 1: foundations**

```
Stage 1 of design pass 2. Follow DESIGN.md version 2 completely. No backend changes. Keep sandbox mode working. No screenshots. Verify with checks and write a review sheet.

1. Implement the tokens from section 5 (light and dark), including the depth system, gradients, hatch pattern, and motion tokens, as CSS variables exposed in Tailwind. Measure contrast for all text and graphic pairs in both themes and report the lowest ratio. Adjust values only with a written reason.
2. Fonts: IBM Plex Sans, IBM Plex Sans Condensed, and IBM Plex Mono, self-hosted with @fontsource, only the weights used. Tell me if an install fails before falling back.
3. Icons: one consistent set at 1.5 px stroke. Remove decorative icons.
4. Update or build shared components per section 8: Button, StatusBadge, SlaMeter, ThermalStrip, DepotPulse, DataTable (densities, sparkline cell), FilterChip, FormField, Dialog and Drawer, Toast with undo, CommandPalette, EmptyState with illustration slot, Skeleton, LiveDot, SplitView, Timeline and Tracker, ChartFrame.
5. Add motion utilities: number transition, staggered first-load reveal, route transition, press feedback. All with reduced-motion paths.
6. Update the dev-only component gallery to show every component and state in both themes.
7. Update the enforcement tests to match the new rules. Keep the em dash and en dash check as a hard failure. Use an allowlist for token-defined gradients and shadows. Print the allowlist.
8. Report bundle size delta.

Write docs/design-audit/stage-1.md as the review sheet. Commit in small commits. Stop and wait for approval.
```

**Stage 2: hero screens**

```
Stage 2 of design pass 2. Redesign the shell, the pharmacist queue with split view and verification panel, the cold chain monitor, and analytics, following sections 4, 6, 7.1, 7.2, 7.4, 7.5, 8, and 9. No backend changes. No screenshots. Verify with checks.

For each screen: ASCII wireframe and layout contract first, then implement, then score with the rubric.

- Shell: ink sidebar (collapsible), top bar with depot pulse, search trigger, notifications, theme toggle, user menu with Reset demo, slim demo bar.
- Queue: split view, SLA meters, safety badges, urgency sorting, keyboard shortcuts with a help overlay, live indicator, row change highlight.
- Verification: inside the detail panel with safety as the focal point and the FEFO table.
- Cold chain: thermal strip, live trace with area fill and hatched excursion, affected summary, per-batch resolution dialogs. Make this the strongest screen.
- Analytics: needs-attention strip with figures and sparklines, charts with craft, text summaries, remembered range control.
- Command palette wired in.

Test the "Simulate fridge failure" flow through the UI logic, and check that the intense state appears and respects reduced motion. Run axe on these screens. Write docs/design-audit/stage-2.md as the review sheet, listing what I should open and what to look at. Commit one screen per commit. Stop and wait for approval.
```

**Stage 3: remaining screens**

```
Stage 3 of design pass 2. Bring the rest of the app to the same level: inventory, stock ledger, patient tracker, doctor form with live safety panel, login split layout, notifications, counter pickups, drug formulary, counters and slots. Follow sections 7.3, 7.6, 7.7, 7.8, 7.9, and 8. No backend changes. No screenshots.

Design patient and doctor at 390 px first. Use empty-state illustrations built from simple geometric pharmacy objects. Add toasts with undo where an action is reversible, never for stock or safety actions. Add route transitions with reduced-motion handling. Walk through three flows by keyboard logic in tests (login, verify a prescription, book a pickup slot). Run axe. Write docs/design-audit/stage-3.md. Commit one concern per commit. Stop and wait for approval.
```

**Stage 4: polish**

```
Final stage of design pass 2. Do not add features.

1. Self-critique against DESIGN.md sections 2, 4, and 12 from the code. Name the five weakest points (flat, generic, noisy, or inconsistent) with file references, and fix the top three by simplifying or refining.
2. Consistency sweep: spacing rhythm, radius, depth levels, icon stroke, motion durations, copy.
3. Performance: report gzipped JavaScript and CSS before and after the pass, remove unused code, and confirm animations use transform and opacity.
4. Accessibility: axe on main pages, contrast for all token pairs in both themes, focus, reduced motion, and labels on new components.
5. Full checks: dash search (zero hits outside DESIGN.md examples), banned-pattern tests, typecheck, lint, tests, production build, sandbox build, and confirm the dev gallery is not in the production bundle.
6. Update docs/design-system.md and the README "Design and UX" section so every claim is true. Remove anything unverified.
7. Give me a summary, an honest list of what is not done, a merge checklist, and a manual visual review list. Do not merge.
```

**Feedback prompts**

```
Still too flat: identify which of rubric lines 12, 13, and 5 the screen fails and fix the top three. Explain each change in one sentence. No decoration that fails the purpose test in section 1.
```

```
Too busy: remove elements until each remaining one guides attention, shows state, confirms an action, or reduces effort. Keep the depth system and the signature moments.
```

```
Something looks wrong and I cannot say why: review spacing rhythm, alignment, and hierarchy on this screen, list the five most noticeable inconsistencies, and fix them with tokens only.
```

## 15. Diagnosis of the current build

From review of the live app after pass 1:

1. Consistent and accessible, but visually flat: no layered surfaces, one neutral tone, almost no shadow or motion.
2. One teal accent on dark is the only identity and reads as a default.
3. Dashboards open with equal tiles, and the queue is a board of equal columns.
4. Charts are readable but plain, with no use of thermal language, annotation, or sparklines.
5. The signature feature (cold chain) does not look special.
6. No command palette, shortcuts, live feel, or empty-state character.
7. Urgency is communicated in text, but not yet in form and intensity.

Version 2 addresses each of these through sections 4 to 9.

## 16. Definition of done for the design pass

- No em dash or en dash appears in the web app, seed data, or docs, and a test enforces it.
- Every screen scores at least 24 of 28 on the rubric, with no zero on lines 1, 2, or 3, and lines needing visual review are listed for the human.
- The pharmacist can identify the most urgent prescription and its risks from the queue without opening it.
- The cold chain screen communicates an excursion through form, pattern, text, and intensity, not color alone.
- Depot pulse, thermal strip, and SLA meter are implemented and accessible.
- Light and dark themes both meet AA contrast, and the dark theme is a considered design.
- Doctor and patient flows work at 390 px.
- Motion respects reduced motion everywhere.
- Added JavaScript stays within about 60 KB gzipped.
- `docs/design-system.md` and a written review sheet per stage under `docs/design-audit/` exist.
- Screenshot evidence was replaced on 2026-12-08 by automated checks (contrast, copy, axe, 390 px overflow, runtime) plus a written review sheet per stage. The reviewer inspects the screens in a browser and records findings in words. See `docs/design-system.md` section 13.
- CI is green and the GitHub Pages sandbox build works.