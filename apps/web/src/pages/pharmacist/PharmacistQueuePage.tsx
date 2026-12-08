import { useQuery } from '@tanstack/react-query';
import {
  CircleAlert,
  Command,
  ThermometerSnowflake,
  ShieldAlert,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { prescriptionsApi } from '../../api/endpoints';
import type { PrescriptionDetail, PrescriptionStatus } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { DepotPulse } from '../../components/ui/DepotPulse';
import { Drawer } from '../../components/ui/Drawer';
import { SlaMeter } from '../../components/ui/SlaMeter';
import { StageEmpty, StageHeader } from '../../components/ui/StageHeader';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { AttentionBadge } from '../../components/ui/StatusBadge';
import { PRESCRIPTION_STATUS, PRESCRIPTION_STAGES, plural } from '../../lib/labels';
import { formatClock } from '../../lib/format';
import { useDepotStatus } from '../../lib/use-depot-status';
import { useKeyboardShortcut } from '../../lib/use-keyboard-shortcut';
import { useRowChangeHighlight } from '../../lib/motion';
import { PrescriptionDetailPanel } from './PrescriptionDetailPanel';
import { ShortcutHelp } from './ShortcutHelp';

type RiskFilter = '' | 'attention' | 'over' | 'controlled' | 'cold';

interface QueueRow {
  rx: PrescriptionDetail;
  elapsedMinutes: number;
  targetMinutes: number;
  overTarget: boolean;
  nearTarget: boolean;
  hasControlled: boolean;
  hasColdChain: boolean;
}

/** The next action a pharmacist takes on a prescription in this stage. */
const STAGE_ACTION: Record<PrescriptionStatus, string> = {
  SUBMITTED: 'Verify',
  VERIFIED: 'Start preparing',
  PREPARING: 'Mark ready',
  READY: 'Dispense',
  DISPENSED: 'Dispensed',
  NEEDS_ATTENTION: 'Re-verify',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

function buildRow(rx: PrescriptionDetail): QueueRow {
  const elapsedMinutes = Math.max(
    0,
    Math.round((Date.now() - new Date(rx.submittedAt).getTime()) / 60_000),
  );
  const targetMinutes = rx.serviceTime?.targetMinutes ?? (rx.isCompounded ? 60 : 30);
  return {
    rx,
    elapsedMinutes,
    targetMinutes,
    overTarget: elapsedMinutes > targetMinutes,
    nearTarget: elapsedMinutes >= targetMinutes * 0.8 && elapsedMinutes <= targetMinutes,
    hasControlled: rx.items.some((item) => item.isControlled),
    // The item summary does not carry cold-chain handling. The row never claims
    // a cold-chain flag it cannot see; the field is ready for when the API adds it.
    hasColdChain: false,
  };
}

function QueueRowView({
  row,
  selected,
  onSelect,
  rowRef,
}: {
  row: QueueRow;
  selected: boolean;
  onSelect: () => void;
  rowRef?: (el: HTMLDivElement | null) => void;
}) {
  const { rx } = row;
  const changed = useRowChangeHighlight(rx.status);
  const drugSummary = rx.items.map((item) => item.drugName || 'Medication').join(', ');
  const action = STAGE_ACTION[rx.status];
  const isBlocked = rx.status === 'NEEDS_ATTENTION';

  return (
    <li>
      {/*
        The row is the control, not a div with a click handler: it takes a tab
        stop, answers Enter and Space, and names what it opens for a reader.
      */}
      <div
        ref={rowRef}
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        aria-label={`${rx.prescriptionNumber}, ${rx.patientName || 'outpatient'}, ${PRESCRIPTION_STATUS[rx.status].label}. ${action}.`}
        data-row-id={rx.id}
        onClick={onSelect}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onSelect();
          }
        }}
        className={[
          'relative cursor-pointer border-b border-border px-3 py-3 outline-offset-[-2px] transition-colors duration-fast ease-out-token',
          selected ? 'bg-action-subtle' : 'hover:bg-surface-subtle',
          changed ? 'row-changed' : '',
        ].join(' ')}
      >
        {/*
          Urgency has a shape. An over-target row carries a solid 3 px danger
          edge; a needs-attention row carries the same edge hatched, so the two
          risk kinds stay distinct without colour and without a second badge.
        */}
        {row.overTarget ? (
          <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-danger" />
        ) : isBlocked ? (
          <span aria-hidden="true" className="hatch-danger absolute inset-y-0 left-0 w-[3px]" />
        ) : selected ? (
          <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-action" />
        ) : null}

        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pl-1">
          <span className="font-mono text-caption font-semibold text-primary">{rx.prescriptionNumber}</span>
          <span className="text-caption text-tertiary">{action}</span>
        </div>
        <p className="mt-0.5 truncate pl-1 text-body text-primary" title={rx.patientName ?? undefined}>
          {rx.patientName || 'Outpatient'}
        </p>
        <p className="truncate pl-1 font-mono text-caption text-tertiary">
          {rx.patientMrn ?? 'MRN not recorded'}
        </p>

        <p className="mt-1 truncate pl-1 text-caption text-secondary">
          {plural(rx.items.length, 'drug')}. {drugSummary}
        </p>

        {row.hasControlled || rx.status === 'NEEDS_ATTENTION' ? (
          <div className="mt-1.5 flex flex-wrap gap-1 pl-1">
            {row.hasControlled ? <AttentionBadge label="Controlled" severity="warn" /> : null}
            {rx.status === 'NEEDS_ATTENTION' ? (
              <AttentionBadge label="Needs attention" severity="danger" />
            ) : null}
          </div>
        ) : null}

        <div className="mt-2 pl-1">
          <SlaMeter elapsedMinutes={row.elapsedMinutes} targetMinutes={row.targetMinutes} />
        </div>
      </div>
    </li>
  );
}

export function PharmacistQueuePage() {
  const [risk, setRisk] = useState<RiskFilter>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());

  const depot = useDepotStatus(true);

  const queueQuery = useQuery({
    queryKey: ['pharmacist', 'queue'],
    queryFn: () => prescriptionsApi.list({ limit: 100 }),
    refetchInterval: 15_000,
  });

  const all = useMemo(() => (queueQuery.data?.items ?? []).map(buildRow), [queueQuery.data]);
  const active = all.filter((row) => row.rx.status !== 'DISPENSED' && row.rx.status !== 'CANCELLED');
  const attention = active.filter((row) => row.rx.status === 'NEEDS_ATTENTION');
  const overTarget = active.filter((row) => row.overTarget);
  const controlled = active.filter((row) => row.hasControlled);

  const matchesRisk = (row: QueueRow): boolean => {
    switch (risk) {
      case 'attention':
        return row.rx.status === 'NEEDS_ATTENTION';
      case 'over':
        return row.overTarget;
      case 'controlled':
        return row.hasControlled;
      default:
        return true;
    }
  };

  const stage = (status: PrescriptionStatus) =>
    active
      .filter((row) => row.rx.status === status && matchesRisk(row))
      .sort((a, b) => {
        if (a.overTarget !== b.overTarget) return a.overTarget ? -1 : 1;
        return b.elapsedMinutes - a.elapsedMinutes;
      });

  // One flat order for keyboard movement, then the grouped render reads from it.
  const orderedRows = useMemo(
    () => PRESCRIPTION_STAGES.flatMap((status) => (risk === 'attention' ? [] : stage(status))).concat(
      risk === 'attention' || risk === '' ? attention : [],
    ),
    // stage() closes over `risk` and `active`; both are in the dependency list below.
    [risk, all], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const selectedRow = active.find((row) => row.rx.id === selectedId) ?? null;
  const selectedIndex = orderedRows.findIndex((row) => row.rx.id === selectedId);

  const moveSelection = (delta: number) => {
    if (orderedRows.length === 0) return;
    const nextIndex =
      selectedIndex === -1
        ? 0
        : Math.min(orderedRows.length - 1, Math.max(0, selectedIndex + delta));
    const nextRow = orderedRows[nextIndex];
    if (!nextRow) return;
    setSelectedId(nextRow.rx.id);
    setDrawerOpen(false);
    requestAnimationFrame(() => {
      rowRefs.current.get(nextRow.rx.id)?.scrollIntoView({ block: 'nearest' });
    });
  };

  // Keyboard: J and K or the arrow keys move, Enter and V open the detail on
  // narrow screens where it is a drawer, ? explains. On a wide screen the
  // detail is already beside the list, so opening the drawer there would only
  // cover it.
  const openDetail = () => {
    if (!selectedRow) return;
    const wide = typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1280px)').matches
      : false;
    if (!wide) setDrawerOpen(true);
  };

  useKeyboardShortcut('j', () => moveSelection(1));
  useKeyboardShortcut('k', () => moveSelection(-1));
  useKeyboardShortcut('ArrowDown', () => moveSelection(1));
  useKeyboardShortcut('ArrowUp', () => moveSelection(-1));
  useKeyboardShortcut('Enter', openDetail);
  useKeyboardShortcut('v', openDetail);
  useKeyboardShortcut('?', () => setHelpOpen((value) => !value));

  const lastUpdated = formatClock(new Date());

  const pulse =
    depot.items.length > 0 ? (
      <DepotPulse items={depot.items} />
    ) : (
      <span className="hidden items-center gap-1.5 text-caption text-secondary xl:inline-flex">
        <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />
        Depot calm
      </span>
    );

  const list = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="sticky top-0 z-10 border-b border-border bg-surface-panel px-3 py-2">
        <FilterChipRow label="Filter prescriptions">
          <FilterChip
            label="Needs attention"
            count={attention.length}
            dot={attention.length > 0 ? 'danger' : undefined}
            selected={risk === 'attention'}
            onClick={() => setRisk(risk === 'attention' ? '' : 'attention')}
          />
          <FilterChip
            label="Over target"
            count={overTarget.length}
            dot={overTarget.length > 0 ? 'warn' : undefined}
            selected={risk === 'over'}
            onClick={() => setRisk(risk === 'over' ? '' : 'over')}
          />
          <FilterChip
            label="Controlled"
            count={controlled.length}
            selected={risk === 'controlled'}
            onClick={() => setRisk(risk === 'controlled' ? '' : 'controlled')}
          />
        </FilterChipRow>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-caption text-tertiary">
            <span className="h-1.5 w-1.5 rounded-full bg-ice live-pulse" aria-hidden="true" />
            Updated {lastUpdated}
          </span>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex items-center gap-1 rounded-control px-1.5 py-0.5 text-caption text-tertiary hover:bg-surface-subtle hover:text-primary"
          >
            <Command aria-hidden="true" className="h-3 w-3" />
            Shortcuts
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {queueQuery.isLoading ? (
          <div className="p-3">
            <LoadingState label="Loading the prescription queue" />
          </div>
        ) : queueQuery.isError ? (
          <div className="p-3">
            <ErrorAlert error={queueQuery.error} onRetry={() => void queueQuery.refetch()} />
          </div>
        ) : active.length === 0 ? (
          <div className="p-3">
            <EmptyState
              title="No prescriptions waiting"
              description="New prescriptions appear here as doctors submit them."
              illustration="clipboard"
            />
          </div>
        ) : (
          <>
            {attention.length > 0 && (risk === '' || risk === 'attention') ? (
              <section aria-labelledby="attention-heading">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-danger bg-danger-subtle px-3 py-2 text-danger">
                  <h2 id="attention-heading" className="flex items-center gap-2 text-subsection-title">
                    <CircleAlert aria-hidden="true" className="h-4 w-4" />
                    {plural(attention.length, 'prescription')} need attention
                  </h2>
                  <p className="text-caption">Quarantine or a stock interruption. Review, then re-verify.</p>
                </div>
                <ul>
                  {attention.filter(matchesRisk).map((row) => (
                    <QueueRowView
                      key={row.rx.id}
                      row={row}
                      selected={row.rx.id === selectedId}
                      onSelect={() => setSelectedId(row.rx.id)}
                      rowRef={(el) => {
                        if (el) rowRefs.current.set(row.rx.id, el);
                        else rowRefs.current.delete(row.rx.id);
                      }}
                    />
                  ))}
                </ul>
              </section>
            ) : null}

            {PRESCRIPTION_STAGES.map((status) => {
              const rows = stage(status);
              return (
                <section key={status} aria-labelledby={`stage-${status}`}>
                  <StageHeader title={PRESCRIPTION_STATUS[status].label} count={rows.length} id={`stage-${status}`} />
                  {rows.length === 0 ? (
                    <StageEmpty>
                      {risk !== ''
                        ? 'No prescriptions in this stage match the filter.'
                        : `Nothing is ${PRESCRIPTION_STATUS[status].label.toLowerCase()} right now.`}
                    </StageEmpty>
                  ) : (
                    <ul>
                      {rows.map((row) => (
                        <QueueRowView
                          key={row.rx.id}
                          row={row}
                          selected={row.rx.id === selectedId}
                          onSelect={() => setSelectedId(row.rx.id)}
                          rowRef={(el) => {
                            if (el) rowRefs.current.set(row.rx.id, el);
                            else rowRefs.current.delete(row.rx.id);
                          }}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}

            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-3 text-caption text-tertiary">
              <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" />
              Allergy and interaction checks run when you open a prescription.
              <ThermometerSnowflake aria-hidden="true" className="h-3.5 w-3.5" />
              Cold chain affects stock, not the patient record.
            </p>
          </>
        )}
      </div>
    </div>
  );

  const detail = selectedId ? (
    <PrescriptionDetailPanel
      key={selectedId}
      prescriptionId={selectedId}
      onClose={() => setSelectedId(null)}
      onChanged={() => void queueQuery.refetch()}
    />
  ) : (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 py-16 text-center">
      <EmptyState
        title="Choose a prescription"
        description="Select a row to review safety, stock, and the next action. Press J and K to move."
        illustration="clipboard"
        className="border-0 bg-transparent px-0 py-0 shadow-none"
      />
    </div>
  );

  return (
    <AppShell
      title="Prescription queue"
      subtitle="This depot, the most urgent first"
      wide
      pulse={pulse}
    >
      {/*
        One list in the DOM, not two. The column widths only apply at xl; below
        that the same list sits full width and the detail moves into a drawer,
        so a screen reader and the Tab order meet each row once.
      */}
      <div className="grid min-h-[calc(100vh-9rem)] grid-cols-1 gap-4 xl:grid-cols-[minmax(340px,400px)_minmax(0,1fr)]">
        <div className="panel-surface min-h-0 overflow-hidden">{list}</div>
        <div className="hidden panel-surface min-h-0 overflow-hidden xl:block">{detail}</div>
      </div>

      <Drawer
        open={drawerOpen && Boolean(selectedId)}
        title={selectedRow ? `Prescription ${selectedRow.rx.prescriptionNumber}` : 'Prescription'}
        onClose={() => setDrawerOpen(false)}
      >
        {selectedId ? (
          <PrescriptionDetailPanel
            key={selectedId}
            prescriptionId={selectedId}
            embedded
            onClose={() => setDrawerOpen(false)}
            onChanged={() => void queueQuery.refetch()}
          />
        ) : null}
      </Drawer>

      <ShortcutHelp open={helpOpen} onClose={() => setHelpOpen(false)} />

      {selectedRow ? (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full border border-border bg-surface-panel px-4 py-2 text-caption font-medium text-primary shadow-overlay xl:hidden"
        >
          Open {selectedRow.rx.prescriptionNumber}
        </button>
      ) : null}
    </AppShell>
  );
}
