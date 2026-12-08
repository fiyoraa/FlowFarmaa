import { useQuery } from '@tanstack/react-query';
import { ArrowRight, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyticsApi, coldChainApi } from '../../api/endpoints';
import { AppShell } from '../../components/layout/AppShell';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { SimulateFridgeFailure } from '../../components/ui/SimulateFridgeFailure';
import { ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CHART_COLORS } from '../../lib/chart-theme';
import { BATCH_STATUS, PRESCRIPTION_STATUS, STOCK_ALERT_SEVERITY, plural } from '../../lib/labels';

function formatIdr(amount: number | string): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(amount));
}

function dayLabel(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(date);
}

interface AttentionItem {
  count: number;
  phrase: string;
  to: string;
  action: string;
  family: 'danger' | 'warn';
}

export function AdminDashboardPage() {
  const [days, setDays] = useState(14);

  const refrigeratorsQuery = useQuery({
    queryKey: ['admin', 'dashboard-refrigerators'],
    queryFn: coldChainApi.listRefrigerators,
  });

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'analytics', days],
    queryFn: () => analyticsApi.getDashboard({ days }),
  });

  const data = analyticsQuery.data;
  const fridges = refrigeratorsQuery.data ?? [];

  const waitingChartData =
    data?.waitingTime.daily.map((day) => ({
      label: dayLabel(day.date),
      nonCompoundedAvg: day.nonCompoundedAvg,
      nonCompoundedP90: day.nonCompoundedP90,
      compoundedAvg: day.compoundedAvg,
    })) ?? [];

  const temperatureChartData =
    data?.coldChainTimeline.points.map((point) => ({
      label: point.bucketTime.slice(11, 16),
      avgCelsius: point.avgCelsius,
      hasOutOfRange: point.hasOutOfRange,
    })) ?? [];

  const attention: AttentionItem[] = [];
  if (data) {
    const overTarget = data.waitingTime.daily.reduce(
      (sum, day) =>
        sum +
        (day.nonCompoundedAvg !== null && day.nonCompoundedAvg > data.waitingTime.nonCompoundedTargetMinutes
          ? 1
          : 0),
      0,
    );
    if (overTarget > 0) {
      attention.push({
        count: overTarget,
        phrase: `${plural(overTarget, 'day')} above the waiting-time target`,
        to: '/pharmacist',
        action: 'Review the queue',
        family: 'warn',
      });
    }

    const lowStock = data.stockAlerts.filter((alert) => alert.severity === 'LOW_STOCK').length;
    const outOfStock = data.stockAlerts.filter((alert) => alert.severity === 'STOCK_OUT').length;
    if (lowStock + outOfStock > 0) {
      attention.push({
        count: lowStock + outOfStock,
        phrase:
          outOfStock > 0
            ? `${plural(outOfStock, 'drug')} out of stock, ${plural(lowStock, 'drug')} below reorder level`
            : `${plural(lowStock, 'drug')} below reorder level`,
        to: '/admin/batches',
        action: 'Check inventory',
        family: outOfStock > 0 ? 'danger' : 'warn',
      });
    }

    const nearExpiry = data.nearExpiry.batches.length;
    if (nearExpiry > 0) {
      attention.push({
        count: nearExpiry,
        phrase: `${plural(nearExpiry, 'batch', 'batches')} ${nearExpiry === 1 ? 'expires' : 'expire'} within 60 days, ${formatIdr(data.nearExpiry.totalEstimatedValueAtRisk)} of stock`,
        to: '/admin/batches',
        action: 'Check inventory',
        family: 'warn',
      });
    }

    const openExcursions = data.coldChainTimeline.excursions.filter(
      (excursion) => excursion.status === 'ACTIVE',
    ).length;
    if (openExcursions > 0) {
      attention.push({
        count: openExcursions,
        phrase: `${plural(openExcursions, 'open cold-chain excursion')}`,
        to: '/admin/cold-chain',
        action: 'Open cold chain',
        family: 'danger',
      });
    }
  }

  return (
    <AppShell
      title="Analytics"
      subtitle={`Waiting times, stock, and fridge status for the last ${days} days`}
      actions={<SimulateFridgeFailure />}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterChipRow label="Choose the period">
            {[7, 14, 30].map((option) => (
              <FilterChip
                key={option}
                label={`Last ${option} days`}
                selected={days === option}
                onClick={() => setDays(option)}
              />
            ))}
          </FilterChipRow>
          <p className="text-caption text-tertiary">
            Each chart below uses the period you choose here.
          </p>
        </div>

        {analyticsQuery.isLoading ? (
          <LoadingState label="Loading analytics" />
        ) : analyticsQuery.isError ? (
          <ErrorAlert error={analyticsQuery.error} onRetry={() => void analyticsQuery.refetch()} />
        ) : data ? (
          <>
            {/* Attention strip, the first thing a reader meets. */}
            <section aria-labelledby="attention-heading" className="rounded-panel border border-border bg-surface-panel">
              <h2 id="attention-heading" className="border-b border-border px-4 py-2 text-subsection-title text-primary">
                Needs attention
              </h2>
              {attention.length === 0 ? (
                <p className="px-4 py-4 text-body text-secondary">Nothing needs attention today.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {attention.map((item) => (
                    <li key={item.phrase}>
                      <Link
                        to={item.to}
                        className="flex min-h-[48px] items-center justify-between gap-3 px-4 py-3 hover:bg-surface-subtle"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <TriangleAlert
                            aria-hidden="true"
                            className={[
                              'h-4 w-4 shrink-0',
                              item.family === 'danger' ? 'text-danger' : 'text-warn',
                            ].join(' ')}
                          />
                          <span className="text-body text-primary">{item.phrase}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-caption font-medium text-accent">
                          {item.action}
                          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="grid gap-4 xl:grid-cols-2">
              <section aria-labelledby="waiting-heading" className="rounded-panel border border-border bg-surface-panel p-4">
                <h2 id="waiting-heading" className="text-section-title text-primary">
                  Waiting time
                </h2>
                <p className="mt-1 text-caption text-secondary">
                  Average time from ready to dispensed. Target {data.waitingTime.nonCompoundedTargetMinutes} min, compounded {data.waitingTime.compoundedTargetMinutes} min.
                </p>
                <div className="mt-3 h-56 w-full">
                  {waitingChartData.length < 2 ? (
                    <p className="flex h-full items-center justify-center text-caption text-tertiary">
                      Not enough dispensed prescriptions yet to draw a trend.
                    </p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={waitingChartData}>
                        <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: CHART_COLORS.axis }} />
                        <YAxis
                          unit=" min"
                          tick={{ fontSize: 11, fill: CHART_COLORS.axis }}
                          width={52}
                        />
                        <Tooltip
                          formatter={(value: number | string) => `${value} min`}
                          contentStyle={{ fontSize: 12 }}
                        />
                        <ReferenceLine
                          y={data.waitingTime.nonCompoundedTargetMinutes}
                          stroke={CHART_COLORS.grid}
                          strokeDasharray="4 4"
                          label={{
                            value: 'Target',
                            position: 'right',
                            fontSize: 10,
                            fill: CHART_COLORS.axis,
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="nonCompoundedAvg"
                          name="Average"
                          stroke={CHART_COLORS.series}
                          strokeWidth={2}
                          connectNulls
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="nonCompoundedP90"
                          name="Ninety percent"
                          stroke={CHART_COLORS.seriesSecondary}
                          strokeWidth={1.5}
                          strokeDasharray="3 3"
                          connectNulls
                          dot={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <p className="mt-2 text-caption text-secondary">
                  {data.waitingTime.overallAvgMinutes !== null
                    ? `Average ${data.waitingTime.overallAvgMinutes} min this period, ${data.waitingTime.overallP90Minutes ?? 'not available'} min at the ninetieth percentile.`
                    : 'No dispensed prescriptions in this period yet.'}
                </p>
              </section>

              <section aria-labelledby="temperature-heading" className="rounded-panel border border-border bg-surface-panel p-4">
                <h2 id="temperature-heading" className="text-section-title text-primary">
                  Temperature history
                </h2>
                <p className="mt-1 text-caption text-secondary">
                  {data.coldChainTimeline.refrigeratorCode}, safe range {data.coldChainTimeline.minSafeCelsius} to {data.coldChainTimeline.maxSafeCelsius}°C.{' '}
                  {data.coldChainTimeline.excursions.length === 0 ? 'No excursions in this period.' : `${plural(data.coldChainTimeline.excursions.length, 'excursion')} in this period.`}
                </p>
                <div className="mt-3 h-56 w-full">
                  {temperatureChartData.length < 2 ? (
                    <p className="flex h-full items-center justify-center text-caption text-tertiary">
                      No readings recorded in this period.
                    </p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={temperatureChartData}>
                        <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
                          interval="preserveStartEnd"
                        />
                        <YAxis domain={[0, 16]} unit="°C" tick={{ fontSize: 11, fill: CHART_COLORS.axis }} width={44} />
                        <Tooltip
                          formatter={(value: number | string) => `${value}°C`}
                          contentStyle={{ fontSize: 12 }}
                        />
                        <ReferenceArea
                          y1={data.coldChainTimeline.minSafeCelsius}
                          y2={data.coldChainTimeline.maxSafeCelsius}
                          fill={CHART_COLORS.safeBand}
                          fillOpacity={1}
                          label={{
                            value: 'Safe range',
                            position: 'insideTopRight',
                            fontSize: 10,
                            fill: CHART_COLORS.axis,
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="avgCelsius"
                          name="Temperature"
                          stroke={CHART_COLORS.series}
                          strokeWidth={2}
                          dot={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <p className="mt-2 text-caption text-secondary">
                  {data.coldChainTimeline.points.some((point) => point.hasOutOfRange)
                    ? 'The refrigerator left the safe range at least once in this period.'
                    : 'The refrigerator stayed in the safe range for every reading.'}
                </p>
              </section>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section aria-labelledby="status-heading" className="rounded-panel border border-border bg-surface-panel p-4">
                <h2 id="status-heading" className="text-section-title text-primary">
                  Prescriptions by status
                </h2>
                <div className="mt-3 h-52 w-full">
                  {data.prescriptionsByStatus.length === 0 ? (
                    <p className="flex h-full items-center justify-center text-caption text-tertiary">
                      No prescriptions in this depot yet.
                    </p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.prescriptionsByStatus}>
                        <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                        <XAxis dataKey="status" tick={{ fontSize: 10, fill: CHART_COLORS.axis }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: CHART_COLORS.axis }} width={36} />
                        <Tooltip
                          formatter={(value: number | string) => String(value)}
                          contentStyle={{ fontSize: 12 }}
                        />
                        <Bar dataKey="count" name="Prescriptions" fill={CHART_COLORS.series} radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <p className="mt-2 text-caption text-secondary">
                  Label order follows the workflow: {PRESCRIPTION_STATUS.SUBMITTED.label.toLowerCase()} to {PRESCRIPTION_STATUS.DISPENSED.label.toLowerCase()}.
                </p>
              </section>

              <section aria-labelledby="drugs-heading" className="rounded-panel border border-border bg-surface-panel p-4">
                <h2 id="drugs-heading" className="text-section-title text-primary">
                  Most dispensed medications
                </h2>
                <div className="mt-3 h-52 w-full">
                  {data.topDispensedDrugs.length === 0 ? (
                    <p className="flex h-full items-center justify-center text-caption text-tertiary">
                      Nothing has been dispensed yet in this period.
                    </p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.topDispensedDrugs} layout="vertical" margin={{ left: 8 }}>
                        <CartesianGrid stroke={CHART_COLORS.grid} horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 11, fill: CHART_COLORS.axis }} />
                        <YAxis
                          type="category"
                          dataKey="genericName"
                          width={110}
                          tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
                        />
                        <Tooltip
                          formatter={(value: number | string) => String(value)}
                          contentStyle={{ fontSize: 12 }}
                        />
                        <Bar dataKey="totalUnitsDispensed" name="Units" fill={CHART_COLORS.series} radius={[0, 2, 2, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <p className="mt-2 text-caption text-secondary">
                  {data.topDispensedDrugs.length === 0
                    ? 'Dispense a prescription to populate this list.'
                    : `Units dispensed across ${plural(data.topDispensedDrugs.length, 'medication')}.`}
                </p>
              </section>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <section aria-labelledby="stock-heading" className="rounded-panel border border-border bg-surface-panel p-4">
                <h2 id="stock-heading" className="text-section-title text-primary">
                  Low stock
                </h2>
                {data.stockAlerts.length === 0 ? (
                  <p className="mt-2 text-body text-secondary">
                    Every drug is above its reorder level.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-border">
                    {data.stockAlerts.map((alert) => (
                      <li key={alert.drugId} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-body text-primary">{alert.genericName}</p>
                          <p className="tabular-nums text-caption text-secondary">
                            {alert.availableQuantity} available, reorder at {alert.reorderLevel}
                          </p>
                        </div>
                        <StatusBadge family={STOCK_ALERT_SEVERITY[alert.severity].family}>
                          {STOCK_ALERT_SEVERITY[alert.severity].label}
                        </StatusBadge>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-labelledby="expiry-heading" className="rounded-panel border border-border bg-surface-panel p-4">
                <h2 id="expiry-heading" className="text-section-title text-primary">
                  Expiring soon
                </h2>
                {data.nearExpiry.batches.length === 0 ? (
                  <p className="mt-2 text-body text-secondary">
                    No batches expire within 60 days.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-border">
                    {data.nearExpiry.batches.map((batch) => (
                      <li key={batch.batchId} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-body text-primary">
                            {batch.drugName}{' '}
                            <span className="font-mono text-caption text-tertiary">{batch.batchNumber}</span>
                          </p>
                          <p className="tabular-nums text-caption text-secondary">
                            {plural(batch.daysUntilExpiry, 'day')} left, {plural(batch.quantityOnHand, 'unit')}, {formatIdr(batch.estimatedValueAtRisk)}
                          </p>
                        </div>
                        <StatusBadge family={BATCH_STATUS[batch.status].family}>
                          {BATCH_STATUS[batch.status].label}
                        </StatusBadge>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-labelledby="records-heading" className="rounded-panel border border-border bg-surface-panel p-4">
                <h2 id="records-heading" className="text-section-title text-primary">
                  Records
                </h2>
                <dl className="mt-2 divide-y divide-border">
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-body text-secondary">Refrigerators monitored</dt>
                    <dd className="tabular-nums text-body text-primary">{fridges.length}</dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-body text-secondary">Controlled prescriptions dispensed</dt>
                    <dd className="tabular-nums text-body text-primary">
                      {data.controlledDrugSummary.totalControlledPrescriptionsDispensed}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-body text-secondary">Pickups completed</dt>
                    <dd className="tabular-nums text-body text-primary">
                      {data.pickupMetrics.completedCount}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-body text-secondary">No shows</dt>
                    <dd className="tabular-nums text-body text-primary">{data.pickupMetrics.noShowCount}</dd>
                  </div>
                </dl>
                <p className="mt-2 text-caption text-secondary">
                  {data.pickupMetrics.totalBooked} of {data.pickupMetrics.totalCapacity} pickup places booked this period.
                </p>
              </section>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
