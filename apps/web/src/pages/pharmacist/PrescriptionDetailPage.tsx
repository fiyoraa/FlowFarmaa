import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, CircleAlert, OctagonAlert, PackageCheck, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { inventoryApi, prescriptionsApi } from '../../api/endpoints';
import type { Batch } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { DataTable, TBody, Td, Th, THead, Tr } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { InlineBanner } from '../../components/ui/InlineBanner';
import { SlaIndicator } from '../../components/ui/SlaIndicator';
import { ErrorAlert, LoadingState, SuccessBanner } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { usePageTitle } from '../../components/routing/usePageTitle';
import { formatClock, formatRecordDate } from '../../lib/format';
import { PRESCRIPTION_STATUS, RESERVATION_STATUS, plural } from '../../lib/labels';

interface Allocation {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  takeQuantity: number;
}

/** The first-expiring batches the service would reserve, shown before verifying. */
function projectFefo(batches: Batch[], requested: number): { allocations: Allocation[]; shortfall: number } {
  const cutoff = new Date();
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() + 30);

  const eligible = [...batches]
    .filter(
      (batch) =>
        batch.status === 'AVAILABLE' &&
        batch.availableQuantity > 0 &&
        new Date(batch.expiryDate).getTime() >= cutoff.getTime(),
    )
    .sort((a, b) => {
      const diff = new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });

  let remaining = requested;
  const allocations: Allocation[] = [];
  for (const batch of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, batch.availableQuantity);
    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate.slice(0, 10),
      takeQuantity: take,
    });
    remaining -= take;
  }
  return { allocations, shortfall: remaining };
}

function ReadinessRow({
  ok,
  label,
  detail,
}: {
  ok: boolean;
  label: string;
  detail: string;
}) {
  return (
    <li className="flex items-start gap-2 py-2">
      {ok ? (
        <Check aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-ok" />
      ) : (
        <OctagonAlert aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-danger" />
      )}
      <span>
        <span className="block text-body text-primary">{label}</span>
        <span className="block text-caption text-secondary">{detail}</span>
      </span>
    </li>
  );
}

export function PrescriptionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [overrideReason, setOverrideReason] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const rxQuery = useQuery({
    queryKey: ['prescription', id],
    queryFn: () => prescriptionsApi.getById(id!),
    enabled: Boolean(id),
  });

  const rx = rxQuery.data;
  usePageTitle(rx ? `Prescription ${rx.prescriptionNumber}` : null);

  const needsVerification = rx?.status === 'SUBMITTED' || rx?.status === 'NEEDS_ATTENTION';

  const safetyQuery = useQuery({
    queryKey: ['prescription', id, 'safety-check'],
    queryFn: () => prescriptionsApi.getSafetyCheck(id!),
    enabled: Boolean(id) && Boolean(needsVerification),
  });

  const drugIds = useMemo(
    () => (rx ? [...new Set(rx.items.map((item) => item.drugId))] : []),
    [rx],
  );

  const batchQueries = useQueries({
    queries: drugIds.map((drugId) => ({
      queryKey: ['inventory', 'batches', 'fefo-preview', drugId],
      queryFn: () => inventoryApi.listBatches({ drugId, status: 'AVAILABLE', limit: 50 }),
      enabled: Boolean(needsVerification),
    })),
  });

  const batchesByDrug = useMemo(() => {
    const map = new Map<string, Batch[]>();
    drugIds.forEach((drugId, index) => {
      map.set(drugId, batchQueries[index]?.data?.items ?? []);
    });
    return map;
  }, [drugIds, batchQueries]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['prescription', id] });
    void queryClient.invalidateQueries({ queryKey: ['pharmacist', 'queue'] });
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
  };

  const verify = useMutation({
    mutationFn: (reason?: string) =>
      prescriptionsApi.verify(id!, reason ? { overrideReason: reason } : {}),
    onSuccess: () => {
      setOverrideError(null);
      setConfirmation('Prescription verified and stock reserved.');
      refresh();
    },
  });

  const reject = useMutation({
    mutationFn: (reason: string) => prescriptionsApi.reject(id!, { reason }),
    onSuccess: () => {
      setRejectOpen(false);
      setRejectReason('');
      setConfirmation('Prescription rejected. The doctor can see the reason.');
      refresh();
    },
  });

  const prepare = useMutation({
    mutationFn: () => prescriptionsApi.prepare(id!),
    onSuccess: () => {
      setConfirmation('Prescription moved to preparing.');
      refresh();
    },
  });

  const markReady = useMutation({
    mutationFn: () => prescriptionsApi.ready(id!),
    onSuccess: () => {
      setConfirmation('Prescription is ready for pickup. The patient can choose a time.');
      refresh();
    },
  });

  const approveControlled = useMutation({
    mutationFn: () => prescriptionsApi.approveControlled(id!),
    onSuccess: () => {
      setConfirmation('Second-pharmacist approval recorded.');
      refresh();
    },
  });

  const dispense = useMutation({
    mutationFn: () => prescriptionsApi.dispense(id!),
    onSuccess: () => {
      setConfirmation('Medication dispensed and stock deducted.');
      refresh();
    },
  });

  const actionError =
    verify.error ||
    reject.error ||
    prepare.error ||
    markReady.error ||
    approveControlled.error ||
    dispense.error;

  if (rxQuery.isLoading) {
    return (
      <AppShell title="Prescription">
        <LoadingState label="Loading prescription" />
      </AppShell>
    );
  }

  if (rxQuery.isError || !rx) {
    return (
      <AppShell title="Prescription">
        <ErrorAlert error={rxQuery.error} onRetry={() => void rxQuery.refetch()} />
      </AppShell>
    );
  }

  const safety = safetyQuery.data;
  const hasControlled = rx.items.some((item) => item.isControlled);
  const secondApprovalDone = Boolean(rx.controlledApprovedById);
  const isSameApprover = Boolean(user && rx.verifiedById && user.id === rx.verifiedById);
  const canDispense = !hasControlled || secondApprovalDone;
  const elapsedMinutes = Math.max(
    0,
    Math.round((Date.now() - new Date(rx.submittedAt).getTime()) / 60_000),
  );
  const targetMinutes = rx.serviceTime?.targetMinutes ?? (rx.isCompounded ? 60 : 30);
  const blocked = Boolean(safety?.requiresOverride);
  const stockShort = safety?.stockChecks.some((check) => !check.hasSufficientStock) ?? false;

  const handleVerify = () => {
    setOverrideError(null);
    if (blocked && overrideReason.trim().length < 3) {
      setOverrideError('Record why this safety warning is being overridden. It goes into the audit log.');
      return;
    }
    verify.mutate(overrideReason.trim() || undefined);
  };

  return (
    <AppShell
      title={`Prescription ${rx.prescriptionNumber}`}
      subtitle={
        rx.patientName
          ? `${rx.patientName}${rx.patientMrn ? `, ${rx.patientMrn}` : ''}. Submitted ${formatRecordDate(rx.submittedAt)} at ${formatClock(rx.submittedAt)}.`
          : undefined
      }
      actions={
        <Link
          to="/pharmacist"
          className="inline-flex items-center gap-2 text-body text-accent hover:underline"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Back to queue
        </Link>
      }
    >
      <div className="mx-auto max-w-3xl space-y-4">
        <SuccessBanner message={confirmation} onDismiss={() => setConfirmation(null)} />
        <ErrorAlert error={actionError} />

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge family={PRESCRIPTION_STATUS[rx.status].family}>
            {PRESCRIPTION_STATUS[rx.status].label}
          </StatusBadge>
          {hasControlled ? <StatusBadge family="warn">Controlled</StatusBadge> : null}
          {rx.isCompounded ? <StatusBadge family="neutral">Compounded (racikan)</StatusBadge> : null}
          <span className="ml-auto">
            <SlaIndicator elapsedMinutes={elapsedMinutes} targetMinutes={targetMinutes} />
          </span>
        </div>

        {rx.status === 'NEEDS_ATTENTION' ? (
          <InlineBanner family="danger">
            Cold-chain stock for this prescription could not be replaced automatically. Check batch
            availability below, then verify again.
          </InlineBanner>
        ) : null}

        {/* 1. Safety results. */}
        <section aria-labelledby="safety-heading" className="rounded-panel border border-border bg-surface-panel p-4 sm:p-4">
          <h2 id="safety-heading" className="flex items-center gap-2 text-section-title text-primary">
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            Safety checks
          </h2>

          {!needsVerification ? (
            <p className="mt-2 text-body text-secondary">
              This prescription has passed verification. Safety results stay in the audit record.
            </p>
          ) : safetyQuery.isLoading ? (
            <div className="mt-2">
              <LoadingState label="Checking allergies, interactions, and stock" />
            </div>
          ) : safetyQuery.isError ? (
            <div className="mt-2">
              <ErrorAlert error={safetyQuery.error} onRetry={() => void safetyQuery.refetch()} />
            </div>
          ) : safety ? (
            <ul className="mt-2 divide-y divide-border">
              <ReadinessRow
                ok={safety.allergyConflicts.length === 0}
                label={
                  safety.allergyConflicts.length === 0
                    ? 'No allergy conflict'
                    : `${plural(safety.allergyConflicts.length, 'allergy conflict')}`
                }
                detail={
                  safety.allergyConflicts.length === 0
                    ? 'None of these medications matches a recorded allergy.'
                    : safety.allergyConflicts
                        .map((conflict) => `${conflict.drugName} against ${conflict.allergen}`)
                        .join('; ')
                }
              />
              <ReadinessRow
                ok={!safety.interactions.some((interaction) => interaction.severity === 'MAJOR')}
                label={
                  safety.interactions.length === 0
                    ? 'No drug interaction'
                    : plural(safety.interactions.length, 'interaction')
                }
                detail={
                  safety.interactions.length === 0
                    ? 'These medications can be taken together as prescribed.'
                    : safety.interactions
                        .map(
                          (interaction) =>
                            `${interaction.drugAName} and ${interaction.drugBName} (${interaction.severity.toLowerCase()})`,
                        )
                        .join('; ')
                }
              />
              <ReadinessRow
                ok={!stockShort}
                label={stockShort ? 'Not enough stock' : 'Stock available'}
                detail={
                  safety.stockChecks
                    .map(
                      (check) =>
                        `${check.drugName}: ${check.eligibleAvailableQuantity} available for ${check.requestedQuantity} requested`,
                    )
                    .join('. ') || 'No items to check.'
                }
              />
            </ul>
          ) : null}

          {blocked ? (
            <div className="mt-3 rounded-control border border-danger bg-danger-subtle p-3">
              <p className="flex items-center gap-2 text-body font-medium text-danger">
                <CircleAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
                An override reason is required before verifying
              </p>
              <label htmlFor="override-reason" className="mt-2 block text-body text-primary">
                Why is this safe to dispense
              </label>
              <p className="text-caption text-secondary">
                This reason is recorded in the audit log against your name.
              </p>
              <textarea
                id="override-reason"
                rows={2}
                value={overrideReason}
                onChange={(event) => {
                  setOverrideReason(event.target.value);
                  setOverrideError(null);
                }}
                placeholder="For example, the prescriber confirmed the patient tolerates this drug"
                className="mt-1 w-full rounded-control border border-border-strong bg-surface-panel px-3 py-2 text-body text-primary placeholder:text-tertiary"
                aria-invalid={overrideError ? true : undefined}
                aria-describedby={overrideError ? 'override-reason-error' : undefined}
              />
              {overrideError ? (
                <p id="override-reason-error" role="alert" className="mt-1 text-caption text-danger">
                  {overrideError}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* 2. Items and the FEFO split. */}
        <section aria-labelledby="items-heading" className="rounded-panel border border-border bg-surface-panel p-4 sm:p-4">
          <h2 id="items-heading" className="text-section-title text-primary">
            Medications and batches
          </h2>

          <div className="mt-2 divide-y divide-border">
            {rx.items.map((item) => {
              const preview = projectFefo(batchesByDrug.get(item.drugId) ?? [], item.quantity);
              return (
                <div key={item.id} className="py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="text-body font-medium text-primary">
                        {item.drugName || 'Medication'}
                        {item.drugStrength ? (
                          <span className="font-normal text-secondary"> {item.drugStrength}</span>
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
                    <span className="tabular-nums text-body text-primary">
                      {plural(item.quantity, 'unit')}
                    </span>
                  </div>

                  {needsVerification && preview.allocations.length > 0 ? (
                    <div className="mt-2">
                      <p className="text-caption text-secondary">Will reserve the first-expiring batches</p>
                      <ul className="mt-1 divide-y divide-border rounded-control border border-border">
                        {preview.allocations.map((allocation) => (
                          <li
                            key={allocation.batchId}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                          >
                            <span className="font-mono text-caption text-primary">
                              {allocation.batchNumber}
                            </span>
                            <span className="flex items-center gap-3">
                              <span className="text-caption text-secondary">
                                Expires {allocation.expiryDate}
                              </span>
                              <span className="tabular-nums text-caption text-primary">
                                {allocation.takeQuantity}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                      {preview.shortfall > 0 ? (
                        <p className="mt-1 text-caption text-danger">
                          Short by {plural(preview.shortfall, 'unit')} across available batches.
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {item.reservations && item.reservations.length > 0 ? (
                    <ul className="mt-2 divide-y divide-border rounded-control border border-border">
                      {item.reservations.map((reservation) => (
                        <li
                          key={reservation.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                        >
                          <span className="font-mono text-caption text-primary">
                            {reservation.batchNumber || reservation.batchId.slice(0, 8)}
                          </span>
                          <span className="flex items-center gap-3">
                            <span className="tabular-nums text-caption text-secondary">
                              {reservation.quantity} reserved
                            </span>
                            <StatusBadge family={RESERVATION_STATUS[reservation.status].family}>
                              {RESERVATION_STATUS[reservation.status].label}
                            </StatusBadge>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. Controlled second approval. */}
        {hasControlled && (rx.status === 'READY' || rx.status === 'PREPARING' || rx.status === 'VERIFIED') ? (
          <section
            aria-labelledby="controlled-heading"
            className="rounded-panel border border-warn bg-warn-subtle p-4 text-warn sm:p-4"
          >
            <h2 id="controlled-heading" className="text-section-title">
              Second pharmacist approval
            </h2>
            {secondApprovalDone ? (
              <p className="mt-1 flex items-center gap-2 text-body">
                <Check aria-hidden="true" className="h-4 w-4" />
                Approved by a second pharmacist. This prescription can be dispensed.
              </p>
            ) : isSameApprover ? (
              <p className="mt-1 text-body">
                You verified this prescription. A different pharmacist must approve it before
                dispensing. Sign in as the second pharmacist to continue.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-body">Review the controlled quantities, then approve.</p>
                <Button
                  level="secondary"
                  loading={approveControlled.isPending}
                  loadingLabel="Recording approval"
                  onClick={() => approveControlled.mutate()}
                >
                  Approve controlled dispensing
                </Button>
              </div>
            )}
          </section>
        ) : null}

        {/* 4. The decision. One primary action per stage. */}
        <section className="flex flex-col-reverse gap-2 rounded-panel border border-border bg-surface-panel p-3 sm:flex-row sm:items-center sm:justify-end">
          {rx.status === 'SUBMITTED' ? (
            <Button level="secondary" className="sm:mr-auto" onClick={() => setRejectOpen(true)}>
              Reject prescription
            </Button>
          ) : null}

          {needsVerification ? (
            <>
              {blocked ? (
                <p className="text-caption text-danger sm:mr-auto">
                  Resolve or override the safety warning above to verify.
                </p>
              ) : null}
              <Button
                level="primary"
                size="touch"
                icon={<ShieldCheck aria-hidden="true" className="h-4 w-4" />}
                loading={verify.isPending}
                loadingLabel="Verifying and reserving"
                onClick={handleVerify}
              >
                Verify and reserve stock
              </Button>
            </>
          ) : null}

          {rx.status === 'VERIFIED' ? (
            <Button
              level="primary"
              size="touch"
              loading={prepare.isPending}
              loadingLabel="Starting preparation"
              onClick={() => prepare.mutate()}
            >
              Start preparing
            </Button>
          ) : null}

          {rx.status === 'PREPARING' ? (
            <Button
              level="primary"
              size="touch"
              loading={markReady.isPending}
              loadingLabel="Marking ready"
              onClick={() => markReady.mutate()}
            >
              Mark ready for pickup
            </Button>
          ) : null}

          {rx.status === 'READY' ? (
            <div className="flex flex-col items-end gap-1">
              <Button
                level="primary"
                size="touch"
                icon={<PackageCheck aria-hidden="true" className="h-4 w-4" />}
                disabled={!canDispense}
                loading={dispense.isPending}
                loadingLabel="Dispensing"
                onClick={() => dispense.mutate()}
              >
                Dispense medication
              </Button>
              {!canDispense ? (
                <p className="text-caption text-warn">
                  A second pharmacist must approve before dispensing.
                </p>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* 5. History. */}
        {rx.statusHistory && rx.statusHistory.length > 0 ? (
          <section aria-labelledby="history-heading" className="rounded-panel border border-border bg-surface-panel p-4 sm:p-4">
            <h2 id="history-heading" className="text-section-title text-primary">
              History
            </h2>
            {rx.statusHistory.length > 1 ? null : (
              <p className="mt-1 text-caption text-tertiary">Each change is recorded with its time.</p>
            )}
            <DataTable label="Status history">
              <THead>
                <Tr>
                  <Th>When</Th>
                  <Th>Change</Th>
                  <Th>Reason</Th>
                </Tr>
              </THead>
              <TBody>
                {rx.statusHistory.map((entry) => (
                  <Tr key={entry.id}>
                    <Td mono>
                      {formatRecordDate(entry.changedAt)}, {formatClock(entry.changedAt)}
                    </Td>
                    <Td>
                      {entry.fromStatus ? (
                        <span className="flex items-center gap-2">
                          <span className="text-caption text-secondary">
                            {PRESCRIPTION_STATUS[entry.fromStatus].label}
                          </span>
                          <span className="text-caption text-tertiary">to</span>
                          <StatusBadge family={PRESCRIPTION_STATUS[entry.toStatus].family}>
                            {PRESCRIPTION_STATUS[entry.toStatus].label}
                          </StatusBadge>
                        </span>
                      ) : (
                        <StatusBadge family={PRESCRIPTION_STATUS[entry.toStatus].family}>
                          {PRESCRIPTION_STATUS[entry.toStatus].label}
                        </StatusBadge>
                      )}
                    </Td>
                    <Td>{entry.reason || 'No reason recorded'}</Td>
                  </Tr>
                ))}
              </TBody>
            </DataTable>
          </section>
        ) : null}
      </div>

      <Dialog
        open={rejectOpen}
        title={`Reject prescription ${rx.prescriptionNumber}`}
        description="The doctor sees this reason. Rejecting sends the prescription back and releases any stock."
        onClose={() => setRejectOpen(false)}
        confirmLabel="Reject prescription"
        confirmLevel="destructive"
        confirmLoading={reject.isPending}
        onConfirm={() => {
          if (rejectReason.trim().length < 3) return;
          reject.mutate(rejectReason.trim());
        }}
        cancelLabel="Keep reviewing"
      >
        <ErrorAlert error={reject.error} />
        <label htmlFor="reject-reason" className="block text-body font-medium text-primary">
          Reason for the doctor
        </label>
        <textarea
          id="reject-reason"
          rows={3}
          value={rejectReason}
          onChange={(event) => setRejectReason(event.target.value)}
          placeholder="For example, the daily dose is above the safe limit for this patient"
          className="mt-1 w-full rounded-control border border-border-strong bg-surface-panel px-3 py-2 text-body text-primary placeholder:text-tertiary"
        />
        {rejectReason.trim().length < 3 ? (
          <p className="mt-1 text-caption text-tertiary">Give a reason before rejecting.</p>
        ) : null}
      </Dialog>
    </AppShell>
  );
}
