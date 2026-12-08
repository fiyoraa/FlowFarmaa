import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Plus, Snowflake, ThermometerSnowflake } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { coldChainApi } from '../../api/endpoints';
import type { ExcursionEvent } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { FormField, TextInput } from '../../components/ui/FormField';
import { InlineBanner } from '../../components/ui/InlineBanner';
import { SimulateFridgeFailure } from '../../components/ui/SimulateFridgeFailure';
import { EmptyState, ErrorAlert, LoadingState, SuccessBanner } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatClock, formatRecordDate } from '../../lib/format';
import { EXCURSION_ACTION, EXCURSION_STATUS, plural, pluralOrNone } from '../../lib/labels';

type ExcursionFilter = 'ALL' | 'ACTIVE' | 'RESOLVED';

interface FridgeStatus {
  family: 'ok' | 'warn' | 'danger';
  label: string;
}

export function AdminColdChainPage() {
  const queryClient = useQueryClient();

  const [excursionFilter, setExcursionFilter] = useState<ExcursionFilter>('ALL');
  const [fridgeDialogOpen, setFridgeDialogOpen] = useState(false);
  const [fridgeCode, setFridgeCode] = useState('');
  const [fridgeName, setFridgeName] = useState('');
  const [minTemp, setMinTemp] = useState('2.0');
  const [maxTemp, setMaxTemp] = useState('8.0');
  const [tolerance, setTolerance] = useState('30');
  const [fridgeError, setFridgeError] = useState<string | null>(null);
  const [sensorKey, setSensorKey] = useState<string | null>(null);

  const [draftAction, setDraftAction] = useState<Record<string, 'DISCARD' | 'RELEASE'>>({});
  const [draftReason, setDraftReason] = useState<Record<string, string>>({});
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const refrigeratorsQuery = useQuery({
    queryKey: ['admin', 'refrigerators'],
    queryFn: coldChainApi.listRefrigerators,
    refetchInterval: 15_000,
  });

  const refrigerators = refrigeratorsQuery.data ?? [];

  const readingQueries = useQueries({
    queries: refrigerators.map((fridge) => ({
      queryKey: ['admin', 'refrigerator-readings', fridge.id],
      queryFn: () => coldChainApi.listReadings(fridge.id, { limit: 10 }),
      refetchInterval: 15_000,
    })),
  });

  const excursionsQuery = useQuery({
    queryKey: ['admin', 'excursions', excursionFilter],
    queryFn: () =>
      coldChainApi.listExcursions({
        status: excursionFilter === 'ALL' ? undefined : excursionFilter,
        limit: 25,
      }),
    refetchInterval: 15_000,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'refrigerators'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'refrigerator-readings'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'excursions'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'batches'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'ledger'] });
  };

  const createFridge = useMutation({
    mutationFn: coldChainApi.createRefrigerator,
    onSuccess: (created) => {
      setConfirmation(`Added ${created.refrigerator.code}, ${created.refrigerator.name}.`);
      setSensorKey(created.rawSensorApiKey);
      setFridgeDialogOpen(false);
      setFridgeCode('');
      setFridgeName('');
      refresh();
    },
  });

  const resolveBatch = useMutation({
    mutationFn: ({
      excursionId,
      batchId,
      action,
      reason,
    }: {
      excursionId: string;
      batchId: string;
      action: 'DISCARD' | 'RELEASE';
      reason: string;
    }) => coldChainApi.resolveExcursionBatch(excursionId, batchId, { action, reason }),
    onSuccess: (updated, variables) => {
      setConfirmation(
        variables.action === 'DISCARD'
          ? `Batch discarded. Excursion is now ${EXCURSION_STATUS[updated.status].label.toLowerCase()}.`
          : `Batch released back to stock. Excursion is now ${EXCURSION_STATUS[updated.status].label.toLowerCase()}.`,
      );
      setResolveError(null);
      refresh();
    },
  });

  const saveFridge = (): boolean => {
    setFridgeError(null);
    const min = Number(minTemp);
    const max = Number(maxTemp);
    const minutes = Number(tolerance);

    if (!fridgeCode.trim() || !fridgeName.trim()) {
      setFridgeError('Fill in the refrigerator code and name.');
      return false;
    }
    if (Number.isNaN(min) || Number.isNaN(max) || min >= max) {
      setFridgeError('The minimum temperature must be lower than the maximum.');
      return false;
    }
    if (!Number.isInteger(minutes) || minutes < 1) {
      setFridgeError('The excursion tolerance must be at least 1 minute.');
      return false;
    }

    createFridge.mutate({
      code: fridgeCode.trim(),
      name: fridgeName.trim(),
      minTempCelsius: min,
      maxTempCelsius: max,
      maxExcursionMinutes: minutes,
    });
    return true;
  };

  const resolveOne = (excursion: ExcursionEvent, batchId: string) => {
    setResolveError(null);
    const key = `${excursion.id}:${batchId}`;
    const action = draftAction[key] ?? 'RELEASE';
    const reason = (draftReason[key] ?? '').trim();
    if (reason.length < 3) {
      setResolveError('Write why this batch is being released or discarded. It goes into the ledger.');
      return;
    }
    resolveBatch.mutate({ excursionId: excursion.id, batchId, action, reason });
  };

  const excursions = excursionsQuery.data?.items ?? [];
  const activeCount = excursions.filter((excursion) => excursion.status === 'ACTIVE').length;

  /** Status in text and shape, never colour alone. */
  function fridgeStatus(fridgeIndex: number): FridgeStatus {
    const fridge = refrigerators[fridgeIndex];
    const latest = readingQueries[fridgeIndex]?.data?.[0] ?? null;
    if (fridge?.activeExcursionId) {
      return { family: 'danger', label: 'Out of range, excursion open' };
    }
    if (latest?.isOutOfRange) {
      return { family: 'warn', label: 'Out of range, not yet sustained' };
    }
    return { family: 'ok', label: 'Within range' };
  }

  return (
    <AppShell
      title="Cold chain"
      subtitle="Fridge temperatures, open excursions, and batch quarantine for this depot"
      updatedAt={formatClock(new Date())}
      actions={<SimulateFridgeFailure />}
    >
      <div className="space-y-6">
        <SuccessBanner message={confirmation} onDismiss={() => setConfirmation(null)} />

        {sensorKey ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-warn bg-warn-subtle p-3 text-warn">
            <div className="min-w-0">
              <p className="text-body font-medium">
                Sensor key for this refrigerator. Copy it now, it is shown once.
              </p>
              <code className="mt-1 block break-all font-mono text-caption">{sensorKey}</code>
            </div>
            <div className="flex gap-2">
              <Button
                level="secondary"
                icon={<Copy aria-hidden="true" className="h-3.5 w-3.5" />}
                onClick={() => void navigator.clipboard?.writeText(sensorKey)}
              >
                Copy key
              </Button>
              <Button level="tertiary" onClick={() => setSensorKey(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        ) : null}

        {/* The signature element: one row per fridge, a large readable figure. */}
        <section aria-labelledby="fridges-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="fridges-heading" className="text-section-title text-primary">
              Refrigerators ({refrigerators.length})
            </h2>
            <Button
              level="secondary"
              icon={<Plus aria-hidden="true" className="h-4 w-4" />}
              onClick={() => {
                setFridgeError(null);
                setFridgeDialogOpen(true);
              }}
            >
              Add refrigerator
            </Button>
          </div>

          {refrigeratorsQuery.isLoading ? (
            <div className="mt-3">
              <LoadingState label="Loading refrigerators and readings" />
            </div>
          ) : refrigeratorsQuery.isError ? (
            <div className="mt-3">
              <ErrorAlert
                error={refrigeratorsQuery.error}
                onRetry={() => void refrigeratorsQuery.refetch()}
              />
            </div>
          ) : refrigerators.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                title="No refrigerators registered"
                description="Add a refrigerator to start recording cold-chain temperatures."
                action={
                  <Button level="secondary" onClick={() => setFridgeDialogOpen(true)}>
                    Add refrigerator
                  </Button>
                }
              />
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-border overflow-hidden rounded-panel border border-border bg-surface-panel">
              {refrigerators.map((fridge, index) => {
                const readings = readingQueries[index]?.data ?? [];
                const latest = readings[0] ?? null;
                const status = fridgeStatus(index);

                return (
                  <li key={fridge.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-3 py-3 sm:px-4">
                    <div className="min-w-0 sm:w-52">
                      <p className="font-mono text-body font-medium text-primary">{fridge.code}</p>
                      <p className="truncate text-caption text-secondary">{fridge.name}</p>
                    </div>

                    <p
                      className={[
                        'w-24 shrink-0 tabular-nums text-figure',
                        status.family === 'danger'
                          ? 'text-danger'
                          : status.family === 'warn'
                            ? 'text-warn'
                            : 'text-primary',
                      ].join(' ')}
                    >
                      {latest ? `${latest.temperatureCelsius.toFixed(1)}°C` : 'No data'}
                    </p>

                    <div className="min-w-0">
                      <p className="tabular-nums text-caption text-secondary">
                        Safe range {fridge.minTempCelsius} to {fridge.maxTempCelsius}°C
                      </p>
                      <p className="text-caption text-tertiary">
                        {latest
                          ? `Last reading ${formatClock(latest.recordedAt)}`
                          : 'No readings yet'}
                      </p>
                    </div>

                    <div className="ml-auto flex flex-wrap items-center gap-2">
                      <StatusBadge family={status.family}>{status.label}</StatusBadge>
                      <span className="text-caption text-secondary">
                        {plural(fridge.quarantinedBatchCount, 'batch', 'batches')} quarantined
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Excursions. One card per event, resolution per batch. */}
        <section aria-labelledby="excursions-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="excursions-heading" className="text-section-title text-primary">
              Excursions
            </h2>
            <FilterChipRow label="Filter excursions">
              <FilterChip
                label="All"
                count={excursions.length}
                selected={excursionFilter === 'ALL'}
                onClick={() => setExcursionFilter('ALL')}
              />
              <FilterChip
                label="Active"
                count={activeCount}
                dot={activeCount > 0 ? 'danger' : undefined}
                selected={excursionFilter === 'ACTIVE'}
                onClick={() => setExcursionFilter('ACTIVE')}
              />
              <FilterChip
                label="Resolved"
                selected={excursionFilter === 'RESOLVED'}
                onClick={() => setExcursionFilter('RESOLVED')}
              />
            </FilterChipRow>
          </div>

          {resolveError ? (
            <div className="mt-2">
              <InlineBanner family="danger">{resolveError}</InlineBanner>
            </div>
          ) : null}
          <div className="mt-2">
            <ErrorAlert error={resolveBatch.error} />
          </div>

          {excursionsQuery.isLoading ? (
            <div className="mt-2">
              <LoadingState label="Loading excursions" />
            </div>
          ) : excursionsQuery.isError ? (
            <div className="mt-2">
              <ErrorAlert
                error={excursionsQuery.error}
                onRetry={() => void excursionsQuery.refetch()}
              />
            </div>
          ) : excursions.length === 0 ? (
            <div className="mt-2">
              <EmptyState
                title="No excursions in this period"
                description="A sustained out-of-range temperature opens an excursion here, with the batches it affected."
              />
            </div>
          ) : (
            <ul className="mt-2 space-y-3">
              {excursions.map((excursion) => {
                const resolved = new Map(excursion.resolutions.map((r) => [r.batchId, r]));
                const remaining = excursion.quarantinedBatchIds.filter((id) => !resolved.has(id));

                return (
                  <li
                    key={excursion.id}
                    className="rounded-panel border border-border bg-surface-panel p-3 sm:p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Snowflake aria-hidden="true" className="h-4 w-4 shrink-0 text-secondary" />
                          <span className="font-mono text-body font-semibold text-primary">
                            {excursion.refrigeratorCode || excursion.refrigeratorId}
                          </span>
                          <StatusBadge family={EXCURSION_STATUS[excursion.status].family}>
                            {EXCURSION_STATUS[excursion.status].label}
                          </StatusBadge>
                        </div>
                        <p className="mt-1 text-caption text-secondary">
                          Started {formatRecordDate(excursion.startedAt)} at{' '}
                          {formatClock(excursion.startedAt)}. Peak{' '}
                          <span className="tabular-nums font-medium text-danger">
                            {excursion.peakTemperatureCelsius}°C
                          </span>
                          , safe range {excursion.thresholdMinCelsius} to{' '}
                          {excursion.thresholdMaxCelsius}°C.
                        </p>
                      </div>
                      <p className="text-caption text-secondary">
                        {excursion.quarantinedBatchIds.length === 0
                          ? 'No batches affected'
                          : `${resolved.size} of ${plural(excursion.quarantinedBatchIds.length, 'batch', 'batches')} resolved`}
                      </p>
                    </div>

                    <p className="mt-2 text-caption text-secondary">
                      {pluralOrNone(excursion.reallocatedReservationCount, 'reservation')} moved to
                      other batches.{' '}
                      {excursion.needsAttentionPrescriptionIds.length === 0
                        ? 'No prescription needs review.'
                        : `${plural(excursion.needsAttentionPrescriptionIds.length, 'prescription')} need review`}
                    </p>
                    {excursion.needsAttentionPrescriptionIds.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-2">
                        {excursion.needsAttentionPrescriptionIds.map((rxId) => (
                          <Link
                            key={rxId}
                            to={`/pharmacist/prescriptions/${rxId}`}
                            className="font-mono text-caption text-accent hover:underline"
                          >
                            Review prescription
                          </Link>
                        ))}
                      </div>
                    ) : null}

                    {excursion.quarantinedBatchIds.length > 0 ? (
                      <div className="mt-3 border-t border-border pt-3">
                        <h3 className="text-subsection-title text-primary">Quarantined batches</h3>
                        <ul className="mt-2 space-y-2">
                          {excursion.quarantinedBatchIds.map((batchId) => {
                            const done = resolved.get(batchId);
                            const key = `${excursion.id}:${batchId}`;

                            if (done) {
                              return (
                                <li
                                  key={batchId}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-subtle px-3 py-2"
                                >
                                  <span className="flex flex-wrap items-center gap-2">
                                    <Check aria-hidden="true" className="h-3.5 w-3.5 text-ok" />
                                    <span className="font-mono text-caption text-primary">
                                      Batch {batchId.slice(0, 8)}
                                    </span>
                                    <StatusBadge family={EXCURSION_ACTION[done.action].family}>
                                      {EXCURSION_ACTION[done.action].label === 'Discard'
                                        ? 'Discarded'
                                        : 'Released'}
                                    </StatusBadge>
                                    <span className="text-caption text-secondary">{done.reason}</span>
                                  </span>
                                  <span className="tabular-nums text-caption text-tertiary">
                                    {formatClock(done.resolvedAt)}
                                  </span>
                                </li>
                              );
                            }

                            return (
                              <li
                                key={batchId}
                                className="flex flex-col gap-2 rounded-control border border-danger bg-danger-subtle p-2 sm:flex-row sm:items-center"
                              >
                                <span className="shrink-0 font-mono text-caption font-medium text-primary">
                                  Batch {batchId.slice(0, 8)}
                                </span>
                                <select
                                  aria-label={`Resolution action for batch ${batchId}`}
                                  value={draftAction[key] ?? 'RELEASE'}
                                  onChange={(event) =>
                                    setDraftAction((current) => ({
                                      ...current,
                                      [key]: event.target.value as 'DISCARD' | 'RELEASE',
                                    }))
                                  }
                                  className="h-9 rounded-control border border-border-strong bg-surface-panel px-2 text-caption text-primary"
                                >
                                  <option value="RELEASE">Release back to stock</option>
                                  <option value="DISCARD">Discard and write off</option>
                                </select>
                                <input
                                  type="text"
                                  aria-label={`Justification for batch ${batchId}`}
                                  value={draftReason[key] ?? ''}
                                  onChange={(event) =>
                                    setDraftReason((current) => ({
                                      ...current,
                                      [key]: event.target.value,
                                    }))
                                  }
                                  placeholder="Why this batch is safe or not usable"
                                  className="h-9 min-w-0 flex-1 rounded-control border border-border-strong bg-surface-panel px-2 text-caption text-primary placeholder:text-tertiary"
                                />
                                <Button
                                  level="secondary"
                                  disabled={resolveBatch.isPending}
                                  onClick={() => resolveOne(excursion, batchId)}
                                >
                                  Resolve batch
                                </Button>
                              </li>
                            );
                          })}
                        </ul>
                        {remaining.length === 0 && excursion.status === 'ACTIVE' ? (
                          <p className="mt-2 text-caption text-secondary">
                            Every affected batch is resolved. The excursion closes after the
                            temperature returns to range.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <Dialog
        open={fridgeDialogOpen}
        title="Add refrigerator"
        description="This also creates a refrigerator storage location and a sensor key for the readings script."
        onClose={() => setFridgeDialogOpen(false)}
        confirmLabel="Add refrigerator"
        confirmLoading={createFridge.isPending}
        onConfirm={() => {
          saveFridge();
        }}
      >
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            saveFridge();
          }}
          className="space-y-3"
        >
          {fridgeError ? (
            <p role="alert" className="text-caption text-danger">
              {fridgeError}
            </p>
          ) : null}
          <ErrorAlert error={createFridge.error} />

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Refrigerator code" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  value={fridgeCode}
                  onChange={(event) => setFridgeCode(event.target.value)}
                  placeholder="FRIDGE-A3"
                  className="font-mono"
                />
              )}
            </FormField>
            <FormField label="Name" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  value={fridgeName}
                  onChange={(event) => setFridgeName(event.target.value)}
                  placeholder="Oncology biologics"
                />
              )}
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Minimum °C" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="number"
                  step="0.1"
                  value={minTemp}
                  onChange={(event) => setMinTemp(event.target.value)}
                  className="tabular-nums"
                />
              )}
            </FormField>
            <FormField label="Maximum °C" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="number"
                  step="0.1"
                  value={maxTemp}
                  onChange={(event) => setMaxTemp(event.target.value)}
                  className="tabular-nums"
                />
              )}
            </FormField>
            <FormField label="Tolerance, minutes" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="number"
                  min={1}
                  value={tolerance}
                  onChange={(event) => setTolerance(event.target.value)}
                  className="tabular-nums"
                />
              )}
            </FormField>
          </div>

          <p className="flex items-center gap-2 text-caption text-tertiary">
            <ThermometerSnowflake aria-hidden="true" className="h-3.5 w-3.5" />
            A reading outside the range for longer than the tolerance opens an excursion.
          </p>
        </form>
      </Dialog>
    </AppShell>
  );
}
