import { useQuery } from '@tanstack/react-query';
import { AlertOctagon, ArrowRight, Clock, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { prescriptionsApi } from '../../api/endpoints';
import type { PrescriptionDetail, PrescriptionStatus } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { Badge, PrescriptionStatusBadge } from '../../components/ui/StatusBadge';
import { plural } from '../../lib/labels';

const ACTIVE_COLUMNS: Array<{ status: PrescriptionStatus; title: string; subtitle: string }> = [
  { status: 'SUBMITTED', title: 'Submitted', subtitle: 'Awaiting safety verification' },
  { status: 'VERIFIED', title: 'Verified', subtitle: 'Stock reserved (FEFO)' },
  { status: 'PREPARING', title: 'Preparing', subtitle: 'Compounding / labeling' },
  { status: 'READY', title: 'Ready for pickup', subtitle: 'Awaiting dispense' },
];

const ARCHIVE_STATUSES: PrescriptionStatus[] = ['DISPENSED', 'REJECTED', 'CANCELLED', 'EXPIRED'];

function QueueCard({ rx }: { rx: PrescriptionDetail }) {
  const hasControlled = rx.items.some((item) => item.isControlled);
  const elapsedMin = Math.max(
    0,
    Math.round((Date.now() - new Date(rx.submittedAt).getTime()) / 60_000),
  );
  const targetMin = rx.serviceTime?.targetMinutes ?? (rx.isCompounded ? 60 : 30);

  return (
    <Link
      to={`/pharmacist/prescriptions/${rx.id}`}
      className="block rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-colors hover:border-teal-500 dark:border-[#1E2E2E] dark:bg-[#0D1414] dark:hover:border-teal-500"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
          {rx.prescriptionNumber}
        </span>
        <PrescriptionStatusBadge status={rx.status} />
      </div>

      <p className="mt-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
        {rx.patientName || 'Patient'}
      </p>
      {rx.patientMrn ? (
        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{rx.patientMrn}</p>
      ) : null}

      <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
        {plural(rx.items.length, 'item')}.{' '}
        {rx.items.map((i) => i.drugName || 'Drug').join(', ')}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {rx.isCompounded ? <Badge label="Compounded" variant="amber" /> : null}
        {hasControlled ? <Badge label="Controlled" variant="rose" /> : null}
        {rx.status !== 'DISPENSED' ? (
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <Clock className="h-3 w-3" />
            {elapsedMin}m / {targetMin}m
          </span>
        ) : null}
      </div>
    </Link>
  );
}

export function PharmacistQueuePage() {
  const [viewMode, setViewMode] = useState<'active' | 'history'>('active');

  const queueQuery = useQuery({
    queryKey: ['pharmacist', 'queue'],
    queryFn: () => prescriptionsApi.list({ limit: 100 }),
    refetchInterval: 15_000,
  });

  const allPrescriptions = queueQuery.data?.items ?? [];
  const needsAttention = allPrescriptions.filter((rx) => rx.status === 'NEEDS_ATTENTION');
  const historyItems = allPrescriptions.filter((rx) => ARCHIVE_STATUSES.includes(rx.status));

  return (
    <AppShell
      title="Prescription queue"
      subtitle="Prescriptions waiting in your depot, most urgent first"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <button
              type="button"
              onClick={() => setViewMode('active')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'active'
                  ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Active board ({allPrescriptions.length - historyItems.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('history')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'history'
                  ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Completed and closed ({historyItems.length})
            </button>
          </div>
        </div>

        {queueQuery.isLoading ? (
          <LoadingState label="Loading pharmacy queue..." />
        ) : queueQuery.isError ? (
          <ErrorAlert error={queueQuery.error} onRetry={() => void queueQuery.refetch()} />
        ) : (
          <>
            {needsAttention.length > 0 ? (
              <section
                aria-label="Prescriptions needing immediate pharmacist attention"
                className="rounded-2xl border border-rose-300 bg-rose-50/90 p-4 dark:border-rose-900/70 dark:bg-rose-950/30"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-rose-900 dark:text-rose-200">
                    <AlertOctagon className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                    <h2 className="text-sm font-semibold">
                      Needs immediate attention ({needsAttention.length})
                    </h2>
                  </div>
                  <span className="text-xs text-rose-800 dark:text-rose-300">
                    Cold-chain quarantine or stock interruption detected. Review and re-verify.
                  </span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {needsAttention.map((rx) => (
                    <QueueCard key={rx.id} rx={rx} />
                  ))}
                </div>
              </section>
            ) : null}

            {viewMode === 'active' ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {ACTIVE_COLUMNS.map((col) => {
                  const columnItems = allPrescriptions.filter((rx) => rx.status === col.status);
                  return (
                    <section
                      key={col.status}
                      className="flex flex-col rounded-2xl border border-slate-200 bg-white/80 p-3.5 dark:border-[#1E2E2E] dark:bg-[#131D1D]"
                    >
                      <header className="flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-[#1E2E2E]">
                        <div>
                          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                            {col.title}
                          </h2>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {col.subtitle}
                          </p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {columnItems.length}
                        </span>
                      </header>

                      <div className="mt-3 space-y-2.5">
                        {columnItems.length === 0 ? (
                          <p className="py-6 text-center text-xs text-slate-400">Queue empty</p>
                        ) : (
                          columnItems.map((rx) => <QueueCard key={rx.id} rx={rx} />)
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : historyItems.length === 0 ? (
              <EmptyState
                title="No closed prescriptions yet"
                description="Dispensed, rejected, cancelled, and expired prescriptions will appear here."
              />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-[#1E2E2E] dark:bg-[#0D1414] dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3 font-medium">Prescription</th>
                        <th className="px-4 py-3 font-medium">Patient</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Waiting time</th>
                        <th className="px-4 py-3 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#1E2E2E]">
                      {historyItems.map((rx) => (
                        <tr key={rx.id} className="hover:bg-slate-50/70 dark:hover:bg-[#1A2828]/50">
                          <td className="px-4 py-3 font-mono text-xs font-semibold">
                            {rx.prescriptionNumber}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium">{rx.patientName || 'Patient'}</p>
                            <p className="font-mono text-xs text-slate-500">{rx.patientMrn}</p>
                          </td>
                          <td className="px-4 py-3">
                            <PrescriptionStatusBadge status={rx.status} />
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                            {rx.serviceTime?.waitingMinutes !== null &&
                            rx.serviceTime?.waitingMinutes !== undefined ? (
                              <span className="inline-flex items-center gap-1">
                                {rx.serviceTime.waitingMinutes}m / {rx.serviceTime.targetMinutes}m
                                {!rx.serviceTime.withinTarget ? (
                                  <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                                ) : null}
                              </span>
                            ) : (
                              'Not available'
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              to={`/pharmacist/prescriptions/${rx.id}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
                            >
                              Inspect <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
