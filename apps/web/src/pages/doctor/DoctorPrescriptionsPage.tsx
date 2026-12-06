import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, FilePlus2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { prescriptionsApi } from '../../api/endpoints';
import type { PrescriptionDetail, PrescriptionStatus } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Modal } from '../../components/ui/Modal';
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  SuccessBanner,
} from '../../components/ui/StateFeedback';
import { Badge, PrescriptionStatusBadge } from '../../components/ui/StatusBadge';

const CANCELLABLE_STATUSES = new Set<PrescriptionStatus>([
  'SUBMITTED',
  'VERIFIED',
  'PREPARING',
  'READY',
  'NEEDS_ATTENTION',
]);

const STATUS_FILTERS: Array<{ value: '' | PrescriptionStatus; label: string }> = [
  { value: '', label: 'All' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'VERIFIED', label: 'Verified' },
  { value: 'PREPARING', label: 'Preparing' },
  { value: 'READY', label: 'Ready' },
  { value: 'NEEDS_ATTENTION', label: 'Needs attention' },
  { value: 'DISPENSED', label: 'Dispensed' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export function DoctorPrescriptionsPage() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navState = location.state as { createdNumber?: string } | null;

  const [statusFilter, setStatusFilter] = useState<'' | PrescriptionStatus>('');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PrescriptionDetail | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [bannerMessage, setBannerMessage] = useState<string | null>(
    navState?.createdNumber
      ? `E-prescription ${navState.createdNumber} was submitted to the pharmacy queue.`
      : null,
  );

  const prescriptionsQuery = useQuery({
    queryKey: ['doctor', 'prescriptions', statusFilter, page],
    queryFn: () =>
      prescriptionsApi.list({
        status: statusFilter || undefined,
        page,
        limit: 15,
      }),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      prescriptionsApi.cancel(id, { reason: reason.trim() || undefined }),
    onSuccess: (updated) => {
      setBannerMessage(`Prescription ${updated.prescriptionNumber} has been cancelled.`);
      setCancelTarget(null);
      setCancelReason('');
      void queryClient.invalidateQueries({ queryKey: ['doctor', 'prescriptions'] });
    },
  });

  const items = prescriptionsQuery.data?.items ?? [];
  const meta = prescriptionsQuery.data?.meta;

  return (
    <AppShell
      title="My E-Prescriptions"
      subtitle="Track submitted prescriptions and cancel active orders if therapy changes"
    >
      <div className="space-y-5">
        <SuccessBanner message={bannerMessage} onDismiss={() => setBannerMessage(null)} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
            {STATUS_FILTERS.map((opt) => {
              const active = statusFilter === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.value);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#1E2E2E] dark:bg-[#131D1D] dark:text-slate-300 dark:hover:bg-[#1A2828]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <Link
            to="/doctor/new"
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            <FilePlus2 className="h-4 w-4" />
            New prescription
          </Link>
        </div>

        {prescriptionsQuery.isLoading ? (
          <LoadingState label="Loading your prescriptions..." />
        ) : prescriptionsQuery.isError ? (
          <ErrorAlert
            error={prescriptionsQuery.error}
            onRetry={() => void prescriptionsQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="No prescriptions found"
            description="No e-prescriptions match the selected status filter."
            action={
              <Link
                to="/doctor/new"
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
              >
                <FilePlus2 className="h-4 w-4" />
                Create your first e-prescription
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {items.map((rx) => {
              const isExpanded = expandedId === rx.id;
              const canCancel = CANCELLABLE_STATUSES.has(rx.status);

              return (
                <article
                  key={rx.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                          {rx.prescriptionNumber}
                        </span>
                        <PrescriptionStatusBadge status={rx.status} />
                        {rx.isCompounded ? <Badge label="Compounded" variant="amber" /> : null}
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300">
                        Patient:{' '}
                        <span className="font-medium">{rx.patientName || 'Outpatient'}</span>
                        {rx.patientMrn ? (
                          <span className="ml-1.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                            ({rx.patientMrn})
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Submitted {new Date(rx.submittedAt).toLocaleString()} · {rx.items.length}{' '}
                        {rx.items.length === 1 ? 'medication' : 'medications'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {canCancel ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(rx);
                            setCancelReason('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/40"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : rx.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#243636] dark:text-slate-300 dark:hover:bg-[#1A2828]"
                      >
                        {isExpanded ? (
                          <>
                            Hide items <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            View items <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {rx.rejectionReason ? (
                    <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                      Rejection reason: {rx.rejectionReason}
                    </p>
                  ) : null}

                  {isExpanded ? (
                    <div className="mt-4 border-t border-slate-200 pt-3 dark:border-[#1E2E2E]">
                      {rx.clinicalNotes ? (
                        <p className="mb-3 text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-semibold">Clinical notes:</span> {rx.clinicalNotes}
                        </p>
                      ) : null}
                      <ul className="divide-y divide-slate-100 dark:divide-[#1E2E2E]">
                        {rx.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                          >
                            <div>
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {item.drugName || 'Medication'}{' '}
                                {item.drugStrength ? (
                                  <span className="text-xs text-slate-500">
                                    ({item.drugStrength})
                                  </span>
                                ) : null}
                                {item.isControlled ? (
                                  <span className="ml-2">
                                    <Badge label="Controlled" variant="amber" />
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                {item.dose} · {item.frequency} · {item.instructions}
                              </p>
                            </div>
                            <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                              Qty {item.quantity}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}

        {meta && meta.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-sm dark:border-[#1E2E2E]">
            <span className="text-slate-600 dark:text-slate-400">
              Page {meta.page} of {meta.totalPages} ({meta.total} total)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium disabled:opacity-40 dark:border-[#243636]"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium disabled:opacity-40 dark:border-[#243636]"
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <Modal
        open={Boolean(cancelTarget)}
        title={`Cancel ${cancelTarget?.prescriptionNumber ?? ''}?`}
        description="Cancelling releases any reserved stock back to pharmacy inventory."
        onClose={() => setCancelTarget(null)}
      >
        <div className="space-y-4">
          <ErrorAlert error={cancelMutation.error} />
          <div>
            <label
              htmlFor="cancel-rx-reason"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Reason for cancellation (optional)
            </label>
            <textarea
              id="cancel-rx-reason"
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Patient switched to alternative outpatient therapy"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-[#243636] dark:text-slate-300"
            >
              Keep prescription
            </button>
            <button
              type="button"
              disabled={cancelMutation.isPending}
              onClick={() => {
                if (cancelTarget) {
                  cancelMutation.mutate({ id: cancelTarget.id, reason: cancelReason });
                }
              }}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {cancelMutation.isPending ? 'Cancelling...' : 'Confirm cancellation'}
            </button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
