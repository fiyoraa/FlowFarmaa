import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, FilePlus2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { prescriptionsApi } from '../../api/endpoints';
import type { PrescriptionDetail, PrescriptionStatus } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { EmptyState, ErrorAlert, LoadingState, SuccessBanner } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { PRESCRIPTION_STATUS, plural } from '../../lib/labels';
import { formatRecordDate } from '../../lib/format';

const CANCELLABLE = new Set<PrescriptionStatus>([
  'SUBMITTED',
  'VERIFIED',
  'PREPARING',
  'READY',
  'NEEDS_ATTENTION',
]);

const FILTERS: Array<'' | PrescriptionStatus> = [
  '',
  'SUBMITTED',
  'VERIFIED',
  'PREPARING',
  'READY',
  'NEEDS_ATTENTION',
  'DISPENSED',
  'REJECTED',
  'CANCELLED',
];

function filterLabel(status: '' | PrescriptionStatus): string {
  return status === '' ? 'All' : PRESCRIPTION_STATUS[status].label;
}

export function DoctorPrescriptionsPage() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const createdNumber = (location.state as { createdNumber?: string } | null)?.createdNumber;

  const [statusFilter, setStatusFilter] = useState<'' | PrescriptionStatus>('');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PrescriptionDetail | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [confirmation, setConfirmation] = useState<string | null>(
    createdNumber ? `Prescription ${createdNumber} sent to the pharmacy.` : null,
  );

  const prescriptionsQuery = useQuery({
    queryKey: ['doctor', 'prescriptions', statusFilter, page],
    queryFn: () =>
      prescriptionsApi.list({ status: statusFilter || undefined, page, limit: 15 }),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      prescriptionsApi.cancel(id, { reason: reason.trim() || undefined }),
    onSuccess: (updated) => {
      setConfirmation(`Prescription ${updated.prescriptionNumber} cancelled.`);
      setCancelTarget(null);
      setCancelReason('');
      void queryClient.invalidateQueries({ queryKey: ['doctor', 'prescriptions'] });
    },
  });

  const items = prescriptionsQuery.data?.items ?? [];
  const meta = prescriptionsQuery.data?.meta;

  return (
    <AppShell
      title="My prescriptions"
      subtitle="What you have prescribed, where each one is, and cancellation when therapy changes"
      actions={
        <Button
          level="primary"
          icon={<FilePlus2 aria-hidden="true" className="h-4 w-4" />}
          onClick={() => undefined}
          className="hidden"
        >
          New prescription
        </Button>
      }
    >
      <div className="space-y-4">
        <SuccessBanner message={confirmation} onDismiss={() => setConfirmation(null)} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterChipRow label="Filter by status">
            {FILTERS.map((status) => (
              <FilterChip
                key={status || 'all'}
                label={filterLabel(status)}
                selected={statusFilter === status}
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
              />
            ))}
          </FilterChipRow>

          <Link
            to="/doctor/new"
            className="inline-flex h-9 items-center gap-2 rounded-control bg-action px-3 text-body font-medium text-action-contrast hover:bg-action-hover"
          >
            <FilePlus2 aria-hidden="true" className="h-4 w-4" />
            New prescription
          </Link>
        </div>

        {prescriptionsQuery.isLoading ? (
          <LoadingState label="Loading your prescriptions" />
        ) : prescriptionsQuery.isError ? (
          <ErrorAlert
            error={prescriptionsQuery.error}
            onRetry={() => void prescriptionsQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title={statusFilter ? `No prescriptions are ${filterLabel(statusFilter).toLowerCase()}` : 'No prescriptions yet'}
            description={
              statusFilter
                ? 'Choose another status, or write a new prescription.'
                : 'Prescriptions you write appear here with their progress in the pharmacy.'
            }
            action={
              <Link
                to="/doctor/new"
                className="inline-flex h-9 items-center gap-2 rounded-control bg-action px-3 text-body font-medium text-action-contrast hover:bg-action-hover"
              >
                <FilePlus2 aria-hidden="true" className="h-4 w-4" />
                Write a prescription
              </Link>
            }
          />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-panel border border-border">
            {items.map((rx) => {
              const expanded = expandedId === rx.id;
              return (
                <li key={rx.id} className="bg-surface-panel">
                  <div className="flex flex-wrap items-start justify-between gap-3 px-3 py-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-body font-semibold text-primary">
                          {rx.prescriptionNumber}
                        </span>
                        <StatusBadge family={PRESCRIPTION_STATUS[rx.status].family}>
                          {PRESCRIPTION_STATUS[rx.status].label}
                        </StatusBadge>
                        {rx.isCompounded ? (
                          <span className="text-caption text-tertiary">Compounded (racikan)</span>
                        ) : null}
                      </div>
                      <p className="text-body text-secondary">
                        {rx.patientName || 'Outpatient'}
                        {rx.patientMrn ? (
                          <span className="ml-2 font-mono text-caption">{rx.patientMrn}</span>
                        ) : null}
                      </p>
                      <p className="text-caption text-tertiary">
                        Submitted {formatRecordDate(rx.submittedAt)}.{' '}
                        {plural(rx.items.length, 'medication')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        level="secondary"
                        icon={
                          expanded ? (
                            <ChevronUp aria-hidden="true" className="h-4 w-4" />
                          ) : (
                            <ChevronDown aria-hidden="true" className="h-4 w-4" />
                          )
                        }
                        onClick={() => setExpandedId(expanded ? null : rx.id)}
                      >
                        {expanded ? 'Hide items' : 'View items'}
                      </Button>
                      {CANCELLABLE.has(rx.status) ? (
                        <Button
                          level="secondary"
                          onClick={() => {
                            setCancelTarget(rx);
                            setCancelReason('');
                          }}
                        >
                          Cancel prescription
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {rx.rejectionReason ? (
                    <p className="mx-3 mb-3 rounded-control border border-danger bg-danger-subtle p-3 text-caption text-danger">
                      The pharmacy rejected this prescription: {rx.rejectionReason}
                    </p>
                  ) : null}

                  {expanded ? (
                    <div className="border-t border-border px-3 py-3">
                      {rx.clinicalNotes ? (
                        <p className="mb-2 text-caption text-secondary">
                          <span className="font-medium text-primary">Clinical notes:</span>{' '}
                          {rx.clinicalNotes}
                        </p>
                      ) : null}
                      <ul className="divide-y divide-border">
                        {rx.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex flex-wrap items-baseline justify-between gap-2 py-2"
                          >
                            <div className="min-w-0">
                              <p className="text-body text-primary">
                                {item.drugName || 'Medication'}
                                {item.drugStrength ? (
                                  <span className="text-tertiary"> {item.drugStrength}</span>
                                ) : null}
                                {item.isControlled ? (
                                  <span className="ml-2">
                                    <StatusBadge family="warn">Controlled</StatusBadge>
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-caption text-secondary">
                                {item.dose}, {item.frequency}. {item.instructions}
                              </p>
                            </div>
                            <span className="shrink-0 tabular-nums text-caption text-secondary">
                              {plural(item.quantity, 'unit')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {meta && meta.totalPages > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <span className="text-caption text-secondary">
              Page {meta.page} of {meta.totalPages}, {plural(meta.total, 'prescription')}
            </span>
            <div className="flex gap-2">
              <Button
                level="secondary"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous page
              </Button>
              <Button
                level="secondary"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next page
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <Dialog
        open={Boolean(cancelTarget)}
        title={`Cancel prescription ${cancelTarget?.prescriptionNumber ?? ''}`}
        description="Cancelling releases any reserved stock back to the pharmacy. The prescription cannot be reopened."
        onClose={() => setCancelTarget(null)}
        confirmLabel="Cancel prescription"
        confirmLevel="destructive"
        confirmLoading={cancelMutation.isPending}
        onConfirm={() => {
          if (cancelTarget) {
            cancelMutation.mutate({ id: cancelTarget.id, reason: cancelReason });
          }
        }}
        cancelLabel="Keep prescription"
      >
        <ErrorAlert error={cancelMutation.error} />
        <label htmlFor="doctor-cancel-reason" className="block text-body font-medium text-primary">
          Reason for the pharmacy (optional)
        </label>
        <textarea
          id="doctor-cancel-reason"
          rows={3}
          value={cancelReason}
          onChange={(event) => setCancelReason(event.target.value)}
          placeholder="For example, the patient moved to an alternative therapy"
          className="mt-1 w-full rounded-control border border-border-strong bg-surface-panel px-3 py-2 text-body text-primary placeholder:text-tertiary"
        />
      </Dialog>
    </AppShell>
  );
}
