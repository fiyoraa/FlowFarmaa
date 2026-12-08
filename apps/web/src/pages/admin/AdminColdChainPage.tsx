import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Check,
  Copy,
  Plus,
  Snowflake,
  ThermometerSnowflake,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { coldChainApi } from '../../api/endpoints';
import type { ExcursionEvent, RefrigeratorSummary, TemperatureLog } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ChartFrame } from '../../components/ui/ChartFrame';
import { Dialog } from '../../components/ui/Dialog';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { FormField, TextInput } from '../../components/ui/FormField';
import { SimulateFridgeFailure } from '../../components/ui/SimulateFridgeFailure';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ThermalStrip } from '../../components/ui/ThermalStrip';
import { useToast } from '../../components/ui/Toast';
import { useTheme } from '../../contexts/ThemeContext';
import { chartPalette, chartTimeLabel } from '../../lib/chart-theme';
import { formatClock, formatRecordDate } from '../../lib/format';
import { EXCURSION_STATUS, plural } from '../../lib/labels';
import { TemperatureTrace } from './TemperatureTrace';

type ExcursionFilter = 'ALL' | 'ACTIVE' | 'RESOLVED';

interface FridgeView {
  fridge: RefrigeratorSummary;
  readings: TemperatureLog[];
  latest: TemperatureLog | null;
  status: { family: 'ok' | 'warn' | 'danger'; label: string };
  outOfRangeMinutes: number;
}

/** The active excursion for a fridge, if any. */
function activeExcursionFor(excursions: ExcursionEvent[], fridgeId: string): ExcursionEvent | null {
  return excursions.find((excursion) => excursion.refrigeratorId === fridgeId && excursion.status === 'ACTIVE') ?? null;
}

function outOfRangeMinutes(readings: TemperatureLog[]): number {
  const flagged = readings.filter((reading) => reading.isOutOfRange);
  if (flagged.length < 2) return flagged.length === 1 ? 1 : 0;
  const oldest = new Date(flagged[flagged.length - 1]!.recordedAt).getTime();
  const newest = new Date(flagged[0]!.recordedAt).getTime();
  return Math.max(1, Math.round((newest - oldest) / 60_000));
}

export function AdminColdChainPage() {
  const { isDark } = useTheme();
  const palette = chartPalette(isDark);
  const { show } = useToast();

  const [excursionFilter, setExcursionFilter] = useState<ExcursionFilter>('ALL');
  const [selectedFridgeId, setSelectedFridgeId] = useState<string | null>(null);
  const [fridgeDialogOpen, setFridgeDialogOpen] = useState(false);
  const [fridgeCode, setFridgeCode] = useState('');
  const [fridgeName, setFridgeName] = useState('');
  const [minTemp, setMinTemp] = useState('2.0');
  const [maxTemp, setMaxTemp] = useState('8.0');
  const [tolerance, setTolerance] = useState('30');
  const [fridgeError, setFridgeError] = useState<string | null>(null);
  const [sensorKey, setSensorKey] = useState<string | null>(null);

  const [resolution, setResolution] = useState<{
    excursion: ExcursionEvent;
    batchId: string;
    action: 'DISCARD' | 'RELEASE';
  } | null>(null);
  const [resolveReason, setResolveReason] = useState('');
  const [resolveError, setResolveError] = useState<string | null>(null);

  const refrigeratorsQuery = useQuery({
    queryKey: ['admin', 'refrigerators'],
    queryFn: coldChainApi.listRefrigerators,
    refetchInterval: 15_000,
  });

  const refrigerators = refrigeratorsQuery.data ?? [];

  const readingQueries = useQuery({
    queryKey: ['admin', 'refrigerator-readings-all'],
    queryFn: async () => {
      const lists = await Promise.all(
        refrigerators.map((fridge) => coldChainApi.listReadings(fridge.id, { limit: 120 })),
      );
      const map = new Map<string, TemperatureLog[]>();
      refrigerators.forEach((fridge, index) => {
        map.set(
          fridge.id,
          [...(lists[index] ?? [])].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
        );
      });
      return map;
    },
    enabled: refrigerators.length > 0,
    refetchInterval: 15_000,
  });

  const excursionsQuery = useQuery({
    queryKey: ['admin', 'excursions'],
    queryFn: () => coldChainApi.listExcursions({ limit: 25 }),
    refetchInterval: 15_000,
  });

  const refreshAll = () => {
    void refrigeratorsQuery.refetch();
    void readingQueries.refetch();
    void excursionsQuery.refetch();
  };

  const createFridge = {
    pending: false,
    error: null as unknown,
  };

  const makeFridge = async () => {    setFridgeError(null);
    const min = Number(minTemp);
    const max = Number(maxTemp);
    const minutes = Number(tolerance);
    if (!fridgeCode.trim() || !fridgeName.trim()) {
      setFridgeError('Fill in the refrigerator code and name.');
      return;
    }
    if (Number.isNaN(min) || Number.isNaN(max) || min >= max) {
      setFridgeError('The minimum temperature must be lower than the maximum.');
      return;
    }
    if (!Number.isInteger(minutes) || minutes < 1) {
      setFridgeError('The excursion tolerance must be at least 1 minute.');
      return;
    }
    try {
      const created = await coldChainApi.createRefrigerator({
        code: fridgeCode.trim(),
        name: fridgeName.trim(),
        minTempCelsius: min,
        maxTempCelsius: max,
        maxExcursionMinutes: minutes,
      });
      show({ message: `Added ${created.refrigerator.code}`, tone: 'ok' });
      setSensorKey(created.rawSensorApiKey);
      setFridgeDialogOpen(false);
      setFridgeCode('');
      setFridgeName('');
      refreshAll();
    } catch {
      setFridgeError('Could not add the refrigerator. Check the values and try again.');
    }
  };

  const excursions = excursionsQuery.data?.items ?? [];
  const activeExcursions = excursions.filter((excursion) => excursion.status === 'ACTIVE');
  const visibleExcursions =
    excursionFilter === 'ALL'
      ? excursions
      : excursions.filter((excursion) => excursion.status === excursionFilter);

  const views: FridgeView[] = refrigerators.map((fridge) => {
    const readings = readingQueries.data?.get(fridge.id) ?? [];
    const latest = readings[0] ?? null;
    const active = activeExcursionFor(activeExcursions, fridge.id);
    let status: FridgeView['status'] = { family: 'ok', label: 'Within range' };
    if (active) {
      const minutes = outOfRangeMinutes(readings);
      status = { family: 'danger', label: `Out of range for ${minutes} min` };
    } else if (latest?.isOutOfRange) {
      status = { family: 'warn', label: 'Out of range, not yet sustained' };
    }
    return {
      fridge,
      readings,
      latest,
      status,
      outOfRangeMinutes: active ? outOfRangeMinutes(readings) : 0,
    };
  });

  const selectedView = useMemo(() => {
    if (selectedFridgeId) return views.find((view) => view.fridge.id === selectedFridgeId) ?? null;
    // Default to the fridge that needs attention, otherwise the first.
    return views.find((view) => view.status.family === 'danger') ?? views[0] ?? null;
  }, [selectedFridgeId, views]);

  const resolveBatch = async () => {
    if (!resolution) return;
    const reason = resolveReason.trim();
    if (reason.length < 3) {
      setResolveError('Write why this batch is being released or discarded. It goes into the ledger.');
      return;
    }
    try {
      await coldChainApi.resolveExcursionBatch(resolution.excursion.id, resolution.batchId, {
        action: resolution.action,
        reason,
      });
      show({
        message: resolution.action === 'DISCARD' ? 'Batch discarded' : 'Batch released back to stock',
        tone: 'ok',
      });
      setResolution(null);
      setResolveReason('');
      setResolveError(null);
      refreshAll();
    } catch {
      setResolveError('Could not resolve the batch. Check your connection and try again.');
    }
  };

  const traceReadings = selectedView
    ? [...selectedView.readings].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)).slice(-72)
    : [];
  const selectedExcursion = selectedView ? activeExcursionFor(activeExcursions, selectedView.fridge.id) : null;

  return (
    <AppShell
      title="Cold chain"
      subtitle="Fridge temperatures, open excursions, and batch quarantine for this depot"
      updatedAt={formatClock(new Date())}
      actions={<SimulateFridgeFailure />}
      pulse={
        activeExcursions.length > 0 ? (
          <StatusBadge family="danger" hatch>
            {plural(activeExcursions.length, 'open excursion')}
          </StatusBadge>
        ) : (
          <StatusBadge family="ok">All refrigerators within range</StatusBadge>
        )
      }
    >
      <div className="space-y-6">
        {sensorKey ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-warn bg-warn-subtle p-3 text-warn">
            <div className="min-w-0">
              <p className="text-body font-medium">Sensor key for this refrigerator. Copy it now, it is shown once.</p>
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

        {/* One panel per refrigerator. This is the signature screen. */}
        <section aria-labelledby="fridges-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="fridges-heading" className="text-section-title text-primary">
              Refrigerators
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

          {refrigeratorsQuery.isLoading || readingQueries.isLoading ? (
            <div className="mt-3">
              <LoadingState label="Loading refrigerators and readings" />
            </div>
          ) : refrigeratorsQuery.isError ? (
            <div className="mt-3">
              <ErrorAlert error={refrigeratorsQuery.error} onRetry={() => void refrigeratorsQuery.refetch()} />
            </div>
          ) : refrigerators.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                title="No refrigerators registered"
                description="Add a refrigerator to start recording cold-chain temperatures."
                illustration="thermometer"
                action={
                  <Button level="secondary" onClick={() => setFridgeDialogOpen(true)}>
                    Add refrigerator
                  </Button>
                }
              />
            </div>
          ) : (
            <ul className="mt-3 grid gap-3 md:grid-cols-2">
              {views.map((view) => {
                const { fridge, latest, status } = view;
                const selected = selectedView?.fridge.id === fridge.id;
                const excursionMinutes = view.status.family === 'danger' ? view.outOfRangeMinutes : 0;
                const scaleMin = Math.min(0, fridge.minTempCelsius - 4);
                const scaleMax = Math.max(14, fridge.maxTempCelsius + 6, (latest?.temperatureCelsius ?? 0) + 2);

                return (
                  <li key={fridge.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedFridgeId(fridge.id)}
                      aria-pressed={selected}
                      className={[
                        'relative flex w-full flex-col gap-2 overflow-hidden rounded-panel border p-4 text-left',
                        'transition-[box-shadow,border-color] duration-base ease-out-token',
                        status.family === 'danger'
                          ? 'border-danger bg-surface-panel shadow-raised'
                          : selected
                            ? 'border-action bg-surface-panel shadow-raised'
                            : 'border-border bg-surface-panel shadow-rest',
                      ].join(' ')}
                    >
                      {status.family === 'danger' ? (
                        <span aria-hidden="true" className="hatch-danger absolute inset-y-0 left-0 w-1.5" />
                      ) : null}

                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-emphasis text-primary">{fridge.code}</p>
                          <p className="truncate text-caption text-secondary" title={fridge.name}>
                            {fridge.name}
                          </p>
                        </div>
                        <StatusBadge family={status.family} hatch={status.family === 'danger'}>
                          {status.label}
                        </StatusBadge>
                      </div>

                      <div className="flex items-end justify-between gap-3">
                        <p
                          className={[
                            'font-figure text-figure-lg leading-none',
                            status.family === 'danger'
                              ? 'text-danger'
                              : status.family === 'warn'
                                ? 'text-warn'
                                : 'text-primary',
                          ].join(' ')}
                        >
                          {latest ? latest.temperatureCelsius.toFixed(1) : '--'}
                          <span className="ml-0.5 text-figure">°C</span>
                        </p>
                        <p className="text-right text-caption text-secondary">
                          Safe range{' '}
                          <span className="tabular-nums text-primary">
                            {fridge.minTempCelsius} to {fridge.maxTempCelsius}°C
                          </span>
                          <br />
                          <span className="tabular-nums">
                            {latest ? `Last reading ${formatClock(latest.recordedAt)}` : 'No readings yet'}
                          </span>
                        </p>
                      </div>

                      <ThermalStrip
                        value={latest?.temperatureCelsius ?? null}
                        min={fridge.minTempCelsius}
                        max={fridge.maxTempCelsius}
                        scaleMin={scaleMin}
                        scaleMax={scaleMax}
                        label={
                          latest
                            ? `${fridge.code} is ${latest.temperatureCelsius.toFixed(1)} degrees, safe range ${fridge.minTempCelsius} to ${fridge.maxTempCelsius}`
                            : `${fridge.code} has no reading yet`
                        }
                      />

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-secondary">
                        <span>{plural(fridge.activeBatchCount, 'batch', 'batches')} inside</span>
                        {fridge.quarantinedBatchCount > 0 ? (
                          <span className="text-danger">
                            {plural(fridge.quarantinedBatchCount, 'batch', 'batches')} quarantined
                          </span>
                        ) : null}
                        {excursionMinutes > 0 ? (
                          <span className="text-danger">Out of range for {excursionMinutes} min</span>
                        ) : null}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* The temperature trace: the signature chart. */}
        {selectedView ? (
          <ChartFrame
            title={`Temperature history, ${selectedView.fridge.code}`}
            subtitle={
              selectedView.fridge.name
                ? `${selectedView.fridge.name}. Last 6 hours.`
                : 'Last 6 hours.'
            }
            action={
              <span className="text-caption text-tertiary">
                Safe range {selectedView.fridge.minTempCelsius} to {selectedView.fridge.maxTempCelsius}°C
              </span>
            }
            plotClassName="h-64"
            summary={
              selectedExcursion
                ? `Out of range from ${chartTimeLabel(selectedExcursion.startedAt)} to now. Peak ${selectedExcursion.peakTemperatureCelsius}°C.`
                : selectedView.readings.some((reading) => reading.isOutOfRange)
                  ? 'The refrigerator left the safe range at least once in this window.'
                  : 'Every reading in this window stayed inside the safe range.'
            }
          >
            {traceReadings.length < 2 ? (
              <p className="flex h-full items-center justify-center text-caption text-tertiary">
                Not enough readings yet to draw a trace.
              </p>
            ) : (
              <TemperatureTrace
                readings={traceReadings}
                minSafe={selectedView.fridge.minTempCelsius}
                maxSafe={selectedView.fridge.maxTempCelsius}
                palette={palette}
                excursion={selectedExcursion}
              />
            )}
          </ChartFrame>
        ) : null}

        {/* Affected summary and per-batch resolution. */}
        <section aria-labelledby="excursions-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="excursions-heading" className="flex items-center gap-2 text-section-title text-primary">
              <Snowflake aria-hidden="true" className="h-4 w-4" />
              Excursions
            </h2>
            <FilterChipRow label="Filter excursions">
              <FilterChip label="All" count={excursions.length} selected={excursionFilter === 'ALL'} onClick={() => setExcursionFilter('ALL')} />
              <FilterChip
                label="Open"
                count={activeExcursions.length}
                dot={activeExcursions.length > 0 ? 'danger' : undefined}
                selected={excursionFilter === 'ACTIVE'}
                onClick={() => setExcursionFilter('ACTIVE')}
              />
              <FilterChip label="Resolved" selected={excursionFilter === 'RESOLVED'} onClick={() => setExcursionFilter('RESOLVED')} />
            </FilterChipRow>
          </div>

          {excursionsQuery.isLoading ? (
            <div className="mt-2">
              <LoadingState label="Loading excursions" />
            </div>
          ) : excursionsQuery.isError ? (
            <div className="mt-2">
              <ErrorAlert error={excursionsQuery.error} onRetry={() => void excursionsQuery.refetch()} />
            </div>
          ) : visibleExcursions.length === 0 ? (
            <div className="mt-2">
              <EmptyState
                title="No excursions in this period"
                description="A sustained out-of-range temperature opens an excursion here, with the batches it affected."
                illustration="thermometer"
              />
            </div>
          ) : (
            <ul className="mt-2 space-y-3">
              {visibleExcursions.map((excursion) => {
                const resolved = new Map(excursion.resolutions.map((item) => [item.batchId, item]));
                const remaining = excursion.quarantinedBatchIds.filter((id) => !resolved.has(id));
                const isActive = excursion.status === 'ACTIVE';

                return (
                  <li
                    key={excursion.id}
                    className="relative overflow-hidden rounded-panel border border-border bg-surface-panel p-4 shadow-rest"
                  >
                    {isActive ? <span aria-hidden="true" className="hatch-danger absolute inset-y-0 left-0 w-1.5" /> : null}
                    <div className="flex flex-wrap items-start justify-between gap-3 pl-1">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Snowflake aria-hidden="true" className="h-4 w-4 shrink-0 text-secondary" />
                          <span className="font-mono text-emphasis text-primary">
                            {excursion.refrigeratorCode || excursion.refrigeratorId}
                          </span>
                          <StatusBadge family={EXCURSION_STATUS[excursion.status].family} hatch={isActive}>
                            {EXCURSION_STATUS[excursion.status].label}
                          </StatusBadge>
                        </div>
                        <p className="mt-1 text-caption text-secondary">
                          Started {formatRecordDate(excursion.startedAt)} at {formatClock(excursion.startedAt)}.{' '}
                          Peak{' '}
                          <span className="tabular-nums font-medium text-danger">
                            {excursion.peakTemperatureCelsius}°C
                          </span>
                          , safe range {excursion.thresholdMinCelsius} to {excursion.thresholdMaxCelsius}°C.
                        </p>
                      </div>
                      <p className="text-caption text-secondary">
                        {excursion.quarantinedBatchIds.length === 0
                          ? 'No batches affected'
                          : `${resolved.size} of ${plural(excursion.quarantinedBatchIds.length, 'batch', 'batches')} resolved`}
                      </p>
                    </div>

                    {/* Affected by this excursion: the three consequences in plain words. */}
                    <div className="mt-3 grid gap-2 pl-1 sm:grid-cols-3">
                      <div className="rounded-control bg-danger-subtle px-3 py-2">
                        <p className="tabular-nums text-figure font-figure text-danger">
                          {remaining.length}
                        </p>
                        <p className="text-caption text-secondary">
                          {remaining.length === 1 ? 'batch quarantined' : 'batches quarantined'}
                        </p>
                      </div>
                      <div className="rounded-control bg-surface-subtle px-3 py-2">
                        <p className="tabular-nums text-figure font-figure text-primary">
                          {excursion.reallocatedReservationCount}
                        </p>
                        <p className="text-caption text-secondary">
                          {excursion.reallocatedReservationCount === 1
                            ? 'reservation re-allocated'
                            : 'reservations re-allocated'}
                        </p>
                      </div>
                      <div className="rounded-control bg-warn-subtle px-3 py-2">
                        <p className="tabular-nums text-figure font-figure text-warn">
                          {excursion.needsAttentionPrescriptionIds.length}
                        </p>
                        <p className="text-caption text-secondary">
                          {excursion.needsAttentionPrescriptionIds.length === 1
                            ? 'prescription needs attention'
                            : 'prescriptions need attention'}
                        </p>
                      </div>
                    </div>

                    {excursion.needsAttentionPrescriptionIds.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-3 pl-1">
                        {excursion.needsAttentionPrescriptionIds.map((rxId) => (
                          <Link
                            key={rxId}
                            to={`/pharmacist/prescriptions/${rxId}`}
                            className="inline-flex items-center gap-1 text-caption font-medium text-action hover:underline"
                          >
                            Open affected prescription
                            <ArrowUpRight aria-hidden="true" className="h-3 w-3" />
                          </Link>
                        ))}
                      </div>
                    ) : null}

                    {excursion.quarantinedBatchIds.length > 0 ? (
                      <div className="mt-3 border-t border-border pt-3 pl-1">
                        <h3 className="text-subsection-title text-primary">Quarantined batches</h3>
                        <ul className="mt-2 space-y-2">
                          {excursion.quarantinedBatchIds.map((batchId) => {
                            const done = resolved.get(batchId);
                            if (done) {
                              return (
                                <li
                                  key={batchId}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-subtle px-3 py-2"
                                >
                                  <span className="flex flex-wrap items-center gap-2">
                                    <Check aria-hidden="true" className="h-3.5 w-3.5 text-ok" />
                                    <span className="font-mono text-caption text-primary">{batchId}</span>
                                    <StatusBadge family={done.action === 'DISCARD' ? 'danger' : 'ok'}>
                                      {done.action === 'DISCARD' ? 'Discarded' : 'Released'}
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
                                  {batchId}
                                </span>
                                <div className="flex flex-1 flex-wrap gap-2">
                                  <Button
                                    level="destructive"
                                    onClick={() => {
                                      setResolution({ excursion, batchId, action: 'DISCARD' });
                                      setResolveReason('');
                                      setResolveError(null);
                                    }}
                                  >
                                    Discard batch
                                  </Button>
                                  <Button
                                    level="secondary"
                                    onClick={() => {
                                      setResolution({ excursion, batchId, action: 'RELEASE' });
                                      setResolveReason('');
                                      setResolveError(null);
                                    }}
                                  >
                                    Release batch
                                  </Button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                        {remaining.length === 0 && isActive ? (
                          <p className="mt-2 text-caption text-secondary">
                            Every affected batch is resolved. The excursion closes after the temperature returns to range.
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
        open={Boolean(resolution)}
        title={
          resolution
            ? `${resolution.action === 'DISCARD' ? 'Discard' : 'Release'} batch ${resolution.batchId}`
            : ''
        }
        description={
          resolution?.action === 'DISCARD'
            ? 'Discarding removes this batch from stock and cannot be undone. The write-off is recorded in the stock ledger.'
            : 'Releasing returns this batch to available stock. Only do this if the reading is confirmed inside the safe range.'
        }
        onClose={() => {
          setResolution(null);
          setResolveError(null);
        }}
        confirmLabel={resolution?.action === 'DISCARD' ? 'Discard batch' : 'Release batch'}
        confirmLevel={resolution?.action === 'DISCARD' ? 'destructive' : 'primary'}
        onConfirm={() => void resolveBatch()}
        cancelLabel="Cancel"
      >
        <FormField label="Reason, recorded in the ledger" required error={resolveError ?? undefined}>
          {({ controlId, describedBy }) => (
            <textarea
              id={controlId}
              aria-describedby={describedBy}
              aria-invalid={resolveError ? true : undefined}
              rows={2}
              value={resolveReason}
              onChange={(event) => {
                setResolveReason(event.target.value);
                setResolveError(null);
              }}
              placeholder="For example, the reading stayed above 8°C for 32 minutes"
              className="w-full rounded-control border border-border-strong bg-surface-panel px-3 py-2 text-body text-primary placeholder:text-tertiary"
            />
          )}
        </FormField>
      </Dialog>

      <Dialog
        open={fridgeDialogOpen}
        title="Add refrigerator"
        description="This also creates a refrigerator storage location and a sensor key for the readings script."
        onClose={() => setFridgeDialogOpen(false)}
        confirmLabel="Add refrigerator"
        confirmLoading={createFridge.pending}
        onConfirm={() => void makeFridge()}
      >
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void makeFridge();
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
                <TextInput id={controlId} value={fridgeCode} onChange={(event) => setFridgeCode(event.target.value)} placeholder="FRIDGE-A3" className="font-mono" />
              )}
            </FormField>
            <FormField label="Name" required>
              {({ controlId }) => (
                <TextInput id={controlId} value={fridgeName} onChange={(event) => setFridgeName(event.target.value)} placeholder="Oncology biologics" />
              )}
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Minimum °C" required>
              {({ controlId }) => (
                <TextInput id={controlId} type="number" step="0.1" value={minTemp} onChange={(event) => setMinTemp(event.target.value)} className="tabular-nums" />
              )}
            </FormField>
            <FormField label="Maximum °C" required>
              {({ controlId }) => (
                <TextInput id={controlId} type="number" step="0.1" value={maxTemp} onChange={(event) => setMaxTemp(event.target.value)} className="tabular-nums" />
              )}
            </FormField>
            <FormField label="Tolerance, minutes" required>
              {({ controlId }) => (
                <TextInput id={controlId} type="number" min={1} value={tolerance} onChange={(event) => setTolerance(event.target.value)} className="tabular-nums" />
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
