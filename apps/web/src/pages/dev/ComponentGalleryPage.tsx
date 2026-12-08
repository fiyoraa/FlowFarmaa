import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ChartFrame } from '../../components/ui/ChartFrame';
import { CommandPalette } from '../../components/ui/CommandPalette';
import { DepotPulse } from '../../components/ui/DepotPulse';
import { Dialog } from '../../components/ui/Dialog';
import { Drawer } from '../../components/ui/Drawer';
import { EmptyState } from '../../components/ui/EmptyState';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { FormField, Select, TextArea, TextInput } from '../../components/ui/FormField';
import { InlineBanner } from '../../components/ui/InlineBanner';
import { LiveDot } from '../../components/ui/LiveDot';
import { PrescriptionTimeline } from '../../components/ui/PrescriptionTimeline';
import { Skeleton } from '../../components/ui/Skeleton';
import { SlaMeter } from '../../components/ui/SlaMeter';
import { Sparkline } from '../../components/ui/Sparkline';
import { StageEmpty, StageHeader } from '../../components/ui/StageHeader';
import { AttentionBadge, SeverityBadge, StatusBadge } from '../../components/ui/StatusBadge';
import { ErrorAlert, LoadingState, SuccessBanner } from '../../components/ui/StateFeedback';
import { ThermalStrip } from '../../components/ui/ThermalStrip';
import { useToast } from '../../components/ui/Toast';
import { useCountUp, usePrefersReducedMotion } from '../../lib/motion';

/**
 * The development-only component gallery.
 *
 * Every shared component, in each state, in both themes. It is loaded by a
 * static import in App.tsx, so it is included in the production bundle for the
 * GitHub Pages demo (where it doubles as a reviewer's tour) and costs nothing
 * at runtime until the route is opened.
 */
function Section({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`gallery-${title.replace(/\W+/g, '-').toLowerCase()}`} className="panel-surface p-4 sm:p-6">
      <h2
        id={`gallery-${title.replace(/\W+/g, '-').toLowerCase()}`}
        className="text-section-title text-primary"
      >
        {title}
      </h2>
      <p className="mt-1 text-caption text-secondary">{detail}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">{children}</div>
    </section>
  );
}

export function ComponentGalleryPage() {
  const { show } = useToast();
  const reduced = usePrefersReducedMotion();
  const figure = useCountUp(42);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [chip, setChip] = useState('over');

  return (
    <div className="min-h-screen bg-surface-page px-4 py-6 text-body text-primary sm:px-6">
      <header className="mx-auto max-w-5xl pb-4">
        <h1 className="font-condensed text-page-title text-primary">Component gallery</h1>
        <p className="mt-1 text-body text-secondary">
          Every shared component in each state. Toggle the theme in the app to check both palettes.
        </p>
        <p className="mt-1 text-caption text-tertiary">
          Reduced motion is {reduced ? 'on' : 'off'} in this browser. Rolling figure: {figure}.
        </p>
      </header>

      <div className="mx-auto grid max-w-5xl gap-4">
        <Section title="Button" detail="Primary, secondary, tertiary, destructive, loading, and disabled with a reason.">
          <Button level="primary" onClick={() => show({ message: 'Prescription verified', tone: 'ok' })}>
            Verify and reserve stock
          </Button>
          <Button level="secondary">Reject prescription</Button>
          <Button level="tertiary">Back to queue</Button>
          <Button level="destructive" onClick={() => setDialogOpen(true)}>
            Discard batch
          </Button>
          <Button level="primary" loading loadingLabel="Verifying and reserving">
            Verify and reserve stock
          </Button>
          <Button level="primary" disabled>
            Dispense medication
          </Button>
          <span className="text-caption text-warn">A second pharmacist must approve before dispensing.</span>
        </Section>

        <Section title="Status badge" detail="Four families, each with an icon and a label. Danger can carry a hatch edge.">
          <StatusBadge family="ok">Within range</StatusBadge>
          <StatusBadge family="warn">Expiring in 45 days</StatusBadge>
          <StatusBadge family="danger" hatch>
            Out of range
          </StatusBadge>
          <StatusBadge family="neutral">Dispensed</StatusBadge>
          <AttentionBadge label="Allergy" />
          <SeverityBadge severity="SEVERE" />
          <SeverityBadge severity="MODERATE" />
        </Section>

        <Section title="Filter chips" detail="A count that is also the filter. Pills, no status hue beyond the dot.">
          <FilterChipRow label="Filter prescriptions">
            <FilterChip label="Needs attention" count={1} dot="danger" selected={chip === 'attention'} onClick={() => setChip('attention')} />
            <FilterChip label="Over target" count={2} dot="warn" selected={chip === 'over'} onClick={() => setChip('over')} />
            <FilterChip label="Controlled" count={1} selected={chip === 'controlled'} onClick={() => setChip('controlled')} />
          </FilterChipRow>
        </Section>

        <Section title="SLA meter" detail="Fills toward the target tick. Amber near the limit, red past it, with the numbers in text.">
          <div className="w-full max-w-sm">
            <SlaMeter elapsedMinutes={24} targetMinutes={30} />
          </div>
          <div className="w-full max-w-sm">
            <SlaMeter elapsedMinutes={28} targetMinutes={30} />
          </div>
          <div className="w-full max-w-sm">
            <SlaMeter elapsedMinutes={72} targetMinutes={30} />
          </div>
        </Section>

        <Section title="Thermal strip" detail="Safe range labeled, hatched shoulders, and a marker that moves with the reading.">
          <div className="w-full max-w-md">
            <ThermalStrip value={4.8} min={2} max={8} scaleMin={0} scaleMax={14} label="FRIDGE-A1 is 4.8 degrees, safe range 2 to 8" />
          </div>
          <div className="w-full max-w-md">
            <ThermalStrip value={9.4} min={2} max={8} scaleMin={0} scaleMax={14} label="FRIDGE-A2 is 9.4 degrees, safe range 2 to 8" />
          </div>
        </Section>

        <Section title="Depot pulse" detail="Quiet at zero, intensity rising with count. Each item links to its screen.">
          <DepotPulse items={[]} />
          <DepotPulse
            items={[
              { count: 2, label: 'over target', to: '/pharmacist', severity: 'warn' },
              { count: 1, label: 'excursion', to: '/admin/cold-chain', severity: 'danger' },
            ]}
          />
          <LiveDot label="Live" />
        </Section>

        <Section title="Sparkline" detail="No axes, latest point marked.">
          <Sparkline values={[22, 20, 21, 24, 26, 25, 28]} label="Seven days of waiting time" />
          <Sparkline values={[1, 0, 2, 3, 3, 5]} tone="danger" label="Rising over-target count" />
        </Section>

        <Section title="Form fields" detail="Label above, helper only when needed, error announced.">
          <div className="w-full max-w-sm space-y-3">
            <FormField label="Batch number" required helper="Use the number printed on the carton.">
              {({ controlId, describedBy }) => (
                <TextInput id={controlId} aria-describedby={describedBy} defaultValue="INS-2026-A1" className="font-mono" />
              )}
            </FormField>
            <FormField label="Storage location">
              {({ controlId }) => (
                <Select id={controlId} defaultValue="fridge">
                  <option value="fridge">Refrigerator</option>
                  <option value="shelf">Shelf</option>
                </Select>
              )}
            </FormField>
            <FormField label="Reason" required error="Give a reason before discarding.">
              {({ controlId, describedBy }) => (
                <TextArea id={controlId} aria-describedby={describedBy} aria-invalid="true" rows={2} />
              )}
            </FormField>
          </div>
        </Section>

        <Section title="Banners and states" detail="Danger banner, success banner, error alert, and the loading skeleton.">
          <div className="w-full space-y-3">
            <InlineBanner family="danger" action={<Button level="secondary">Review</Button>}>
              Stock for FRIDGE-A2 is quarantined. Re-verify the prescription before dispensing.
            </InlineBanner>
            <SuccessBanner message="Pickup slot booked" onDismiss={() => undefined} />
            <ErrorAlert error={new Error('Failed to fetch')} onRetry={() => undefined} />
            <LoadingState label="Loading the prescription queue" />
          </div>
        </Section>

        <Section title="Stage headers" detail="The stage lives in the header, never as a badge on the row.">
          <div className="w-full overflow-hidden rounded-control border border-border">
            <StageHeader title="Submitted" count={1} sticky={false} />
            <StageEmpty>Nothing in preparation.</StageEmpty>
          </div>
        </Section>

        <Section title="Tracker" detail="Five stages, current stage stated in text. Vertical on a phone.">
          <div className="w-full">
            <PrescriptionTimeline
              status="READY"
              submittedAt="2026-12-08T09:00:00.000Z"
              verifiedAt="2026-12-08T09:06:00.000Z"
              preparingAt="2026-12-08T09:12:00.000Z"
              readyAt="2026-12-08T09:18:00.000Z"
            />
          </div>
        </Section>

        <Section title="Overlays" detail="Dialog, drawer, command palette, and toast. Escape closes each; focus returns.">
          <Button level="secondary" onClick={() => setDialogOpen(true)}>
            Open dialog
          </Button>
          <Button level="secondary" onClick={() => setDrawerOpen(true)}>
            Open drawer
          </Button>
          <Button level="secondary" onClick={() => setPaletteOpen(true)}>
            Open command palette
          </Button>
          <Button
            level="secondary"
            onClick={() => show({ message: 'Prescription verified', tone: 'ok', onUndo: () => undefined })}
          >
            Show toast with undo
          </Button>
          <Button
            level="secondary"
            onClick={() => show({ message: 'Could not save the batch. Check your connection and try again.', tone: 'danger' })}
          >
            Show error toast
          </Button>
        </Section>

        <Section title="Empty state" detail="One sentence, one action, a geometric spot illustration.">
          <EmptyState
            title="No prescriptions waiting"
            description="New prescriptions appear here as doctors submit them."
            illustration="clipboard"
          />
        </Section>

        <Section title="Chart frame" detail="Title, subtitle, plot, and a one-sentence text summary.">
          <ChartFrame
            title="Waiting time"
            subtitle="Last 14 days"
            summary="Waiting time stayed under target on 9 of 14 days."
          >
            <div className="flex h-full items-center justify-center rounded-control bg-surface-subtle text-caption text-tertiary">
              A chart plot renders here
            </div>
          </ChartFrame>
        </Section>

        <Section title="Skeleton" detail="Keeps the layout stable on first load.">
          <div className="w-full max-w-sm">
            <Skeleton count={3} className="h-5" />
          </div>
        </Section>
      </div>

      <Dialog
        open={dialogOpen}
        title="Discard batch INS-2026-A1"
        description="Discarding removes the 6 units left in this batch. This cannot be undone."
        onClose={() => setDialogOpen(false)}
        confirmLabel="Discard 6 units"
        confirmLevel="destructive"
        onConfirm={() => {
          setDialogOpen(false);
          show({ message: 'Batch discarded', tone: 'ok' });
        }}
      />
      <Drawer open={drawerOpen} title="Prescription RX-2026-0102" onClose={() => setDrawerOpen(false)}>
        <p className="text-body text-secondary">
          The pharmacist detail panel opens here on a narrow screen, instead of beside the list.
        </p>
      </Drawer>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        query={query}
        onQueryChange={setQuery}
        items={[
          { id: 'a', label: 'Analytics', hint: 'Admin', group: 'Pages', onRun: () => setPaletteOpen(false) },
          { id: 'b', label: 'Cold chain', hint: 'Admin', group: 'Pages', onRun: () => setPaletteOpen(false) },
          { id: 'c', label: 'Simulate fridge failure', hint: 'Demo', group: 'Actions', onRun: () => setPaletteOpen(false) },
        ]}
      />
    </div>
  );
}
