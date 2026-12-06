import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertOctagon, CheckCircle2, Copy, Plus, ThermometerSnowflake } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { coldChainApi } from '../../api/endpoints';
import type { ExcursionEvent } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Modal } from '../../components/ui/Modal';
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  SuccessBanner,
} from '../../components/ui/StateFeedback';
import { Badge } from '../../components/ui/StatusBadge';

export function AdminColdChainPage() {
  const queryClient = useQueryClient();

  const [excursionFilter, setExcursionFilter] = useState<'ALL' | 'ACTIVE' | 'RESOLVED'>('ALL');
  const [createFridgeOpen, setCreateFridgeOpen] = useState(false);
  const [fridgeCode, setFridgeCode] = useState('');
  const [fridgeName, setFridgeName] = useState('');
  const [minTemp, setMinTemp] = useState('2.0');
  const [maxTemp, setMaxTemp] = useState('8.0');
  const [toleranceMin, setToleranceMin] = useState('30');
  const [fridgeValidationError, setFridgeValidationError] = useState<string | null>(null);
  const [createdSensorKey, setCreatedSensorKey] = useState<string | null>(null);

  // Per-batch resolution state keyed by `${excursionId}:${batchId}`
  const [draftAction, setDraftAction] = useState<Record<string, 'DISCARD' | 'RELEASE'>>({});
  const [draftReason, setDraftReason] = useState<Record<string, string>>({});
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [resolveValidationError, setResolveValidationError] = useState<string | null>(null);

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

  const refreshColdChain = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'refrigerators'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'refrigerator-readings'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'excursions'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'batches'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'ledger'] });
  };

  const createFridgeMutation = useMutation({
    mutationFn: coldChainApi.createRefrigerator,
    onSuccess: (created) => {
      setBannerMessage(
        `Provisioned refrigerator ${created.refrigerator.code}. Save its sensor key below.`,
      );
      setCreatedSensorKey(created.rawSensorApiKey);
      setCreateFridgeOpen(false);
      setFridgeCode('');
      setFridgeName('');
      refreshColdChain();
    },
  });

  const resolveBatchMutation = useMutation({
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
    onSuccess: (updated, vars) => {
      setBannerMessage(`Batch resolved as ${vars.action}. Excursion status: ${updated.status}.`);
      setResolveValidationError(null);
      refreshColdChain();
    },
  });

  const handleCreateFridge = (event: FormEvent) => {
    event.preventDefault();
    setFridgeValidationError(null);
    const min = Number(minTemp);
    const max = Number(maxTemp);
    const tol = Number(toleranceMin);

    if (!fridgeCode.trim() || !fridgeName.trim()) {
      setFridgeValidationError('Refrigerator code and name are required.');
      return;
    }
    if (Number.isNaN(min) || Number.isNaN(max) || min >= max) {
      setFridgeValidationError(
        'Minimum temperature must be strictly less than maximum temperature.',
      );
      return;
    }
    if (!Number.isInteger(tol) || tol < 1) {
      setFridgeValidationError('Excursion tolerance must be at least 1 minute.');
      return;
    }

    createFridgeMutation.mutate({
      code: fridgeCode.trim(),
      name: fridgeName.trim(),
      minTempCelsius: min,
      maxTempCelsius: max,
      maxExcursionMinutes: tol,
    });
  };

  const handleResolveBatch = (excursion: ExcursionEvent, batchId: string) => {
    setResolveValidationError(null);
    const key = `${excursion.id}:${batchId}`;
    const action = draftAction[key] ?? 'RELEASE';
    const reason = (draftReason[key] ?? '').trim();

    if (reason.length < 3) {
      setResolveValidationError(
        'Enter a clear justification (at least 3 characters) before resolving.',
      );
      return;
    }

    resolveBatchMutation.mutate({
      excursionId: excursion.id,
      batchId,
      action,
      reason,
    });
  };

  const excursions = excursionsQuery.data?.items ?? [];

  return (
    <AppShell
      title="Cold-Chain Monitoring & Excursions"
      subtitle="Live MongoDB temperature feeds and PostgreSQL quarantine resolution · polls every 15s"
    >
      <div className="space-y-6">
        <SuccessBanner message={bannerMessage} onDismiss={() => setBannerMessage(null)} />

        {createdSensorKey ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-300 bg-teal-50 p-4 text-sm text-teal-950 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
            <div>
              <p className="font-semibold">New sensor API key (shown once):</p>
              <code className="mt-1 block font-mono text-xs">{createdSensorKey}</code>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void navigator.clipboard?.writeText(createdSensorKey)}
                className="inline-flex items-center gap-1 rounded-lg border border-teal-400 bg-white px-3 py-1.5 text-xs font-semibold text-teal-900 dark:bg-[#0D1414] dark:text-teal-200"
              >
                <Copy className="h-3.5 w-3.5" /> Copy key
              </button>
              <button
                type="button"
                onClick={() => setCreatedSensorKey(null)}
                className="text-xs underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        {/* Refrigerators Grid */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Monitored refrigerators ({refrigerators.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                setFridgeValidationError(null);
                setCreateFridgeOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" />
              Add refrigerator
            </button>
          </div>

          {refrigeratorsQuery.isLoading ? (
            <LoadingState label="Loading refrigerators and temperature feeds..." />
          ) : refrigeratorsQuery.isError ? (
            <ErrorAlert
              error={refrigeratorsQuery.error}
              onRetry={() => void refrigeratorsQuery.refetch()}
            />
          ) : refrigerators.length === 0 ? (
            <EmptyState
              title="No refrigerators registered"
              description="Add a cold-chain refrigerator unit to begin streaming sensor readings."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {refrigerators.map((fridge, index) => {
                const readings = readingQueries[index]?.data ?? [];
                const latest = readings[0] ?? null;

                return (
                  <article
                    key={fridge.id}
                    className={`rounded-2xl border bg-white p-5 shadow-sm dark:bg-[#131D1D] ${
                      fridge.activeExcursionId || latest?.isOutOfRange
                        ? 'border-rose-300 dark:border-rose-900/70'
                        : 'border-slate-200 dark:border-[#1E2E2E]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <ThermometerSnowflake className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                          <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                            {fridge.code}
                          </span>
                          {fridge.activeExcursionId ? (
                            <Badge label="Active excursion" variant="rose" />
                          ) : latest?.isOutOfRange ? (
                            <Badge label="Out of range" variant="amber" />
                          ) : (
                            <Badge label="In safe range" variant="emerald" />
                          )}
                        </div>
                        <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-300">
                          {fridge.name}
                        </p>
                      </div>

                      <div className="text-right">
                        <p
                          className={`font-mono text-2xl font-bold tabular-nums ${
                            latest?.isOutOfRange
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-teal-700 dark:text-teal-300'
                          }`}
                        >
                          {latest ? `${latest.temperatureCelsius.toFixed(1)}°C` : '—'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {latest
                            ? new Date(latest.recordedAt).toLocaleTimeString()
                            : 'No readings yet'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-[#1E2E2E] dark:text-slate-400">
                      <span>
                        Safe range:{' '}
                        <strong className="font-mono">
                          {fridge.minTempCelsius}–{fridge.maxTempCelsius} °C
                        </strong>
                      </span>
                      <span>
                        Tolerance:{' '}
                        <strong className="font-mono">{fridge.maxExcursionMinutes}m</strong>
                      </span>
                      <span>
                        Batches:{' '}
                        <strong className="font-mono">
                          {fridge.activeBatchCount} active / {fridge.quarantinedBatchCount}{' '}
                          quarantined
                        </strong>
                      </span>
                    </div>

                    {readings.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {readings.slice(0, 8).map((r) => (
                          <span
                            key={r.id}
                            className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                              r.isOutOfRange
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {r.temperatureCelsius.toFixed(1)}°
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Excursions & Resolution */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Cold-chain excursion incidents ({excursions.length})
            </h2>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
              {(['ALL', 'ACTIVE', 'RESOLVED'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setExcursionFilter(status)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold ${
                    excursionFilter === status
                      ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {status === 'ALL' ? 'All' : status === 'ACTIVE' ? 'Active' : 'Resolved'}
                </button>
              ))}
            </div>
          </div>

          {resolveValidationError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {resolveValidationError}
            </div>
          ) : null}
          <ErrorAlert error={resolveBatchMutation.error} />

          {excursionsQuery.isLoading ? (
            <LoadingState label="Loading cold-chain excursion log..." />
          ) : excursionsQuery.isError ? (
            <ErrorAlert
              error={excursionsQuery.error}
              onRetry={() => void excursionsQuery.refetch()}
            />
          ) : excursions.length === 0 ? (
            <EmptyState
              title="No excursions detected"
              description="Excursion events triggered by sustained out-of-range temperatures will appear here for batch disposition."
            />
          ) : (
            <div className="space-y-4">
              {excursions.map((exc) => {
                const resolutionMap = new Map(exc.resolutions.map((r) => [r.batchId, r]));

                return (
                  <article
                    key={exc.id}
                    className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <AlertOctagon
                            className={`h-4 w-4 ${
                              exc.status === 'ACTIVE' ? 'text-rose-600' : 'text-emerald-600'
                            }`}
                          />
                          <h3 className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                            {exc.refrigeratorCode || exc.refrigeratorId}
                          </h3>
                          <Badge
                            label={exc.status === 'ACTIVE' ? 'Active excursion' : 'Resolved'}
                            variant={exc.status === 'ACTIVE' ? 'rose' : 'emerald'}
                          />
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                          Started {new Date(exc.startedAt).toLocaleString()} · Detected{' '}
                          {new Date(exc.detectedAt).toLocaleString()}
                          {exc.resolvedAt
                            ? ` · Resolved ${new Date(exc.resolvedAt).toLocaleString()}`
                            : ''}
                        </p>
                      </div>

                      <div className="text-right font-mono text-xs">
                        <p className="text-rose-700 dark:text-rose-300">
                          Peak {exc.peakTemperatureCelsius}°C / Min {exc.minTemperatureCelsius}°C
                        </p>
                        <p className="text-slate-500">
                          Safe {exc.thresholdMinCelsius}–{exc.thresholdMaxCelsius}°C
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-3 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-3 dark:bg-[#0D1414]">
                      <div>
                        <span className="text-slate-500">Quarantined batches:</span>{' '}
                        <strong className="font-mono">{exc.quarantinedBatchIds.length}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">FEFO re-allocated reservations:</span>{' '}
                        <strong className="font-mono">{exc.reallocatedReservationCount}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Prescriptions needing review:</span>{' '}
                        <strong className="font-mono">
                          {exc.needsAttentionPrescriptionIds.length}
                        </strong>
                        {exc.needsAttentionPrescriptionIds.length > 0 ? (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {exc.needsAttentionPrescriptionIds.map((rxId) => (
                              <Link
                                key={rxId}
                                to={`/pharmacist/prescriptions/${rxId}`}
                                className="font-mono text-[11px] text-teal-700 underline dark:text-teal-400"
                              >
                                Review Rx
                              </Link>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {/* Quarantined batches disposition */}
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Quarantined batch resolution ({exc.resolutions.length}/
                        {exc.quarantinedBatchIds.length} completed)
                      </h4>

                      {exc.quarantinedBatchIds.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No batches were inside this refrigerator when the excursion triggered.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {exc.quarantinedBatchIds.map((batchId) => {
                            const existingResolution = resolutionMap.get(batchId);
                            const key = `${exc.id}:${batchId}`;
                            const selectedAction = draftAction[key] ?? 'RELEASE';
                            const reasonText = draftReason[key] ?? '';

                            if (existingResolution) {
                              return (
                                <div
                                  key={batchId}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-[#243636] dark:bg-[#0D1414]"
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                    <span className="font-mono font-semibold">
                                      Batch {batchId.slice(0, 8)}...
                                    </span>
                                    <Badge
                                      label={existingResolution.action}
                                      variant={
                                        existingResolution.action === 'DISCARD' ? 'rose' : 'emerald'
                                      }
                                    />
                                    <span className="text-slate-600 dark:text-slate-400">
                                      — {existingResolution.reason}
                                    </span>
                                  </div>
                                  <span className="font-mono text-[11px] text-slate-500">
                                    {new Date(existingResolution.resolvedAt).toLocaleString()}
                                  </span>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={batchId}
                                className="flex flex-col gap-2.5 rounded-xl border border-rose-200 bg-rose-50/40 p-3 sm:flex-row sm:items-center dark:border-rose-900/50 dark:bg-rose-950/20"
                              >
                                <div className="shrink-0">
                                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                                    Batch {batchId.slice(0, 8)}...
                                  </span>
                                </div>

                                <select
                                  aria-label={`Resolution action for batch ${batchId}`}
                                  value={selectedAction}
                                  onChange={(e) =>
                                    setDraftAction((prev) => ({
                                      ...prev,
                                      [key]: e.target.value as 'DISCARD' | 'RELEASE',
                                    }))
                                  }
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-[#243636] dark:bg-[#0D1414]"
                                >
                                  <option value="RELEASE">Release back to stock</option>
                                  <option value="DISCARD">Discard & write off</option>
                                </select>

                                <input
                                  type="text"
                                  aria-label={`Justification for batch ${batchId}`}
                                  value={reasonText}
                                  onChange={(e) =>
                                    setDraftReason((prev) => ({ ...prev, [key]: e.target.value }))
                                  }
                                  placeholder="QC stability justification..."
                                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-[#243636] dark:bg-[#0D1414]"
                                />

                                <button
                                  type="button"
                                  disabled={resolveBatchMutation.isPending}
                                  onClick={() => handleResolveBatch(exc, batchId)}
                                  className="shrink-0 rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
                                >
                                  Resolve batch
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <Modal
        open={createFridgeOpen}
        title="Provision cold-chain refrigerator"
        description="Automatically creates a REFRIGERATOR storage location and generates a sensor API key."
        onClose={() => setCreateFridgeOpen(false)}
      >
        <form onSubmit={handleCreateFridge} className="space-y-3.5">
          {fridgeValidationError ? (
            <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-800">
              {fridgeValidationError}
            </p>
          ) : null}
          <ErrorAlert error={createFridgeMutation.error} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="fr-code" className="block text-xs font-medium">
                Refrigerator code
              </label>
              <input
                id="fr-code"
                type="text"
                value={fridgeCode}
                onChange={(e) => setFridgeCode(e.target.value)}
                placeholder="FRIDGE-A3"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="fr-name" className="block text-xs font-medium">
                Name
              </label>
              <input
                id="fr-name"
                type="text"
                value={fridgeName}
                onChange={(e) => setFridgeName(e.target.value)}
                placeholder="Oncology Biologics Fridge"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="fr-min" className="block text-xs font-medium">
                Min °C
              </label>
              <input
                id="fr-min"
                type="number"
                step="0.1"
                value={minTemp}
                onChange={(e) => setMinTemp(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="fr-max" className="block text-xs font-medium">
                Max °C
              </label>
              <input
                id="fr-max"
                type="number"
                step="0.1"
                value={maxTemp}
                onChange={(e) => setMaxTemp(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="fr-tol" className="block text-xs font-medium">
                Tolerance (min)
              </label>
              <input
                id="fr-tol"
                type="number"
                min={1}
                value={toleranceMin}
                onChange={(e) => setToleranceMin(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateFridgeOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm dark:border-[#243636]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createFridgeMutation.isPending}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Provision refrigerator
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
