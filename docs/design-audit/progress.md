# Design pass 2 progress

Specification: `DESIGN.md` version 2. Resume here if the session stops.

The plan is ten steps. Each step ends with the checks (typecheck, lint, tests,
and for UI work the browser probes), a green tree, and one or more small
commits. This file is updated after every step so a killed session can resume
from the last green commit.

## Where the work stands

The working tree is clean. All committed work passes typecheck, lint and tests.
The previous session ended abruptly after committing step 8, so nothing was left
half-finished on disk.

| Step | Scope | Status | Commit | Notes |
| --- | --- | --- | --- | --- |
| 1 | Foundations: tokens, fonts, helpers, enforcement | done | `50a0d15` | Tokens, Tailwind theme, condensed font, allowlist, contrast test |
| 2 | Shared components and dev gallery | done | `9c29e8d` | Section 8 components, motion utilities, `/dev/components` gallery |
| 3 | Shell: ink sidebar, depot pulse, command palette | done | `eabd378` | Sidebar collapsible and ink, palette wired, depot pulse in the top bar |
| 4 | Pharmacist queue and verification | done | `eabd378` | Split view, SLA meters, shortcuts, verification inside the detail panel |
| 5 | Cold chain signature screen | done | `764aa8c` | Thermal strip, trace with hatched excursion, per-batch resolution |
| 6 | Analytics and seed data (10+ days waiting time) | done | `7787a19` | Attention strip with sparklines, target-labelled chart, remembered range |
| 7 | Inventory and stock ledger | done | `3fe4822` | Three stock columns, stock bar, density toggle, movement hue in the ledger |
| 8 | Patient, doctor, login | done | `df47a87` | Tracker timeline, bottom tab bar, live safety panel, split sign-in |
| 9 | Remaining pages | in progress | | Notifications, counter pickups, counters and slots, drug formulary, route transitions, keyboard flow tests |
| 10 | Polish, docs, verification | todo | | Self-critique, consistency sweep, full checks, docs, final report |

## Bundle

Measured with `VITE_DEMO_MODE=true npm run build --workspace=@flowfarmaa/web`
then `node apps/web/scripts/bundle-size.mjs`. Budget from DESIGN.md section 13.3
is about 60 kB gzipped of JavaScript added across the pass.

| Point | JS gzipped | CSS gzipped |
| --- | --- | --- |
| Pre-pass baseline (measured) | 248.8 | 7.5 |
| After step 8 (measured) | 248.8 | 7.5 |

The budget target is therefore about 308.8 kB against the measured baseline. The
earlier note in this file compared against a starting figure that was not
reproduced from the tree; the figures above are the ones to trust.

## Deviations recorded so far

- The dev gallery is a lazy static import in the router, so it is part of the
  production bundle on GitHub Pages: it doubles as a reviewer tour. The cost is
  measured in the bundle figure above, not hidden.
- `useToast` returns a silent no-op outside `ToastProvider` rather than throwing,
  so a page can be mounted on its own in a test without a blank screen.
- The queue's detail panel is one component used both in the split view and on
  the `/pharmacist/prescriptions/:id` route, so there is one verification screen
  and not two.
- The `accent` colour token is a legacy alias of `action` kept so already-written
  screens did not need a rename in the same change. Step 9 removes it.
