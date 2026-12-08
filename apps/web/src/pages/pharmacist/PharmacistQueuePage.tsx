import { useQuery } from '@tanstack/react-query';
import { CircleAlert, ShieldAlert, ThermometerSnowflake } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { prescriptionsApi } from '../../api/endpoints';
import type { PrescriptionDetail, PrescriptionStatus } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { SlaIndicator } from '../../components/ui/SlaIndicator';
import { StageEmpty, StageHeader } from '../../components/ui/StageHeader';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { AttentionBadge, StatusBadge } from '../../components/ui/StatusBadge';
import { PRESCRIPTION_STATUS, PRESCRIPTION_STAGES, plural } from '../../lib/labels';
import { formatClock } from '../../lib/format';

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
    // The item summary does not carry cold-chain handling. The filter stays in
    // the row model so the queue can show it the day the API adds the field,
    // and until then the row never claims a cold-chain flag it cannot see.
    hasColdChain: false,
  };
}

function QueueRowView({ row }: { row: QueueRow }) {
  const { rx } = row;
  const drugSummary = rx.items.map((item) => item.drugName || 'Medication').join(', ');

  return (
    <li
      className={[
        'border-b border-border last:border-b-0',
        row.overTarget ? 'border-l-[3px] border-l-danger' : 'border-l-[3px] border-l-transparent',
      ].join(' ')}
    >
      <Link
        to={`/pharmacist/prescriptions/${rx.id}`}
        className="flex min-h-[56px] flex-wrap items-center gap-x-4 gap-y-1 px-3 py-3 hover:bg-surface-subtle"
      >
        <span className="flex w-full min-w-0 items-center justify-between gap-3 sm:w-auto sm:flex-1">
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-body font-semibold text-primary">
                {rx.prescriptionNumber}
              </span>
              {rx.status === 'NEEDS_ATTENTION' ? (
                <StatusBadge family="danger">Needs attention</StatusBadge>
              ) : null}
            </span>
            <span className="mt-1 block truncate text-body text-primary">
              {rx.patientName || 'Outpatient'}
              {rx.patientMrn ? (
                <span className="ml-2 font-mono text-caption text-tertiary">{rx.patientMrn}</span>
              ) : null}
            </span>
            <span className="mt-1 block truncate text-caption text-secondary">
              {plural(rx.items.length, 'drug')}. {drugSummary}
              {rx.isCompounded ? '. Compounded (racikan)' : ''}
            </span>
          </span>
        </span>

        <span className="flex shrink-0 flex-wrap items-center gap-2">
          {row.hasControlled ? <AttentionBadge label="Controlled" severity="warn" /> : null}
          {row.hasColdChain ? <AttentionBadge label="Cold chain" severity="warn" /> : null}
          {row.overTarget ? <AttentionBadge label="Over target" severity="danger" /> : null}
        </span>

        <span className="flex shrink-0 items-center gap-3">
          <SlaIndicator
            elapsedMinutes={row.elapsedMinutes}
            targetMinutes={row.targetMinutes}
            className="text-caption"
          />
          <span className="text-caption font-medium text-accent">{STAGE_ACTION[rx.status]}</span>
        </span>
      </Link>
    </li>
  );
}

export function PharmacistQueuePage() {
  const [risk, setRisk] = useState<RiskFilter>('');

  const queueQuery = useQuery({
    queryKey: ['pharmacist', 'queue'],
    queryFn: () => prescriptionsApi.list({ limit: 100 }),
    refetchInterval: 15_000,
  });

  const all = (queueQuery.data?.items ?? []).map(buildRow);
  const active = all.filter((row) => row.rx.status !== 'DISPENSED' && row.rx.status !== 'CANCELLED');
  const attention = active.filter((row) => row.rx.status === 'NEEDS_ATTENTION');
  const overTarget = active.filter((row) => row.overTarget);
  const controlled = active.filter((row) => row.hasControlled);
  const coldChain = active.filter((row) => row.hasColdChain);

  const visibleBase = attention.length > 0 ? active.filter((row) => row.rx.status !== 'NEEDS_ATTENTION') : active;

  const matchesRisk = (row: QueueRow): boolean => {
    switch (risk) {
      case 'attention':
        return row.rx.status === 'NEEDS_ATTENTION';
      case 'over':
        return row.overTarget;
      case 'controlled':
        return row.hasControlled;
      case 'cold':
        return row.hasColdChain;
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

  const lastUpdated = formatClock(new Date());

  return (
    <AppShell
      title="Prescription queue"
      subtitle="Prescriptions in this depot, the most urgent first"
      updatedAt={lastUpdated}
    >
      <div className="space-y-4">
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
          <FilterChip
            label="Cold chain"
            count={coldChain.length}
            selected={risk === 'cold'}
            onClick={() => setRisk(risk === 'cold' ? '' : 'cold')}
          />
        </FilterChipRow>

        {queueQuery.isLoading ? (
          <LoadingState label="Loading the prescription queue" />
        ) : queueQuery.isError ? (
          <ErrorAlert error={queueQuery.error} onRetry={() => void queueQuery.refetch()} />
        ) : active.length === 0 ? (
          <EmptyState
            title="No prescriptions waiting"
            description="New prescriptions appear here as doctors submit them."
          />
        ) : (
          <div className="space-y-6">
            {attention.length > 0 && (risk === '' || risk === 'attention') ? (
              <section aria-labelledby="attention-heading">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-danger bg-danger-subtle px-3 py-2 text-danger">
                  <h2 id="attention-heading" className="flex items-center gap-2 text-subsection-title">
                    <CircleAlert aria-hidden="true" className="h-4 w-4" />
                    {plural(attention.length, 'prescription')} need attention
                  </h2>
                  <p className="text-caption">
                    Cold-chain quarantine or a stock interruption. Review, then re-verify.
                  </p>
                </div>
                <ul className="mt-2 overflow-hidden rounded-panel border border-border bg-surface-panel">
                  {attention.filter(matchesRisk).map((row) => (
                    <QueueRowView key={row.rx.id} row={row} />
                  ))}
                </ul>
              </section>
            ) : null}

            <div className="overflow-hidden rounded-panel border border-border bg-surface-panel">
              {PRESCRIPTION_STAGES.map((status) => {
                const rows = stage(status);
                const total = visibleBase.filter((row) => row.rx.status === status).length;
                return (
                  <section key={status} aria-labelledby={`stage-${status}`}>
                    <StageHeader
                      title={PRESCRIPTION_STATUS[status].label}
                      count={rows.length}
                      id={`stage-${status}`}
                    />
                    {rows.length === 0 ? (
                      <StageEmpty>
                        {total > 0
                          ? `No ${PRESCRIPTION_STATUS[status].label.toLowerCase()} prescriptions match this filter.`
                          : `Nothing is ${PRESCRIPTION_STATUS[status].label.toLowerCase()} right now.`}
                      </StageEmpty>
                    ) : (
                      <ul>
                        {rows.map((row) => (
                          <QueueRowView key={row.rx.id} row={row} />
                        ))}
                      </ul>
                    )}
                    {risk !== '' && total > 0 && rows.length === 0 ? (
                      <div className="px-3 pb-2">
                        <Button level="tertiary" onClick={() => setRisk('')}>
                          Clear the filter
                        </Button>
                      </div>
                    ) : null}
                  </section>
                );
              })}
            </div>

            <p className="flex items-center gap-2 text-caption text-tertiary">
              <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" />
              Allergy and interaction checks run when you open a prescription.
              <ThermometerSnowflake aria-hidden="true" className="ml-2 h-3.5 w-3.5" />
              Cold chain affects stock, not the patient record.
            </p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
