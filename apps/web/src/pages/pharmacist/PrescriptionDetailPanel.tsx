import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  CircleAlert,
  OctagonAlert,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  UserRound,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { inventoryApi, prescriptionsApi } from '../../api/endpoints';
import type { Batch } from '../../api/types';
import { Button } from '../../components/ui/Button';
import { DataTable, TBody, Td, Th, THead, Tr } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { SlaMeter } from '../../components/ui/SlaMeter';
import { ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../contexts/AuthContext';
import { formatClock, formatRecordDate } from '../../lib/format';
import { PRESCRIPTION_STATUS, RESERVATION_STATUS, plural, SEVERITY_LABEL } from '../../lib/labels';

interface Allocation {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  takeQuantity: number;
  location: string;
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
      location: batch.storageLocationCode,
    });
    remaining -= take;
  }
  return { allocations, shortfall: remaining };
}

/** One safety row. Icon, label, plain explanation: the focal point of the panel. */
function SafetyRow({
  state,
  label,
  detail,
}: {
  state: 'ok' | 'block' | 'warn';
  label: string;
  detail: string;
}) {
  const Icon = state === 'ok' ? Check : state === 'block' ? OctagonAlert : CircleAlert;
  return (
    <li className="flex items-start gap-2 py-2">
      <Icon
        aria-hidden="true"
        className={[
          'mt-1 h-4 w-4 shrink-0',
          state === 'ok' ? 'text-ok' : state === 'block' ? 'text-danger' : 'text-warn',
        ].join(' ')}
      />
      <span className="min-w-0">
        <span
          className={[
            'block text-body font-medium',
            state === 'ok' ? 'text-primary' : state === 'block' ? 'text-danger' : 'text-warn',
          ].join(' ')}
        >
          {label}
        </span>
        <span className="block text-caption text-secondary">{detail}</span>
      </span>
    </li>
  );
}

export interface PrescriptionDetailPanelProps {
  prescriptionId: string;
  onClose: () => void;
  /** Refreshes the queue list after a state change. */
  onChanged: () => void;
  /** True inside the drawer, which already draws a header and close button. */
  embedded?: boolean;
}

/**
 * The verification screen, inside the queue's detail panel, per DESIGN.md
 * section 7.2. Order is patient, safety, items with the FEFO split, then the
 * decision. Safety is the focal point; a block appears at the top with a hatch
 * edge and the override field appears only then.
 */
export function PrescriptionDetailPanel({
  prescriptionId,
  onClose,
  onChanged,
  embedded = false,
}: PrescriptionDetailPanelProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();

  const [overrideReason, setOverrideReason] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const rxQuery = useQuery({
    queryKey: ['prescription', prescriptionId],
    queryFn: () => prescriptionsApi.getById(prescriptionId),
    enabled: Boolean(prescriptionId),
  });

  const rx = rxQuery.data;
  const needsVerification = rx?.status === 'SUBMITTED' || rx?.status === 'NEEDS_ATTENTION';

  const safetyQuery = useQuery({
    queryKey: ['prescription', prescriptionId, 'safety-check'],
    queryFn: () => prescriptionsApi.getSafetyCheck(prescriptionId),
    enabled: Boolean(prescriptionId) && Boolean(needsVerification),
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
    void queryClient.invalidateQueries({ queryKey: ['prescription', prescriptionId] });
    void queryClient.invalidateQueries({ queryKey: ['pharmacist', 'queue'] });
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
    onChanged();
  };

  const notify = (message: string) => show({ message, tone: 'ok' });

  const verify = useMutation({
    mutationFn: (reason?: string) =>
      prescriptionsApi.verify(prescriptionId, reason ? { overrideReason: reason } : {}),
    onSuccess: () => {
      setOverrideError(null);
      notify('Prescription verified');
      refresh();
    },
  });

  const reject = useMutation({
    mutationFn: (reason: string) => prescriptionsApi.reject(prescriptionId, { reason }),
    onSuccess: () => {
      setRejectOpen(false);
      setRejectReason('');
      notify('Prescription rejected. The doctor can see the reason.');
      refresh();
    },
  });

  const prepare = useMutation({
    mutationFn: () => prescriptionsApi.prepare(prescriptionId),
    onSuccess: () => {
      notify('Preparation started');
      refresh();
    },
  });

  const markReady = useMutation({
    mutationFn: () => prescriptionsApi.ready(prescriptionId),
    onSuccess: () => {
      notify('Marked ready for pickup');
      refresh();
    },
  });

  const approveControlled = useMutation({
    mutationFn: () => prescriptionsApi.approveControlled(prescriptionId),
    onSuccess: () => {
      notify('Second-pharmacist approval recorded');
      refresh();
    },
  });

  const dispense = useMutation({
    mutationFn: () => prescriptionsApi.dispense(prescriptionId),
    onSuccess: () => {
      notify('Medication dispensed');
      refresh();
    },
  });

  const actionError =
    verify.error || reject.error || prepare.error || markReady.error || approveControlled.error || dispense.error;

  if (rxQuery.isLoading) {
    return (
      <div className="p-4">
        <LoadingState label="Loading prescription" />
      </div>
    );
  }

  if (rxQuery.isError || !rx) {
    return (
      <div className="space-y-3 p-4">
        <ErrorAlert error={rxQuery.error} onRetry={() => void rxQuery.refetch()} />
        <Button level="secondary" onClick={onClose}>
          Back to the queue
        </Button>
      </div>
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
    <div className={embedded ? '' : 'flex h-full min-h-0 flex-col'}>
      {/* Panel header: identity first, the SLA beside it. */}
      <div className="flex items-start justify-between gap-3 border-b border-border p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-emphasis text-primary">{rx.prescriptionNumber}</span>
            <StatusBadge family={PRESCRIPTION_STATUS[rx.status].family}>
              {PRESCRIPTION_STATUS[rx.status].label}
            </StatusBadge>
            {hasControlled ? <StatusBadge family="warn">Controlled</StatusBadge> : null}
            {rx.isCompounded ? <span className="text-caption text-tertiary">Compounded (racikan)</span> : null}
          </div>
          <p className="mt-1 flex items-center gap-1.5 truncate text-body text-primary">
            <UserRound aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-tertiary" />
            {rx.patientName || 'Outpatient'}
            {rx.patientMrn ? <span className="font-mono text-caption text-tertiary">{rx.patientMrn}</span> : null}
          </p>
        </div>
        {!embedded ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the prescription panel"
            className="shrink-0 rounded-control p-2 text-secondary hover:bg-surface-subtle"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <div className={embedded ? 'space-y-4' : 'min-h-0 flex-1 space-y-4 overflow-y-auto p-4'}>
        {/* The one number the pharmacist needs: time against target. */}
        <SlaMeter elapsedMinutes={elapsedMinutes} targetMinutes={targetMinutes} />

        {rx.status === 'NEEDS_ATTENTION' ? (
          <div className="relative overflow-hidden rounded-panel border border-danger bg-danger-subtle p-3 pl-4 text-danger">
            <span aria-hidden="true" className="hatch-danger absolute inset-y-0 left-0 w-1.5" />
            <p className="flex items-start gap-2 text-body">
              <Snowflake aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              Cold-chain stock for this prescription could not be replaced automatically. Check batch
              availability below, then verify again.
            </p>
          </div>
        ) : null}

        {/* 1. Safety, the focal point. */}
        <section aria-labelledby="safety-heading">
          <h2 id="safety-heading" className="flex items-center gap-2 text-subsection-title text-primary">
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            Safety
          </h2>

          {!needsVerification ? (
            <p className="mt-1 text-caption text-secondary">
              Passed verification. Safety results stay in the audit record.
            </p>
          ) : safetyQuery.isLoading ? (
            <div className="mt-1">
              <LoadingState label="Checking allergies, interactions, and stock" />
            </div>
          ) : safetyQuery.isError ? (
            <div className="mt-1">
              <ErrorAlert error={safetyQuery.error} onRetry={() => void safetyQuery.refetch()} />
            </div>
          ) : safety ? (
            <ul className="mt-1 divide-y divide-border">
              <SafetyRow
                state={safety.allergyConflicts.length === 0 ? 'ok' : 'block'}
                label={
                  safety.allergyConflicts.length === 0
                    ? 'Allergy: none recorded'
                    : plural(safety.allergyConflicts.length, 'allergy conflict')
                }
                detail={
                  safety.allergyConflicts.length === 0
                    ? 'None recorded against these medications.'
                    : safety.allergyConflicts
                        .map(
                          (conflict) =>
                            `${conflict.drugName} against ${conflict.allergen} (${SEVERITY_LABEL(conflict.severity)})`,
                        )
                        .join('; ')
                }
              />
              <SafetyRow
                state={
                  safety.interactions.length === 0
                    ? 'ok'
                    : safety.interactions.some((item) => item.severity === 'MAJOR')
                      ? 'block'
                      : 'warn'
                }
                label={
                  safety.interactions.length === 0
                    ? 'Interaction: none'
                    : plural(safety.interactions.length, 'drug interaction')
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
              <SafetyRow
                state={hasControlled ? 'warn' : 'ok'}
                label="Controlled"
                detail={
                  hasControlled
                    ? 'Contains a controlled drug. A second pharmacist must approve before dispensing.'
                    : 'No controlled drug on this prescription.'
                }
              />
              <SafetyRow
                state={stockShort ? 'block' : 'ok'}
                label={stockShort ? 'Stock: not enough' : 'Stock: available'}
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
            <div className="mt-3 rounded-panel border border-danger bg-danger-subtle p-3">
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
        <section aria-labelledby="items-heading">
          <h2 id="items-heading" className="text-subsection-title text-primary">
            Items and stock
          </h2>

          <div className="mt-1 divide-y divide-border">
            {rx.items.map((item) => {
              const preview = projectFefo(batchesByDrug.get(item.drugId) ?? [], item.quantity);
              const earliestBatch = preview.allocations[0]?.batchId;
              return (
                <div key={item.id} className="py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-body font-medium text-primary">
                        {item.drugName || 'Medication'}
                        {item.drugStrength ? (
                          <span className="font-normal text-secondary"> {item.drugStrength}</span>
                        ) : null}
                      </p>
                      <p className="text-caption text-secondary">
                        {item.dose}, {item.frequency}. {item.instructions}
                      </p>
                    </div>
                    <span className="shrink-0 tabular-nums text-body text-primary">
                      {plural(item.quantity, 'unit')}
                    </span>
                  </div>

                  {needsVerification && preview.allocations.length > 0 ? (
                    <div className="mt-2">
                      <p className="text-caption text-secondary">First-expiring batches reserved first</p>
                      <DataTable label={`Batches for ${item.drugName ?? 'this item'}`}>
                        <THead>
                          <Tr>
                            <Th>Batch</Th>
                            <Th>Expiry</Th>
                            <Th numeric>Reserved</Th>
                            <Th>Location</Th>
                          </Tr>
                        </THead>
                        <TBody>
                          {preview.allocations.map((allocation) => (
                            <Tr key={allocation.batchId}>
                              <Td mono>
                                <span className="inline-flex items-center gap-1">
                                  {allocation.batchNumber}
                                  {allocation.batchId === earliestBatch ? (
                                    <span className="rounded-badge bg-ice-subtle px-1 text-ice">First to expire</span>
                                  ) : null}
                                </span>
                              </Td>
                              <Td>
                                <span className="tabular-nums">{formatRecordDate(allocation.expiryDate)}</span>
                              </Td>
                              <Td numeric>{allocation.takeQuantity}</Td>
                              <Td mono>{allocation.location}</Td>
                            </Tr>
                          ))}
                        </TBody>
                      </DataTable>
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
                        <li key={reservation.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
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
          <section aria-labelledby="controlled-heading" className="rounded-panel border border-warn bg-warn-subtle p-3 text-warn">
            <h2 id="controlled-heading" className="flex items-center gap-2 text-subsection-title">
              <ShieldAlert aria-hidden="true" className="h-4 w-4" />
              Second pharmacist approval
            </h2>
            {secondApprovalDone ? (
              <p className="mt-1 flex items-center gap-2 text-body">
                <Check aria-hidden="true" className="h-4 w-4" />
                Approved by a second pharmacist. This prescription can be dispensed.
              </p>
            ) : isSameApprover ? (
              <p className="mt-1 text-body">
                You verified this prescription. A different pharmacist must approve it before dispensing.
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

        <ErrorAlert error={actionError} />

        {/* Footer with the one primary action for this stage. */}
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-end">
          {rx.status === 'SUBMITTED' || rx.status === 'NEEDS_ATTENTION' ? (
            <Button level="secondary" className="sm:mr-auto" onClick={() => setRejectOpen(true)}>
              Reject prescription
            </Button>
          ) : null}

          {needsVerification ? (
            <>
              {blocked ? (
                <p className="text-caption text-danger sm:mr-auto">Resolve or override the safety warning above.</p>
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
                <p className="text-caption text-warn">A second pharmacist must approve before dispensing.</p>
              ) : null}
            </div>
          ) : null}

          {rx.status === 'DISPENSED' || rx.status === 'REJECTED' || rx.status === 'CANCELLED' ? (
            <Button level="secondary" icon={<ArrowLeft aria-hidden="true" className="h-4 w-4" />} onClick={onClose}>
              Back to the queue
            </Button>
          ) : null}
        </div>

        {/* 4. History, kept short. */}
        {rx.statusHistory && rx.statusHistory.length > 0 ? (
          <section aria-labelledby="history-heading" className="border-t border-border pt-3">
            <h2 id="history-heading" className="flex items-center gap-2 text-subsection-title text-primary">
              History
            </h2>
            <ul className="mt-1 space-y-1">
              {rx.statusHistory.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-2 text-caption">
                  <span className="text-secondary">
                    {entry.fromStatus
                      ? `${PRESCRIPTION_STATUS[entry.fromStatus].label} to ${PRESCRIPTION_STATUS[entry.toStatus].label}`
                      : PRESCRIPTION_STATUS[entry.toStatus].label}
                    {entry.reason ? `, ${entry.reason}` : ''}
                  </span>
                  <span className="tabular-nums text-tertiary">
                    {formatRecordDate(entry.changedAt)}, {formatClock(entry.changedAt)}
                  </span>
                </li>
              ))}
            </ul>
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
    </div>
  );
}
