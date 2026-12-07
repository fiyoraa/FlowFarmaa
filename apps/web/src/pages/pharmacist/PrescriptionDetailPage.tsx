import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { inventoryApi, prescriptionsApi } from '../../api/endpoints';
import type { Batch } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Modal } from '../../components/ui/Modal';
import { ErrorAlert, LoadingState, SuccessBanner } from '../../components/ui/StateFeedback';
import { Badge, PrescriptionStatusBadge, SeverityBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';

interface ProjectedBatchAllocation {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  takeQuantity: number;
  availableQuantity: number;
}

function projectFefoAllocation(
  batches: Batch[],
  requestedQuantity: number,
  minShelfLifeDays: number = 30,
): { allocations: ProjectedBatchAllocation[]; shortfall: number } {
  const cutoff = new Date();
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() + minShelfLifeDays);

  const eligible = [...batches]
    .filter(
      (b) =>
        b.status === 'AVAILABLE' &&
        b.availableQuantity > 0 &&
        new Date(b.expiryDate).getTime() >= cutoff.getTime(),
    )
    .sort((a, b) => {
      const diff = new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });

  let remaining = requestedQuantity;
  const allocations: ProjectedBatchAllocation[] = [];

  for (const batch of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, batch.availableQuantity);
    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate.slice(0, 10),
      takeQuantity: take,
      availableQuantity: batch.availableQuantity,
    });
    remaining -= take;
  }

  return { allocations, shortfall: remaining };
}

export function PrescriptionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [overrideReason, setOverrideReason] = useState('');
  const [overrideValidationError, setOverrideValidationError] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const rxQuery = useQuery({
    queryKey: ['prescription', id],
    queryFn: () => prescriptionsApi.getById(id!),
    enabled: Boolean(id),
  });

  const rx = rxQuery.data;
  const needsVerification = rx?.status === 'SUBMITTED' || rx?.status === 'NEEDS_ATTENTION';

  const safetyQuery = useQuery({
    queryKey: ['prescription', id, 'safety-check'],
    queryFn: () => prescriptionsApi.getSafetyCheck(id!),
    enabled: Boolean(id) && Boolean(needsVerification),
  });

  const uniqueDrugIds = useMemo(
    () => (rx ? [...new Set(rx.items.map((item) => item.drugId))] : []),
    [rx],
  );

  const batchPreviewQueries = useQueries({
    queries: uniqueDrugIds.map((drugId) => ({
      queryKey: ['inventory', 'batches', 'fefo-preview', drugId],
      queryFn: () => inventoryApi.listBatches({ drugId, status: 'AVAILABLE', limit: 50 }),
      enabled: Boolean(needsVerification),
    })),
  });

  const batchesByDrugId = useMemo(() => {
    const map = new Map<string, Batch[]>();
    uniqueDrugIds.forEach((drugId, index) => {
      const items = batchPreviewQueries[index]?.data?.items ?? [];
      map.set(drugId, items);
    });
    return map;
  }, [uniqueDrugIds, batchPreviewQueries]);

  const refreshPrescription = () => {
    void queryClient.invalidateQueries({ queryKey: ['prescription', id] });
    void queryClient.invalidateQueries({ queryKey: ['pharmacist', 'queue'] });
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
  };

  const verifyMutation = useMutation({
    mutationFn: (reason?: string) =>
      prescriptionsApi.verify(id!, reason ? { overrideReason: reason } : {}),
    onSuccess: () => {
      setOverrideValidationError(null);
      setBannerMessage('Prescription verified and stock reserved using FEFO.');
      refreshPrescription();
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (reason: string) => prescriptionsApi.reject(id!, { reason }),
    onSuccess: () => {
      setRejectOpen(false);
      setRejectReason('');
      setBannerMessage('Prescription has been rejected.');
      refreshPrescription();
    },
  });

  const prepareMutation = useMutation({
    mutationFn: () => prescriptionsApi.prepare(id!),
    onSuccess: () => {
      setBannerMessage('Prescription moved to Preparing.');
      refreshPrescription();
    },
  });

  const readyMutation = useMutation({
    mutationFn: () => prescriptionsApi.ready(id!),
    onSuccess: () => {
      setBannerMessage('Prescription is now Ready for patient pickup booking.');
      refreshPrescription();
    },
  });

  const approveControlledMutation = useMutation({
    mutationFn: () => prescriptionsApi.approveControlled(id!),
    onSuccess: () => {
      setBannerMessage('Second-pharmacist controlled drug approval recorded.');
      refreshPrescription();
    },
  });

  const dispenseMutation = useMutation({
    mutationFn: () => prescriptionsApi.dispense(id!),
    onSuccess: () => {
      setBannerMessage('Medication dispensed and batch inventory deducted.');
      refreshPrescription();
    },
  });

  const activeActionError =
    verifyMutation.error ||
    rejectMutation.error ||
    prepareMutation.error ||
    readyMutation.error ||
    approveControlledMutation.error ||
    dispenseMutation.error;

  if (rxQuery.isLoading) {
    return (
      <AppShell title="Prescription Review">
        <LoadingState label="Loading prescription details..." />
      </AppShell>
    );
  }

  if (rxQuery.isError || !rx) {
    return (
      <AppShell title="Prescription Review">
        <ErrorAlert error={rxQuery.error} onRetry={() => void rxQuery.refetch()} />
      </AppShell>
    );
  }

  const safety = safetyQuery.data;
  const hasControlledItems = rx.items.some((item) => item.isControlled);
  const canDispenseControlled = !hasControlledItems || Boolean(rx.controlledApprovedById);
  const isSamePharmacistAsVerifier = Boolean(
    user && rx.verifiedById && user.id === rx.verifiedById,
  );

  const handleVerify = () => {
    setOverrideValidationError(null);
    if (safety?.requiresOverride && overrideReason.trim().length < 3) {
      setOverrideValidationError(
        'Allergy conflicts or MAJOR interactions require a documented override reason before verifying.',
      );
      return;
    }
    verifyMutation.mutate(overrideReason.trim() || undefined);
  };

  return (
    <AppShell
      title={`Prescription ${rx.prescriptionNumber}`}
      subtitle={rx.patientName ? `${rx.patientName}${rx.patientMrn ? `, ${rx.patientMrn}` : ''}` : 'Outpatient prescription'}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/pharmacist"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:underline dark:text-teal-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to queue board
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <PrescriptionStatusBadge status={rx.status} />
            {rx.isCompounded ? <Badge label="Compounded (60m SLA)" variant="amber" /> : null}
            {hasControlledItems ? <Badge label="Contains Controlled Drug" variant="rose" /> : null}
          </div>
        </div>

        <SuccessBanner message={bannerMessage} onDismiss={() => setBannerMessage(null)} />
        <ErrorAlert error={activeActionError} />

        {rx.status === 'NEEDS_ATTENTION' ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <p className="font-semibold">Prescription requires re-verification</p>
            <p className="mt-1">
              Stock from a quarantined refrigerator could not be re-allocated automatically. Review
              batch availability below and re-verify once replacement stock is available.
            </p>
          </div>
        ) : null}

        {/* Clinical Summary & Service Time */}
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Submitted</p>
            <p className="mt-1 text-sm font-medium">{new Date(rx.submittedAt).toLocaleString()}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Valid until</p>
            <p className="mt-1 text-sm font-medium">{new Date(rx.expiresAt).toLocaleString()}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Service-time SLA</p>
            <p className="mt-1 text-sm font-medium">
              {rx.serviceTime ? (
                <>
                  Target {rx.serviceTime.targetMinutes} min
                  {rx.serviceTime.waitingMinutes !== null
                    ? `. Completed in ${rx.serviceTime.waitingMinutes} min`
                    : '. In progress'}
                </>
              ) : (
                'Standard outpatient SLA'
              )}
            </p>
          </div>
        </section>

        {/* Safety Check & FEFO Allocation Preview (when SUBMITTED or NEEDS_ATTENTION) */}
        {needsVerification ? (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Safety verification and FEFO batch preview
              </h2>
            </div>

            {safetyQuery.isLoading ? (
              <LoadingState label="Running allergy, interaction, and FEFO stock checks..." />
            ) : safetyQuery.isError ? (
              <ErrorAlert error={safetyQuery.error} onRetry={() => void safetyQuery.refetch()} />
            ) : safety ? (
              <div className="space-y-4">
                {/* Allergy conflicts */}
                {safety.allergyConflicts.length > 0 ? (
                  <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 dark:border-rose-900/60 dark:bg-rose-950/40">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-rose-900 dark:text-rose-200">
                      <ShieldAlert className="h-4 w-4 text-rose-600" />
                      Allergy conflicts detected ({safety.allergyConflicts.length}). Override
                      required.
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-sm text-rose-900 dark:text-rose-200">
                      {safety.allergyConflicts.map((c, idx) => (
                        <li
                          key={`${c.drugId}-${idx}`}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <span className="font-semibold">{c.drugName}</span> conflicts with
                          recorded <span className="font-medium">{c.allergen}</span> allergy
                          <SeverityBadge severity={c.severity} />
                          {c.reactionNote ? (
                            <span className="text-xs">({c.reactionNote})</span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    No patient allergy conflicts detected.
                  </p>
                )}

                {/* Drug-drug interactions */}
                {safety.interactions.length > 0 ? (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Drug-drug interactions
                    </h3>
                    {safety.interactions.map((inter, idx) => {
                      const isMajor = inter.severity === 'MAJOR';
                      return (
                        <div
                          key={`${inter.drugAId}-${inter.drugBId}-${idx}`}
                          className={`rounded-xl border p-3.5 text-sm ${
                            isMajor
                              ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
                              : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span className="font-semibold">
                              {inter.drugAName} + {inter.drugBName}
                            </span>
                            <SeverityBadge severity={inter.severity} />
                            {isMajor ? (
                              <span className="text-xs font-semibold">
                                (Blocks verification unless overridden)
                              </span>
                            ) : (
                              <span className="text-xs">(Advisory warning only)</span>
                            )}
                          </div>
                          <p className="mt-1 text-xs">{inter.note}</p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    No drug-drug interactions between items.
                  </p>
                )}

                {/* Override input when required */}
                {safety.requiresOverride ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 dark:border-rose-900/60 dark:bg-rose-950/20">
                    <label
                      htmlFor="override-reason"
                      className="block text-sm font-semibold text-rose-900 dark:text-rose-200"
                    >
                      Clinical override justification (required)
                    </label>
                    <p className="mt-0.5 text-xs text-rose-800 dark:text-rose-300">
                      This justification is recorded in the audit log.
                    </p>
                    <textarea
                      id="override-reason"
                      rows={2}
                      value={overrideReason}
                      onChange={(e) => {
                        setOverrideReason(e.target.value);
                        setOverrideValidationError(null);
                      }}
                      placeholder="Document physician consultation or monitoring protocol..."
                      className="mt-2 w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-rose-800 dark:bg-[#0D1414] dark:text-slate-100"
                    />
                    {overrideValidationError ? (
                      <p
                        role="alert"
                        className="mt-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
                      >
                        {overrideValidationError}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Prescribed items + Per-item Stock & Batch Allocation */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Prescribed items and batch allocation
          </h2>

          <div className="mt-4 space-y-4">
            {rx.items.map((item) => {
              const stockCheck = safety?.stockChecks.find((s) => s.drugId === item.drugId);
              const candidateBatches = batchesByDrugId.get(item.drugId) ?? [];
              const preview = needsVerification
                ? projectFefoAllocation(candidateBatches, item.quantity)
                : null;

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-4 dark:border-[#243636]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {item.drugName || 'Medication'}{' '}
                          {item.drugStrength ? `(${item.drugStrength})` : ''}
                        </p>
                        {item.isControlled ? <Badge label="Controlled" variant="amber" /> : null}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {item.dose}, {item.frequency}. {item.instructions}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                      Requested: {item.quantity}
                    </span>
                  </div>

                  {/* Pre-verification stock and FEFO preview */}
                  {needsVerification ? (
                    <div className="mt-3 rounded-lg bg-slate-50 p-3 dark:bg-[#0D1414]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Eligible stock (≥ 30d shelf life):{' '}
                          <span className="font-mono font-semibold">
                            {stockCheck ? stockCheck.eligibleAvailableQuantity : 'Not available'}
                          </span>
                        </span>
                        {stockCheck ? (
                          stockCheck.hasSufficientStock ? (
                            <Badge label="Stock sufficient" variant="emerald" />
                          ) : (
                            <Badge label="Insufficient stock" variant="rose" />
                          )
                        ) : null}
                      </div>

                      {preview && preview.allocations.length > 0 ? (
                        <div className="mt-2">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Projected FEFO batch allocation:
                          </p>
                          <ul className="mt-1 flex flex-wrap gap-2">
                            {preview.allocations.map((alloc) => (
                              <li
                                key={alloc.batchId}
                                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs dark:border-[#243636] dark:bg-[#131D1D]"
                              >
                                {alloc.batchNumber}, expires {alloc.expiryDate}, reserve{' '}
                                <strong>{alloc.takeQuantity}</strong>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : preview && preview.shortfall > 0 ? (
                        <p className="mt-2 text-xs text-rose-700 dark:text-rose-300">
                          Short by {preview.shortfall} units across eligible non-quarantined
                          batches.
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Actual reserved/dispensed batches */}
                  {item.reservations && item.reservations.length > 0 ? (
                    <div className="mt-3 rounded-lg bg-slate-50 p-3 dark:bg-[#0D1414]">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Batch reservations:
                      </p>
                      <ul className="mt-1.5 flex flex-wrap gap-2">
                        {item.reservations.map((res) => (
                          <li
                            key={res.id}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs dark:border-[#243636] dark:bg-[#131D1D]"
                          >
                            <span>{res.batchNumber || res.batchId.slice(0, 8)}</span>
                            <span>×{res.quantity}</span>
                            <Badge
                              label={res.status}
                              variant={
                                res.status === 'ACTIVE'
                                  ? 'indigo'
                                  : res.status === 'DISPENSED'
                                    ? 'emerald'
                                    : 'slate'
                              }
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        {/* Controlled-Drug Dual Approval Panel when READY */}
        {rx.status === 'READY' && hasControlledItems ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900/60 dark:bg-amber-950/30">
            <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
              Controlled medication second-pharmacist approval
            </h2>
            {rx.controlledApprovedById ? (
              <p className="mt-1.5 flex items-center gap-2 text-sm text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Second-pharmacist approval has been recorded. Prescription may now be dispensed.
              </p>
            ) : isSamePharmacistAsVerifier ? (
              <p className="mt-1.5 text-sm text-amber-900 dark:text-amber-200">
                You verified this prescription. Policy requires a{' '}
                <strong>second, different pharmacist</strong> (e.g.,{' '}
                <code className="font-mono text-xs">pharmacist2.depota@flowfarmaa.test</code>) to
                approve before dispensing.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-amber-900 dark:text-amber-200">
                  Review controlled quantities and grant second-pharmacist sign-off to unlock
                  dispensing.
                </p>
                <button
                  type="button"
                  disabled={approveControlledMutation.isPending}
                  onClick={() => approveControlledMutation.mutate()}
                  className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {approveControlledMutation.isPending
                    ? 'Recording approval...'
                    : 'Approve controlled dispensing'}
                </button>
              </div>
            )}
          </section>
        ) : null}

        {/* Contextual Workflow Actions */}
        <section className="flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
          {rx.status === 'SUBMITTED' ? (
            <button
              type="button"
              onClick={() => setRejectOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
            >
              <XCircle className="h-4 w-4" />
              Reject
            </button>
          ) : null}

          {needsVerification ? (
            <button
              type="button"
              disabled={verifyMutation.isPending}
              onClick={handleVerify}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              <ShieldCheck className="h-4 w-4" />
              {verifyMutation.isPending ? 'Verifying and reserving...' : 'Verify and reserve stock'}
            </button>
          ) : null}

          {rx.status === 'VERIFIED' ? (
            <button
              type="button"
              disabled={prepareMutation.isPending}
              onClick={() => prepareMutation.mutate()}
              className="rounded-lg bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950"
            >
              {prepareMutation.isPending ? 'Updating...' : 'Start preparing'}
            </button>
          ) : null}

          {rx.status === 'PREPARING' ? (
            <button
              type="button"
              disabled={readyMutation.isPending}
              onClick={() => readyMutation.mutate()}
              className="rounded-lg bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950"
            >
              {readyMutation.isPending ? 'Updating...' : 'Mark ready for pickup'}
            </button>
          ) : null}

          {rx.status === 'READY' ? (
            <button
              type="button"
              disabled={dispenseMutation.isPending || !canDispenseControlled}
              onClick={() => dispenseMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PackageCheck className="h-4 w-4" />
              {dispenseMutation.isPending ? 'Dispensing...' : 'Dispense medication'}
            </button>
          ) : null}
        </section>

        {/* Status History */}
        {rx.statusHistory && rx.statusHistory.length > 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Status transition log
            </h2>
            <ol className="mt-3 space-y-2.5 text-sm">
              {rx.statusHistory.map((h) => (
                <li
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3.5 py-2.5 dark:bg-[#0D1414]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {h.fromStatus ? <PrescriptionStatusBadge status={h.fromStatus} /> : null}
                    {h.fromStatus ? <span className="text-slate-400">to</span> : null}
                    <PrescriptionStatusBadge status={h.toStatus} />
                    {h.reason ? (
                      <span className="text-xs text-slate-600 dark:text-slate-400">
                        Reason: {h.reason}
                      </span>
                    ) : null}
                  </div>
                  <span className="font-mono text-xs text-slate-500">
                    {new Date(h.changedAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>

      <Modal
        open={rejectOpen}
        title="Reject e-prescription"
        description="Provide a clinical reason that will be visible to the prescribing doctor."
        onClose={() => setRejectOpen(false)}
      >
        <div className="space-y-4">
          <ErrorAlert error={rejectMutation.error} />
          <div>
            <label
              htmlFor="reject-reason"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Rejection reason
            </label>
            <textarea
              id="reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Dosage exceeds safe daily limit for patient weight"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium dark:border-[#243636]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!rejectReason.trim() || rejectMutation.isPending}
              onClick={() => rejectMutation.mutate(rejectReason.trim())}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {rejectMutation.isPending ? 'Rejecting...' : 'Confirm rejection'}
            </button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
