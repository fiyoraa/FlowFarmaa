# Stage A: tokens, fonts, shared components, enforcement

This is the evidence record for stage A of the design pass. It replaces the
screenshot set that earlier stages were planned to produce.

**Evidence is text and test output, not images.** Stage A was run under an
explicit instruction to take, save and view no screenshots, and to install no
browser automation for image capture. Every claim below is a command you can
re-run. Visual judgement (does the screen read in three seconds, is the hierarchy
right, does anything feel generic) is left to the person reviewing in a browser,
and the rubric lines that need it are marked `needs visual review`.

## What this stage changed

| Area | Change |
| --- | --- |
| Tokens | `src/styles/tokens.css` holds every colour as a CSS custom property for light and `[data-theme='dark']`. `tailwind.config.js` exposes them as semantic names, plus the type scale, `rounded-control`, `rounded-panel`, `shadow-overlay` |
| Fonts | IBM Plex Sans and IBM Plex Mono self-hosted through `@fontsource`, imported in `src/index.css`. The Google Fonts links are gone from `index.html` |
| Theme | `index.html` applies the saved theme before first paint. `ThemeContext` sets both `class="dark"` and `data-theme` |
| Shell | `AppShell` rebuilt on tokens: 232 px sidebar, grouped sentence-case navigation with the section 8 page names, compact header, `DemoBar`, skip link. The permanent sandbox banner is gone |
| Components | New: Button, StatusBadge, AttentionBadge, FilterChip, StageHeader, SlaIndicator, DataTable, FormField, Dialog, InlineBanner, Skeleton, EmptyState, PageHeader, DemoBar, SimulateFridgeFailure |
| Compatibility | `Modal` and the legacy badge wrappers stay as thin wrappers over the new pieces so stages B to D can migrate one screen at a time |
| Copy | 27 em and en dashes removed, 21 middle-dot separators rewritten, ampersands written out as "and", all page titles and subtitles replaced with the section 8 names, "1 SKUs" and "incident(s)" fixed |
| Titles | One title map, `src/lib/page-titles.ts`, applied per route by `RouteTitle` |
| Enforcement | `design-system.test.ts` (24 checks), `contrast.test.ts` (29 pairs), `a11y.test.tsx` (9 axe runs), and a ratchet baseline |

## Verification results

Run from the repository root on 2026-12-08.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | pass, API and web |
| Lint | `npm run lint` | pass, zero warnings |
| Tests | `npm test` | 106 API and 71 web tests pass |
| Build | `npm run build` | pass |
| Sandbox build | `VITE_DEMO_MODE=true npm run build --workspace=@flowfarmaa/web` | pass, fonts emitted into `dist/assets`, no third-party request |
| Dash and copy rules | `design-system.test.ts` | 24 checks pass |
| Contrast | `contrast.test.ts` | 29 token pairs meet WCAG in both themes |
| Accessibility | `a11y.test.tsx` | axe reports no violations on the shell and the primitives |
| 390 px layout | `npm run check:overflow --workspace=@flowfarmaa/web` | no horizontal overflow on 14 routes |
| Runtime | `npm run check:runtime --workspace=@flowfarmaa/web` | 14 routes in both themes: correct tab title, one correct h1, tokens resolving, IBM Plex Sans loaded, no console errors, no failed requests |

### Two checks were wrong at first, and were fixed

Written down because both would have looked like a pass.

1. **The 390 px overflow check could never fail.** Under Chrome mobile
   emulation the layout viewport widens to fit wide content instead of
   overflowing, so `documentElement.scrollWidth` always equalled the viewport.
   The first selftest injected a 2000 px element and the probe reported a 1560 px
   viewport. Fixed by probing a fixed 390 px layout viewport (`mobile: false`).
   The selftest now catches the injected element on all 14 routes.
2. **The runtime audit reported 28 failures on its first run.** Two causes, both
   real: the audit ran against a non-demo build, so every data call went to a
   dead backend, and the sign-in and register pages used the brand name as their
   h1 instead of the page name. Fixed by auditing the demo build and by making
   "Sign in" and "Register" the h1, with the brand mark demoted to a span.

### One documented figure was wrong

`docs/design-system.md` listed `accent` on `accent-subtle` as 5.81 and 6.73. The
real figures are 5.71 and 6.34. 5.81 and 6.73 are `accent` on `surface-subtle`.
Corrected in both the document and the test.

## Rubric score

Scored from the code and the checks above. Lines 1, 2, 3, 5, 11 and 12 need a
person looking at the screen; the score below is what the checks can support, not
a claim that the screens are finished.

| # | Question | Score | Basis |
| --- | --- | --- | --- |
| 1 | Next action obvious in 3 seconds | needs visual review | Stage A did not rebuild any screen body. Only the shell is new |
| 2 | Risk visible without hunting | needs visual review | Same: queue, cold chain and analytics bodies are untouched |
| 3 | Status shown with text and shape | 2 | StatusBadge always carries a label and an icon shape. Enforced by the family map and asserted in `a11y.test.tsx` |
| 4 | Layout matches content | needs visual review | Shared pieces exist; screens still use their old layout |
| 5 | Could belong to any generic dashboard | needs visual review | The shell no longer could (232 px nav, section 8 names, calm header). The bodies still can |
| 6 | Copy specific and consistent | 2 | 24 copy checks pass, titles map to one name per page, runtime audit confirms each tab title |
| 7 | Loading, empty and error states | 2 | LoadingState, EmptyState, ErrorAlert, SuccessBanner and Skeleton are token-based; `a11y.test.tsx` exercises three of them |
| 8 | Numbers aligned, consistent units | needs visual review | Type scale and tabular numerals exist; old tables have not been migrated |
| 9 | Keyboard usable, AA contrast | 2 | 29 contrast pairs pass, axe clean, focus ring tokenised, dialogs trap focus |
| 10 | Works at 390 px | 2 | No overflow on 14 routes, verified by a self-tested probe |
| 11 | Motion limited to user actions | needs visual review | Tokens define the rule; old chart and page bodies unchanged |
| 12 | Every visual choice defensible | needs visual review | Depends on the rebuilt screens |

Shell only, the score is 14 of the 16 points lines 3, 6, 7, 9 and 10 can
support. No zero on lines 1, 2 or 3. The rubric is not 20 of 24 for the product
yet, and will not be until stages B to D rebuild the screens.

## What you should look at, and what to check

Serve the demo locally, then open these in a browser. Everything below is a
question only your eyes can answer.

```
$env:VITE_DEMO_MODE="true"; npm run dev --workspace=@flowfarmaa/web
```

Sign in with any account from the sign-in page (the list fills the form on
click). Password `DemoPass123!`.

| Where | What to check |
| --- | --- |
| `/login` at 390 px wide | Is "Sign in" the first thing you read? Does the account list feel like a way in, not a menu? |
| `/pharmacist` as Maya Putri | The app shell: does the 232 px left nav group by job? Is the header quiet enough that the work starts at the top? |
| Same page, dark theme | Toggle it in the header. Is the dark theme calm, or does it read as a default dark dashboard? |
| `/admin/cold-chain` as Rina Kusuma | The `Simulate fridge failure` control now lives in the toolbar. Check it is discoverable once the page body is rebuilt in stage B |
| Any page | Is the demo bar one quiet 32 px strip that dismisses once per session, rather than a banner on every page? |
| Any two different roles | Does the navigation show only that role's pages, grouped in sentence case? |

Send your findings in words. I will translate them into changes and re-run the
same checks.

## Known gaps carried into stage B

- The screen bodies still use the old palette classes and radii. The ratchet in
  `design-system.test.ts` records the exact count per file and forbids it from
  rising. Current: 326 raw hex values, 222 off-token radius classes and 1062
  palette colour utilities across 16 files. Every one must reach zero by the end
  of stage D.
- `Modal` and the legacy badge wrappers exist only so the unmigrated screens
  compile. Stage D deletes them.
- The composite components (`FridgeRow`, `AttentionStrip`, `Timeline`,
  `FefoTable`) are deliberately not built yet. Each is built in the stage that
  first uses it, so it ships with a real use and a test.
