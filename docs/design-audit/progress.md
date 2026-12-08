# Design pass 2 progress

Specification: `DESIGN.md` version 2. Resume here if the session stops.

| Step | Scope | Status | Commit | Notes |
| --- | --- | --- | --- | --- |
| 1 | Foundations: tokens, fonts, helpers, enforcement | done | `50a0d15` | Tokens, Tailwind theme, condensed font, allowlist, contrast test |
| 2 | Shared components and dev gallery | done | `9c29e8d` | Section 8 components, motion utils, `/dev/components` gallery |
| 3 | Shell: ink sidebar, depot pulse, command palette | in_progress | | Sidebar collapsible and ink, palette wired, pulse hook |
| 4 | Pharmacist queue and verification | in_progress | | Split view, SLA meters, shortcuts, panel verification |
| 5 | Cold chain signature screen | todo | | |
| 6 | Analytics and seed data (10+ days waiting time) | todo | | |
| 7 | Inventory and stock ledger | todo | | |
| 8 | Patient, doctor, login | todo | | |
| 9 | Remaining pages | todo | | |
| 10 | Polish, docs, verification | todo | | |

Bundle baseline (pre-pass-2, `50a0d15`): 232.8 kB JS gzipped, 5.6 kB CSS gzipped.
After step 2: 243.3 kB JS gzipped, 7.2 kB CSS gzipped. Budget 292.8 kB.

## Deviations recorded so far

- The dev gallery is a lazy static import in the router, so it is part of the
  production bundle on GitHub Pages: it doubles as a reviewer tour. The cost is
  measured in the bundle delta above, not hidden.
- `useToast` returns a silent no-op outside `ToastProvider` rather than throwing,
  so a page can be mounted on its own in a test without a blank screen.
- The queue's detail panel is one component used both in the split view and on
  the `/pharmacist/prescriptions/:id` route, so there is one verification screen
  and not two.
