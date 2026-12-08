# Design pass 2 progress

Specification: `DESIGN.md` version 2. Resume here if the session stops.

The plan is ten steps. Each step ends with the checks (typecheck, lint, tests,
the browser probes), a green tree, and one or more small commits. This file is
updated after every step so a killed session can resume from the last green
commit.

## Where the work stands

The working tree is clean. All committed work passes typecheck, lint, tests, the
build, and the three browser probes. Step 9 is done. Step 10 (polish,
documentation, final report) is next.

| Step | Scope                                            | Status | Commit                                     | Notes                                                                                                                     |
| ---- | ------------------------------------------------ | ------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 1    | Foundations: tokens, fonts, helpers, enforcement | done   | `ef0a640`                                  | Tokens, Tailwind theme, condensed font, allowlist, contrast test                                                          |
| 2    | Shared components and dev gallery                | done   | `9c29e8d`                                  | Section 8 components, motion utilities, `/dev/components` gallery                                                         |
| 3    | Shell: ink sidebar, depot pulse, command palette | done   | `eabd378`                                  | Sidebar collapsible and ink, palette wired, depot pulse in the top bar                                                    |
| 4    | Pharmacist queue and verification                | done   | `eabd378`                                  | Split view, SLA meters, shortcuts, verification inside the detail panel                                                   |
| 5    | Cold chain signature screen                      | done   | `764aa8c`                                  | Thermal strip, trace with hatched excursion, per-batch resolution                                                         |
| 6    | Analytics and seed data (10+ days waiting time)  | done   | `7787a19`                                  | Attention strip with sparklines, target-labelled chart, remembered range                                                  |
| 7    | Inventory and stock ledger                       | done   | `3fe4822`                                  | Three stock columns, stock bar, density toggle, movement hue in the ledger                                                |
| 8    | Patient, doctor, login, register                 | done   | `df47a87`                                  | Tracker timeline, bottom tab bar, live safety panel, split sign-in                                                        |
| 9    | Remaining pages                                  | done   | `aaf58a4`, `a76c1a2`, `6ed1cbc`, `0e43e04` | Notifications, counter pickups, counters and slots, drug formulary; route transition; keyboard flow tests; page-level axe |
| 10   | Polish, docs, verification                       | todo   |                                            | Self-critique, consistency sweep, full checks, docs, final report                                                         |

Earlier session-boundary note: an earlier version of this table pointed step 1
at `50a0d15` and the shell at `eabd378`, and said nothing had been left on disk
after step 8. Git log is the authority: step 1 is `ef0a640`, the shell and queue
share `eabd378`, and the resume found one uncommitted line, the start of the
route transition, which is now `0e43e04`.

## Bundle

Measured with `VITE_DEMO_MODE=true npm run build --workspace=@flowfarmaa/web`
then `node apps/web/scripts/bundle-size.mjs`. Budget from DESIGN.md section 13.3
is about 60 kB gzipped of JavaScript added across the pass.

| Point                        | JS gzipped | CSS gzipped |
| ---------------------------- | ---------- | ----------- |
| Pre-pass baseline (measured) | 248.8      | 7.5         |
| After step 8 (measured)      | 248.8      | 7.5         |
| After step 9 (measured)      | 249.5      | 7.5         |

The budget target is about 308.8 kB against the measured baseline. Step 9 added
0.7 kB gzipped. The earlier figure attributed the pass a bigger head start than
the tree reproduces, so the figures above are the ones to trust.

## Deviations recorded so far

- The dev gallery is a lazy static import in the router, so it is part of the
  production bundle on GitHub Pages: it doubles as a reviewer tour. The cost is
  measured in the bundle figure above, not hidden.
- `useToast` returns a silent no-op outside `ToastProvider` rather than throwing,
  so a page can be mounted on its own in a test without a blank screen.
- The queue's detail panel is one component used both in the split view and on
  the `/pharmacist/prescriptions/:id` route, so there is one verification screen
  and not two.
- The `accent` colour token was a legacy alias of `action`. It was retired in
  `ff50a5e` once the last call site moved.
- The route transition ends at `transform: none` rather than `translateY(0)` so a
  `position: fixed` child keeps the viewport as its containing block.
- The pickup slot list is a custom radiogroup mapped to native keyboard
  behaviour (one tab stop, arrow keys, Home and End) rather than native radio
  inputs, so each slot can carry the time, counter and places-left in one row.
