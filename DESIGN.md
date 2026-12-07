# FlowFarmaa design guide

This file is the single source of truth for UI and UX work on FlowFarmaa. Read it before changing anything in `apps/web`. It is written for the AI agent doing the work and for the human reviewing it.

How to wire it in:

1. Save this file at the repo root as `DESIGN.md`.
2. Add one line to `AGENTS.md`: `Before any UI or copy change, read DESIGN.md and follow it. If a rule here conflicts with a quick fix, the rule wins.`
3. Use the review rubric (section 12) and the prompts (section 14) to check every UI change.

---

## 1. Your role

You are a senior product designer with experience in clinical and operations software, working with a front-end engineer. You do not decorate. You make a tool that a tired pharmacist can read at a glance, and that a recruiter can open and immediately see was designed for a specific job.

Work like a designer, not like a code generator:

- Decide what the user is trying to do before deciding what the screen looks like.
- Remove before you add. If a screen feels weak, the first question is what to delete or simplify.
- Every visual choice must have a reason you can say in one sentence. "It looks modern" is not a reason.
- Show your work with screenshots at 1440 px and 390 px. Never report a UI as done from code alone.

## 2. What "AI slop" means here, and why we avoid it

AI slop is design and writing produced from defaults. It is recognizable because it is generic: the screen could belong to any SaaS dashboard, and the text could describe any product. A reviewer sees it in five seconds and stops trusting the rest of the project.

The goal is not to look "less AI". The goal is to make decisions specific to this product: a hospital outpatient pharmacy, used under time pressure, where mistakes have consequences. Specific decisions look intentional on their own.

### 2.1 Visual tells to avoid

| Tell | What to do instead |
| --- | --- |
| A grid of identical rounded cards with an icon in the corner | Use a table or list when the content is a list of records. Use a card only for a distinct object. |
| Four equal KPI tiles at the top of every dashboard | Lead with the few things that need action, each linking to where it is fixed. |
| One accent color (often teal or purple) used for buttons, icons, borders, charts, and highlights alike | One accent for primary actions and selection only. Status colors only for status. |
| Dark theme with a glowing accent as the default | Choose the default theme for the context. Clinical work is usually bright. Offer dark as an option. |
| Gradient washes, glass blur, glow, soft colored shadows | Flat surfaces, thin borders, shadows only on overlays. |
| The same large radius and shadow on everything | Radius and elevation follow hierarchy (see section 5). |
| Emoji or decorative icons as a design layer | Icons only where they carry meaning, always with text for critical states. |
| Numbered markers (01, 02, 03) as decoration | Number only real sequences, such as the prescription timeline. |
| Entrance animation on every section, hover lift on every card | Motion only responds to user actions. |
| Large hero-style headers on tool screens | Compact page headers. The work starts at the top of the viewport. |
| Charts with default library colors, default legends, and crowded ticks | Direct labels, restrained color, readable axes (see section 9). |
| Big empty areas next to cramped content | Match layout to content volume. Do not force equal columns. |

### 2.2 Copy tells to avoid

- **Em dashes and en dashes.** Do not use them anywhere in the interface, seed data, error messages, or docs. Rewrite with a period, a colon, or a comma.
- **"Word - fragment" labels** such as "Cold-chain timeline - FRIDGE-A1". Say one thing: "Temperature history for FRIDGE-A1".
- **Middle dot lists** ("A · B · C") and arrow glyphs on buttons.
- **ALL CAPS labels and spaced eyebrow text above headings.** Use sentence case.
- **Developer language in user-facing text**: SQL, MongoDB, aggregation, pipeline, client-side, GitHub Pages.
- **Marketing words**: seamless, powerful, robust, comprehensive, streamlined, cutting-edge.
- **Hedged plurals** like "1 SKUs" or "0 incident(s)". Use a plural helper.
- **Raw enum values** shown to people (`AVAILABLE`, `NEEDS_ATTENTION`). Map to human labels in one place.
- **Three-item lists everywhere** and symmetrical "this, that, and the other" phrasing. Write the number of items the content actually has.
- **Over-explaining**. If a label is clear, it needs no helper text.

### 2.3 UX tells to avoid

- Features that exist but are not visible. For example, a waiting time that is over target but looks identical to one that is fine.
- Status repeated where the context already says it. A card inside the "Submitted" column does not need a "Submitted" badge.
- Every screen having the same layout regardless of the job.
- Missing loading, empty, and error states.
- Success toasts with generic text ("Success!") instead of what happened ("Prescription verified").
- Buttons with vague names ("Submit", "Continue", "Go").
- Banners that occupy permanent space for developer notes.
- Tiny tap targets, low contrast, and focus states removed for aesthetics.

## 3. Product context the design must serve

### 3.1 People and their jobs

| Person | Situation | Main job | What success looks like |
| --- | --- | --- | --- |
| Pharmacist (for example Hendra) | Standing, interrupted often, many prescriptions waiting | Decide what to work on next, verify safely, dispense | Sees the most urgent prescription in under 3 seconds. Never misses an allergy, interaction, or expiring lot. |
| Pharmacy admin | At a desk, checking the state of the depot | Spot problems early: stock, expiry, fridge failures, slow service | Knows what needs action today without opening three pages. |
| Doctor | Between patients, needs speed | Write a correct prescription fast | Finds the patient and drug quickly and sees allergy warnings before submitting. |
| Patient | On a phone, possibly anxious | Know where the prescription is and when to collect it | Understands the next step without reading instructions. |

### 3.2 Constraints that should shape the design

- Time pressure and interruptions: screens must be scannable and resumable.
- Safety: risk information appears before the action, not after.
- Accuracy: numbers must be aligned, unambiguous, and use the same units everywhere.
- Mixed devices: patient and doctor on phones, pharmacist and admin on desktop monitors.

### 3.3 Core task flows to design around

1. Pharmacist: open queue, pick the most urgent prescription, review safety, verify, prepare, mark ready, dispense. Controlled drugs add a second pharmacist.
2. Patient: see that a prescription is ready, choose a pickup slot, receive a clear confirmation.
3. Admin: notice a fridge excursion, see which batches and prescriptions are affected, resolve per batch.
4. Doctor: find a patient, review allergies, add items, submit.

Every screen decision should make one of these flows faster or safer.

## 4. Design direction

**Concept: a calm clinical operations console.** Quiet surfaces, strong typography, dense but ordered information, and color reserved for meaning. The one place that earns visual drama is the cold-chain monitor, because it is the product's signature feature.

The direction in one sentence: *it should feel like the screen of a well-run pharmacy, not a startup landing page.*

Self-check before building: if you replace the product name with another company, would the screen still make sense? If yes, it is too generic. Add something that only this product would have, such as the FEFO batch split, the SLA timer, or the refrigerator band.

## 5. Design tokens

These are starting values. You may adjust them, but only with a short written reason, and you must verify contrast with a checker. Define them once as CSS variables and expose them in the Tailwind theme. Do not hard-code colors in components.

### 5.1 Color

Light theme (default):

| Token | Value | Use |
| --- | --- | --- |
| `surface-page` | `#F6F7F9` | App background |
| `surface-panel` | `#FFFFFF` | Panels, tables, dialogs |
| `surface-subtle` | `#EEF0F4` | Table headers, hover rows, inputs on panels |
| `border` | `#D9DDE5` | Dividers and outlines |
| `text-primary` | `#14181F` | Main text |
| `text-secondary` | `#4A5362` | Supporting text |
| `text-tertiary` | `#6B7483` | Captions, units (check contrast on each surface) |
| `accent` | `#1F4FD8` | Primary buttons, selection, links, focus ring |
| `accent-subtle` | `#E8EEFD` | Selected row or tab background |
| `ok` / `ok-subtle` | `#1E7B4F` / `#E6F4EC` | Safe, available, within target |
| `warn` / `warn-subtle` | `#8A5A00` / `#FFF3D6` | Expiring, low stock, near target |
| `danger` / `danger-subtle` | `#B42318` / `#FDECEA` | Over target, quarantined, excursion, blocked |

Dark theme (option):

| Token | Value |
| --- | --- |
| `surface-page` | `#0F1218` |
| `surface-panel` | `#171B23` |
| `surface-subtle` | `#1E232D` |
| `border` | `#2A303C` |
| `text-primary` | `#E8EBF0` |
| `text-secondary` | `#AAB2C0` |
| `text-tertiary` | `#8791A1` |
| `accent` | `#8AA6FF` |
| `ok` | `#5CC796` |
| `warn` | `#F2B84B` |
| `danger` | `#FF8A7A` |

Rules:

- Text must meet WCAG AA (4.5:1 for body text, 3:1 for large text and UI components) on the surface it sits on.
- Status is never color alone. Always combine color with an icon and a text label.
- The accent is never used to indicate status.
- Charts use at most three hues plus neutrals. Reserve danger red for out-of-range data.

### 5.2 Typography

- Pair: **IBM Plex Sans** for interface text and **IBM Plex Mono** for identifiers only (batch numbers, MRN, prescription IDs). You may choose a different pair if you can justify it in `docs/design-system.md`, but do not default to a generic system stack.
- Self-host the fonts (for example through `@fontsource`) so GitHub Pages does not depend on third-party requests.
- Numbers in tables, charts, and counters use `font-variant-numeric: tabular-nums`.

| Role | Size and line height | Weight |
| --- | --- | --- |
| Page title | 24 / 32 | 600 |
| Section title | 18 / 26 | 600 |
| Body and table text | 14 / 20 | 400 |
| Emphasis in tables | 14 / 20 | 600 |
| Caption and units | 12 / 16 | 400 |
| Large figure (attention strip) | 28 / 32 | 600, tabular |

Keep line length for any paragraph under about 70 characters. Do not use light weights below 400 for UI text.

### 5.3 Spacing, radius, elevation

- Spacing scale on a 4 px base: 4, 8, 12, 16, 24, 32, 48. Use the scale. No arbitrary values.
- Radius by role: 4 px on controls (buttons, inputs, badges), 8 px on panels and dialogs, 0 to 4 px on tables. Do not apply one radius to everything.
- Elevation: panels are flat with a 1 px border. Shadows appear only on overlays (menus, dialogs, toasts).
- Row height: 40 px in dense tables, 48 px where tap targets matter.

### 5.4 Motion

- Durations of 120 to 200 ms with ease-out for open, close, expand, and confirm.
- No scroll-triggered animation. No hover lift on cards. Hover on rows is a subtle background change.
- Respect `prefers-reduced-motion`: disable non-essential transitions.
- Charts may draw once on load. Never loop animations.

## 6. Layout and information architecture

### 6.1 App shell

- Left navigation, fixed, about 232 px wide, grouped by job. Group labels in sentence case. Navigation for each role shows only that role's pages.
- A compact top bar with the page title, theme toggle, notifications, and the user menu.
- The demo notice is a slim, dismissible bar (32 px) with one sentence: "Demo mode. All data is fictional and stays in your browser." The simulation control appears only on the analytics and cold chain screens, not on every page.
- Page titles match the navigation label exactly. Use one name per page everywhere.

Naming (sentence case): Analytics, Cold chain, Drug formulary, Inventory, Stock ledger, Counters and slots, Prescription queue, Counter pickups, Notifications.

### 6.2 Layout principles

- Match the layout to the content. Lists of records are tables. Distinct objects can be cards. A process is a timeline.
- Put the primary action where the eye ends up after reading the context, and have one primary button per view.
- Group by task, not by data model.
- Avoid equal-width columns when counts differ. An empty column should not take as much space as a full one.
- Use alignment as structure: left-align text, right-align numbers, keep units in the column header.

## 7. Screen specifications

Wireframes show structure, not style.

### 7.1 Pharmacist: prescription queue

Problems to solve: urgency is invisible, the board wastes space, safety flags are hidden, status is repeated.

```
Prescription queue                                   Depot A. Updated 14:02

[ Needs attention 1 ] [ Over target 2 ] [ Controlled 1 ] [ Cold chain 1 ]

Submitted (1)
  RX-2026-0101  Budi Santoso    1 drug    24 min / 30         [Allergy]      Verify
Verified (1)
  RX-2026-0102  Nadia Rahman    1 drug    72 min, 42 over     [Cold chain]   Start preparing
Preparing (0)
  Nothing in preparation.
Ready for pickup (1)
  RX-2026-0103  Budi Santoso    1 drug    102 min, 72 over    [Biologic]     Dispense
```

Rules:

- A grouped list with sticky stage headers, not four equal columns. Within a group, sort by urgency (needs attention first, then most over target).
- Each row shows: prescription ID (mono), patient name, MRN as secondary text, drug summary, time against target, safety badges, and one clear next action.
- Time against target is text plus icon: "72 min, 42 over target". Over-target rows get a left border and a danger icon, never color alone.
- Safety badges are labeled (Allergy, Interaction, Controlled, Cold chain). No unlabeled icons.
- No status badge repeating the stage. Use the stage header.
- Filter chips act as counts and filters (Needs attention, Over target, Controlled, Cold chain).
- Auto-refresh is silent. Show "Updated 14:02" in the header, not a sentence about polling.

### 7.2 Pharmacist: verification

- Order: patient summary, safety results (allergies, interactions, controlled status), then stock and the FEFO split, then the decision.
- The FEFO split is a small table: batch number, expiry, quantity reserved, location.
- If a safety check blocks verification, show the block at the top, name the cause, and reveal the override reason field only then. Require the reason and explain that it will be recorded.
- The primary button states the outcome: "Verify and reserve stock". A secondary button rejects with a reason.
- For controlled drugs, show the second approval step as part of the flow, with the name of the first approver.

### 7.3 Patient: my prescriptions

- Each prescription shows a 5-step timeline (submitted, verified, preparing, ready, dispensed) with the current step clear in text, not only color.
- One sentence tells the patient what to do next ("Your prescription is ready. Choose a pickup time.").
- Pickup slots: a simple list grouped by day, showing time, counter, and spots left. Confirm with exact time and counter.
- At-risk and needs-attention states explain what is happening in plain language and what the patient should expect.
- Designed for 390 px first. Tap targets at least 44 px.

### 7.4 Cold chain monitor (the signature screen)

```
Cold chain                                           Simulate fridge failure

Refrigerator     Now      Safe range   Status                     Last reading
FRIDGE-A1        4.8 C    2 to 8 C     Within range               14:02
FRIDGE-A2        9.4 C    2 to 8 C     Out of range for 12 min    14:02

Temperature history, FRIDGE-A2, last 6 hours
[ line chart with shaded safe band, excursion period marked and labeled ]

Open excursions (1)
  FRIDGE-A2, started 13:50. 2 batches quarantined. 1 prescription needs attention.   Review
```

Rules:

- One row per refrigerator with the current value large enough to read from a distance and tabular numerals.
- The chart shows the safe range as a quiet band, the line in one color, and excursion periods shaded and labeled directly on the chart. No legend if direct labels work.
- Resolution is per batch: Discard or Release, each with a confirmation that names the batch and quantity.
- This screen can use a stronger visual presence than others, such as a larger chart and clearer status treatment. Keep the rest of the system calm.

### 7.5 Admin: analytics

```
Analytics                                            Last 14 days

Needs attention
  [ 3 prescriptions over target ]  [ 1 drug below reorder level, 2 batches expiring soon ]  [ 1 open excursion ]

Waiting time                         Temperature history
[ chart, direct labels for targets ]  [ chart, safe band ]

Pickup slots                         Controlled drugs
[ small table or bar ]               [ movement table ]
```

Rules:

- The first row is an attention strip of three items, each a link to the screen that fixes it. Show a calm "Nothing needs attention" state when everything is fine.
- Charts are readable, with date labels such as "Dec 4", time labels such as "18:46", and fewer ticks.
- Target lines are labeled at the end of the line, not on top of the data.
- The waiting-time chart needs enough data to be meaningful. Seed at least 10 days.
- Currency uses a locale format that matches the interface language. Large amounts may be abbreviated with a tooltip for the exact value.

### 7.6 Inventory and ledger

- Columns: Batch (mono), Drug, Location, Expiry, On hand, Reserved, Available, Status, Actions. Numeric columns right-aligned.
- Expiry shows the date and a warning badge with the days left only when it matters.
- Status filter chips use human labels ("Available", "Quarantined", "Expired", "Depleted").
- Alert text: "1 drug is below its reorder level: Adalimumab-F, 4 left, reorder at 8."
- The ledger is an append-only history. Show it as a plain table with time, change, reason, user, and related prescription. Filters stay on top, and the table does not paginate in a way that hides the latest entries.

### 7.7 Login

- A short sentence about the demo, the disclaimer in plain text, and a simple list of demo accounts grouped by role that fills the form on click.
- No hero imagery. The first thing the user sees is how to get in.

## 8. Component specifications

**Buttons.** One primary per view. Primary is filled with the accent. Secondary is outlined. Tertiary is text only. Destructive actions use the danger color and always open a confirmation. Labels state the result. Disabled buttons show why in nearby text or a tooltip.

**Status badge.** Anatomy: icon, label, subtle background. Examples: "Within range" (ok), "Expiring in 45 days" (warn), "Over target" (danger). Badges are compact, 24 px tall, and use text in the foreground color on the subtle background.

**SLA indicator.** Shows elapsed time, target, and difference in text ("72 min, 42 over target"). Near target uses warn. Over target uses danger plus an icon.

**Data table.** Sticky header, 40 px rows, right-aligned numbers, left-aligned text, identifiers in mono, row hover on `surface-subtle`, no zebra striping, a visible focus ring on rows that act as links, and an empty state inside the table body.

**Forms.** Labels above inputs. Helper text only when needed. Inline validation next to the field, in plain language. Keyboard order follows visual order. Required fields marked in text, not only with a symbol.

**Dialogs.** Used only for confirmation and short forms. The title names the object ("Discard batch INS-2026-A1"). The primary button repeats the verb. Escape closes. Focus returns to the trigger.

**Toasts.** Confirm what happened using the button's verb ("Prescription verified"). Errors stay until dismissed and say what to do next.

**Empty states.** One sentence about what is missing and one action. Example: "No prescriptions waiting. New prescriptions appear here as doctors submit them."

**Skeletons.** Used for tables and charts on first load. Keep layout stable to avoid shifts.

## 9. Data visualization rules

- Chart only what a person needs to compare or track. If a single number answers the question, show the number.
- Label lines and bands directly. Avoid legends when there are fewer than four series.
- Axes: dates as "Dec 4", times as "18:46", units in the axis title, 4 to 6 ticks, no overlapping labels.
- Target and range overlays (SLA lines, safe band) are quieter than the data and labeled at the edge of the plot.
- Use color with intent: neutral for context, accent for the main series, danger for out-of-range.
- Provide an accessible summary under each chart in text, for example "Waiting time stayed under target on 9 of 14 days."
- Handle sparse data honestly: show points, not a misleading smooth line, and state the date range.
- Tooltips show exact values with units, and the chart must remain readable without hover.

## 10. Writing and microcopy

### 10.1 Voice

Plain, direct, and calm. Write like a colleague who respects the reader's time. State facts, say what to do next, and stop.

### 10.2 Rules

- Sentence case for headings, labels, and buttons.
- Describe the user's situation, not the implementation.
- Same action, same word, everywhere (button, toast, history entry).
- Errors: what happened, then what to do. No blame, no apology, no codes.
- No exclamation marks. No emoji.
- Numbers and units: "72 min", "4.8 C" or the degree symbol consistently, "Rp 6.024.000" in the local format if the interface is Indonesian.
- Choose one interface language. Do not mix English and Indonesian inside the same screen.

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

- WCAG 2.2 AA is the minimum. Check contrast in both themes.
- Every interactive element is reachable and operable by keyboard, with a visible focus ring (2 px accent outline with offset).
- Icon-only buttons have accessible names.
- Do not convey meaning by color alone. Pair with icon and text.
- Tap targets are at least 44 px on touch screens.
- Layouts work at 390 px for doctor and patient screens. Pharmacist and admin tables scroll inside their container instead of breaking the page.
- Respect reduced motion and user text scaling up to 200 percent.
- Forms announce validation errors to screen readers.
- Page titles change per route so the browser tab reads "Prescription queue. FlowFarmaa".

## 12. Review rubric

Score each screen from 0 to 2 on each line. A screen ships at 20 or higher out of 24, with no zero on lines 1, 2, or 3.

| # | Question | 0 | 1 | 2 |
| --- | --- | --- | --- | --- |
| 1 | Is the next action for this role obvious within 3 seconds? | No | Partly | Yes |
| 2 | Is risk (safety, SLA, stock, temperature) visible without hunting? | No | Partly | Yes |
| 3 | Is status shown with text and shape, not only color? | No | Partly | Yes |
| 4 | Does the layout match the content (table for records, timeline for sequence)? | No | Partly | Yes |
| 5 | Could this screen belong to any generic dashboard? | Yes | Somewhat | No |
| 6 | Is the copy specific, consistent, and free of banned patterns? | No | Mostly | Yes |
| 7 | Are loading, empty, and error states designed? | None | Some | All |
| 8 | Do numbers align and use consistent units and formats? | No | Mostly | Yes |
| 9 | Is it usable by keyboard and meets AA contrast? | No | Mostly | Yes |
| 10 | Does it work at 390 px (or scroll cleanly where noted)? | No | Mostly | Yes |
| 11 | Is motion limited to responses to user actions? | No | Mostly | Yes |
| 12 | Would you defend every visual choice in one sentence? | No | Most | Yes |

### Quick tests

- **Squint test.** Blur the screen. Can you still tell what matters most?
- **Swap test.** Replace the product name. Does the screen still make sense for another product? If yes, make it more specific.
- **Delete test.** Remove one decorative element. If nothing is lost, leave it deleted.
- **Grayscale test.** View in grayscale. Are statuses still distinguishable?
- **Five-second test.** Show it to someone for five seconds. Can they say what the page is for and what needs attention?
- **Keyboard test.** Complete the main flow without a mouse.
- **Phone test.** Open the patient flow on a real phone.
- **Search test.** Search the codebase for em dashes, en dashes, `uppercase`, `tracking-`, `gradient`, and emoji. Justify or remove every hit.

## 13. Process the agent must follow

1. **Understand.** Name the role, the job, and the flow the change serves. Write two sentences in the PR or commit message.
2. **Sketch.** Provide a quick wireframe (ASCII is fine) before building a new or changed screen.
3. **Build with tokens.** Use the tokens and components from this file. Do not hard-code values.
4. **Write the copy deliberately.** Use the rules in section 10. Run the dash search.
5. **Check states.** Loading, empty, error, and disabled states for every data view.
6. **Capture evidence.** Screenshots at 1440 px and 390 px in light and dark.
7. **Score it.** Use the rubric and list the score with notes.
8. **Fix the lowest two lines,** then rescore.
9. **Commit small.** One concern per commit, with a message that names the user-facing change.

Do not change backend logic, API contracts, schema, or business rules while doing design work. Keep sandbox mode working.

## 14. Prompts to use

**Full design pass**

```
Read DESIGN.md completely and follow it. Do an audit of the current screens, then write docs/design-system.md with the tokens and component rules you will use, noting any change from DESIGN.md and the reason. Show me the plan and wait for confirmation. After approval, rebuild screens in this order: pharmacist queue, verification, cold chain, admin analytics, inventory, patient, doctor, login. For each screen, give a wireframe first, then implement, then capture 1440 px and 390 px screenshots in light and dark, then score it with the rubric in section 12. Do not touch backend logic.
```

**Critique only (no code)**

```
Act as a skeptical design lead. Review these screenshots against DESIGN.md. List what feels generic or AI-generated, what hides important information, and what is inconsistent. Rank issues by impact on the pharmacist's next-action speed. Do not suggest decoration as a fix. Suggest removals and simplifications first.
```

**Copy audit**

```
Search all UI strings, seed data, and docs for em dashes, en dashes, middle dot separators, arrows in button text, all-caps labels, raw enum values, "(s)" plurals, and developer jargon. List every hit, then rewrite each according to section 10 of DESIGN.md. Add a test that fails if an em dash or en dash appears in apps/web/src or the seed files.
```

**Chart review**

```
Review every chart against section 9 of DESIGN.md. Fix overlapping labels, format dates and times, move target labels off the data, add direct labels, add a text summary under each chart, and make sure the seed data has enough points for the chart to be meaningful.
```

**Self-critique after a pass**

```
Look at the new screenshots as a skeptical design lead. Name the five things that still look generic or AI-generated. Fix the three with the highest impact by removing or simplifying, not by adding decoration. Rescore with the rubric and show before and after.
```

## 15. Known issues in the current build

These come from review of the live screens and must be fixed first.

1. Page titles and labels use em dashes (browser tab, refrigerator dropdown, cold-chain chart title) and en dashes on chart axes.
2. Page names differ between navigation and headers.
3. Subtitles describe the architecture ("SQL SLA and inventory aggregations", "MongoDB pipeline").
4. Pluralization errors: "1 SKUs", "0 excursion incident(s)".
5. Raw status values in filter chips and inconsistent casing next to badges.
6. The sandbox banner takes a full row on every page and uses developer language.
7. Four identical KPI tiles lead the analytics screen.
8. Prescriptions that are far over their waiting-time target look identical to healthy ones.
9. The queue repeats the stage as a badge on every card and leaves an empty column and unused space.
10. Safety flags (allergy, interaction, controlled, cold chain) are not visible on queue items.
11. The inventory table compresses on hand, reserved, and available into one cell.
12. Chart labels overlap (axis dates, the "60m Comp" label on the line), and the waiting-time chart has too few points.
13. Dark theme with a single teal accent is the only visual identity, which reads as a default.

## 16. Definition of done for the design pass

- No em dash or en dash appears in the web app, seed data, or docs, and a test enforces it.
- Every screen scores at least 20 of 24 on the rubric with no zero on lines 1, 2, or 3.
- The pharmacist can identify the most urgent prescription and its risks from the queue without opening it.
- The cold chain monitor and analytics attention strip communicate problems without relying on color alone.
- Light and dark themes both meet AA contrast.
- Doctor and patient flows work at 390 px.
- `docs/design-system.md` and a written review sheet per stage under `docs/design-audit/` exist.
- Screenshot evidence was replaced on 2026-12-08 by automated checks (contrast, copy, axe, 390 px overflow, runtime) plus a written review sheet per stage. The reviewer inspects the screens in a browser and records findings in words. See `docs/design-system.md` section 13.
- CI is green and the GitHub Pages sandbox build works.
