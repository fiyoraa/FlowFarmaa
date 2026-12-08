import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Check, CircleAlert, TriangleAlert } from 'lucide-react';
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
import { analyticsApi } from '../../api/endpoints';
import { AppShell } from '../../components/layout/AppShell';
import { ChartFrame } from '../../components/ui/ChartFrame';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { SimulateFridgeFailure } from '../../components/ui/SimulateFridgeFailure';
import { Sparkline } from '../../components/ui/Sparkline';
import { ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useTheme } from '../../contexts/ThemeContext';
import { chartDateLabel, chartPalette } from '../../lib/chart-theme';
import { formatClock } from '../../lib/format';
import { BATCH_STATUS, PRESCRIPTION_STATUS, STOCK_ALERT_SEVERITY, plural } from '../../lib/labels';

function formatIdr(amount: number | string): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(amount));
}

interface AttentionItem {
  /** What the figure counts: "over target", "batches expiring". */
  figure: number;
  label: string;
  /** One line of plain description. */
  detail: string;
  to: string;
  action: string;
  family: 'danger' | 'warn';
  /** The trend behind the figure, oldest first. Optional. */
  trend?: Array<number | null>;
}

/** One cell of the attention strip: figure, sparkline, one line, one link. */
function AttentionCell({ item }: { item: AttentionItem }) {
  const Icon = item.family === 'danger' ? CircleAlert : TriangleAlert;
  return (
    <Link
      to={item.to}
      className={[
        'group flex flex-col gap-1 rounded-panel border bg-surface-panel p-4 shadow-rest',
        'transition-[box-shadow,border-color] duration-base ease-out-token hover:shadow-raised',
        item.family === 'danger' ? 'border-danger' : 'border-warn',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={[
            'inline-flex items-center gap-1.5 text-caption font-medium',
            item.family === 'danger' ? 'text-danger' : 'text-warn',
          ].join(' ')}
        >
          <Icon aria-hidden="true" className="h-3.5 w-3.5" />
          {item.label}
        </span>
        {item.trend ? (
          <Sparkline
            values={item.trend}
            label={`${item.label} trend`}
            tone={item.family === 'danger' ? 'danger' : 'warn'}
          />
        ) : null}
      </div>
      <p className="font-figure text-figure tabular-nums text-primary">{item.figure}</p>
      <p className="min-w-0 text-caption text-secondary">{item.detail}</p>
      <span className="mt-1 inline-flex items-center gap-1 text-caption font-medium text-action">
        {item.action}
        <ArrowUpRight aria-hidden="true" className="h-3 w-3 transition-transform duration-fast ease-out-token group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

export function AdminDashboardPage() {
  const { isDark } = useTheme();
  const palette = chartPalette(isDark);
  // The range control remembers its choice for the session.
  const [days, setDays] = useState(() => {
    try {
      const saved = Number(window.sessionStorage.getItem('flowfarmaa_analytics_days'));
      return [7, 14, 30].includes(saved) ? saved : 14;
    } catch {
      return 14;
    }
  });

  const rememberDays = (value: number) => {
    setDays(value);
    try {
      window.sessionStorage.setItem('flowfarmaa_analytics_days', String(value));
    } catch {
      // Ignore storage errors in restricted browser modes.
    }
  };

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'analytics', days],
    queryFn: () => analyticsApi.getDashboard({ days }),
  });

  const data = analyticsQuery.data;

  const waitingChartData =
    data?.waitingTime.daily.map((day) => ({
      label: chartDateLabel(day.date),
      nonCompoundedAvg: day.nonCompoundedAvg,
      nonCompoundedP90: day.nonCompoundedP90,
    })) ?? [];

  const temperatureChartData =
    data?.coldChainTimeline.points.map((point) => ({
      label: point.bucketTime.slice(11, 16),
      avgCelsius: point.avgCelsius,
      hasOutOfRange: point.hasOutOfRange,
    })) ?? [];

  const attention: AttentionItem[] = [];
  if (data) {
    const overTargetDays = data.waitingTime.daily.filter(
      (day) =>
        day.nonCompoundedAvg !== null &&
        day.nonCompoundedAvg > data.waitingTime.nonCompoundedTargetMinutes,
    );
    if (overTargetDays.length > 0) {
      attention.push({
        figure: overTargetDays.length,
        label: 'Days over target',
        detail: `Waiting time passed ${data.waitingTime.nonCompoundedTargetMinutes} min on ${overTargetDays.length} of the last ${data.days} days.`,
        to: '/pharmacist',
        action: 'Review the queue',
        family: 'warn',
        trend: data.waitingTime.daily.map((day) => day.nonCompoundedAvg),
      });
    }

    const lowStock = data.stockAlerts.filter((alert) => alert.severity === 'LOW_STOCK').length;
    const outOfStock = data.stockAlerts.filter((alert) => alert.severity === 'STOCK_OUT').length;
    const expiring = data.nearExpiry.batches.length;
    if (lowStock + outOfStock + expiring > 0) {
      attention.push({
        figure: lowStock + outOfStock + expiring,
        label: 'Stock to handle',
        detail:
          outOfStock > 0
            ? `${plural(outOfStock, 'drug')} out of stock, ${plural(lowStock, 'drug')} below reorder, ${plural(expiring, 'batch', 'batches')} expiring.`
            : `${plural(lowStock, 'drug')} below reorder, ${plural(expiring, 'batch', 'batches')} expiring within 60 days.`,
        to: '/admin/batches',
        action: 'Check inventory',
        family: outOfStock > 0 ? 'danger' : 'warn',
      });
    }

    const openExcursions = data.coldChainTimeline.excursions.filter(
      (excursion) => excursion.status === 'ACTIVE',
    ).length;
    if (openExcursions > 0) {
      attention.push({
        figure: openExcursions,
        label: openExcursions === 1 ? 'Open excursion' : 'Open excursions',
        detail: `${data.coldChainTimeline.refrigeratorCode} left the safe range. Batches are quarantined until resolved.`,
        to: '/admin/cold-chain',
        action: 'Open cold chain',
        family: 'danger',
      });
    }
  }

  const waitingSummary = (() => {
    if (!data) return '';
    const daysData = data.waitingTime.daily.filter((day) => day.nonCompoundedAvg !== null);
    if (daysData.length === 0) return 'No dispensed prescriptions in this period yet.';
    const inTarget = daysData.filter(
      (day) => (day.nonCompoundedAvg ?? 0) <= data.waitingTime.nonCompoundedTargetMinutes,
    ).length;
    return `Waiting time stayed within ${data.waitingTime.nonCompoundedTargetMinutes} min on ${inTarget} of ${daysData.length} days.`;
  })();

  return (
    <AppShell
      title="Analytics"
      subtitle={`Waiting times, stock, and fridge status for the last ${days} days`}
      updatedAt={formatClock(new Date())}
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
                onClick={() => rememberDays(option)}
              />
            ))}
          </FilterChipRow>
        </div>

        {analyticsQuery.isLoading ? (
          <LoadingState label="Loading analytics" />
        ) : analyticsQuery.isError ? (
          <ErrorAlert error={analyticsQuery.error} onRetry={() => void analyticsQuery.refetch()} />
        ) : data ? (
          <div className="stagger-reveal space-y-6">
            {/* Needs attention: figures, trends, and the screens that fix them. */}
            <section aria-labelledby="attention-heading">
              <h2 id="attention-heading" className="text-section-title text-primary">
                Needs attention
              </h2>
              {attention.length === 0 ? (
                <div className="mt-2 flex items-center gap-2 rounded-panel border border-ok bg-ok-subtle p-4 text-ok">
                  <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <p className="text-body">Nothing needs attention today.</p>
                </div>
              ) : (
                <div className="mt-2 grid gap-3 lg:grid-cols-3">
                  {attention.map((item) => (
                    <AttentionCell key={item.label} item={item} />
                  ))}
                </div>
              )}
            </section>

            <div className="grid gap-4 xl:grid-cols-2">
              <ChartFrame
                title="Waiting time against target"
                subtitle="Average minutes from ready to dispensed"
                action={
                  <span className="tabular-nums text-caption text-tertiary">
                    Target {data.waitingTime.nonCompoundedTargetMinutes} min
                  </span>
                }
                plotClassName="h-64"
                summary={waitingSummary}
              >
                {waitingChartData.length < 2 ? (
                  <p className="flex h-full items-center justify-center text-caption text-tertiary">
                    Not enough dispensed prescriptions yet to draw a trend.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={waitingChartData} margin={{ top: 8, right: 48, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke={palette.grid} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: palette.axis }}
                        interval="preserveStartEnd"
                        tickLine={false}
                        axisLine={{ stroke: palette.grid }}
                      />
                      <YAxis
                        unit=""
                        tick={{ fontSize: 11, fill: palette.axis }}
                        width={36}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        formatter={(value: number | string) => `${value} min`}
                        contentStyle={{ fontSize: 12, borderRadius: 8 }}
                      />
                      <ReferenceLine
                        y={data.waitingTime.nonCompoundedTargetMinutes}
                        stroke={palette.warn}
                        strokeDasharray="4 4"
                        label={{
                          value: 'Target',
                          position: 'right',
                          fontSize: 11,
                          fill: palette.warn,
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="nonCompoundedAvg"
                        name="Average"
                        stroke={palette.series}
                        strokeWidth={2}
                        connectNulls
                        dot={{ r: 2, fill: palette.series }}
                      />
                      <Line
                        type="monotone"
                        dataKey="nonCompoundedP90"
                        name="Ninetieth percentile"
                        stroke={palette.seriesSecondary}
                        strokeWidth={1.5}
                        strokeDasharray="3 3"
                        connectNulls
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </ChartFrame>

              <ChartFrame
                title="Temperature history"
                subtitle={`${data.coldChainTimeline.refrigeratorCode ?? 'Refrigerator'}, last ${data.days} days`}
                action={
                  <span className="tabular-nums text-caption text-tertiary">
                    Safe range {data.coldChainTimeline.minSafeCelsius} to {data.coldChainTimeline.maxSafeCelsius}°C
                  </span>
                }
                plotClassName="h-64"
                summary={
                  data.coldChainTimeline.points.some((point) => point.hasOutOfRange)
                    ? 'The refrigerator left the safe range at least once in this period.'
                    : 'The refrigerator stayed in the safe range for every reading.'
                }
              >
                {temperatureChartData.length < 2 ? (
                  <p className="flex h-full items-center justify-center text-caption text-tertiary">
                    No readings recorded in this period.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={temperatureChartData} margin={{ top: 8, right: 44, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke={palette.grid} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: palette.axis }}
                        interval="preserveStartEnd"
                        tickLine={false}
                        axisLine={{ stroke: palette.grid }}
                      />
                      <YAxis
                        domain={[0, 16]}
                        tick={{ fontSize: 11, fill: palette.axis }}
                        width={32}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip formatter={(value: number | string) => `${value}°C`} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                      <ReferenceArea
                        y1={data.coldChainTimeline.minSafeCelsius}
                        y2={data.coldChainTimeline.maxSafeCelsius}
                        fill={palette.safeBand}
                        fillOpacity={1}
                      />
                      <Line
                        type="monotone"
                        dataKey="avgCelsius"
                        name="Temperature"
                        stroke={palette.series}
                        strokeWidth={2}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </ChartFrame>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section aria-labelledby="status-heading" className="panel-surface p-4 sm:p-6">
                <h2 id="status-heading" className="text-section-title text-primary">
                  Prescriptions by stage
                </h2>
                <div className="mt-3 h-52 w-full">
                  {data.prescriptionsByStatus.length === 0 ? (
                    <p className="flex h-full items-center justify-center text-caption text-tertiary">
                      No prescriptions in this depot yet.
                    </p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.prescriptionsByStatus.map((entry) => ({
                          ...entry,
                          label: PRESCRIPTION_STATUS[entry.status].label,
                        }))}
                        margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                      >
                        <CartesianGrid stroke={palette.grid} vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 10, fill: palette.axis }} tickLine={false} axisLine={{ stroke: palette.grid }} interval={0} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: palette.axis }} width={28} tickLine={false} axisLine={false} />
                        <Tooltip formatter={(value: number | string) => String(value)} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                        <Bar dataKey="count" name="Prescriptions" fill={palette.series} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <p className="mt-2 text-caption text-secondary">
                  {data.prescriptionsByStatus.reduce((sum, entry) => sum + entry.count, 0)} prescriptions across every stage.
                </p>
              </section>

              <section aria-labelledby="drugs-heading" className="panel-surface p-4 sm:p-6">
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
                      <BarChart data={data.topDispensedDrugs} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
                        <CartesianGrid stroke={palette.grid} horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 11, fill: palette.axis }} tickLine={false} axisLine={false} />
                        <YAxis
                          type="category"
                          dataKey="genericName"
                          width={120}
                          tick={{ fontSize: 10, fill: palette.axis }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip formatter={(value: number | string) => String(value)} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                        <Bar dataKey="totalUnitsDispensed" name="Units" fill={palette.series} radius={[0, 4, 4, 0]} />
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
              <section aria-labelledby="stock-heading" className="panel-surface p-4 sm:p-6">
                <h2 id="stock-heading" className="text-section-title text-primary">
                  Low stock
                </h2>
                {data.stockAlerts.length === 0 ? (
                  <p className="mt-2 text-body text-secondary">Every drug is above its reorder level.</p>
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

              <section aria-labelledby="expiry-heading" className="panel-surface p-4 sm:p-6">
                <h2 id="expiry-heading" className="text-section-title text-primary">
                  Expiring soon
                </h2>
                {data.nearExpiry.batches.length === 0 ? (
                  <p className="mt-2 text-body text-secondary">No batches expire within 60 days.</p>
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
                            {plural(batch.daysUntilExpiry, 'day')} left, {plural(batch.quantityOnHand, 'unit')},{' '}
                            {formatIdr(batch.estimatedValueAtRisk)}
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

              <section aria-labelledby="records-heading" className="panel-surface p-4 sm:p-6">
                <h2 id="records-heading" className="text-section-title text-primary">
                  Pickups and controlled drugs
                </h2>
                <dl className="mt-2 divide-y divide-border">
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-body text-secondary">Slots booked</dt>
                    <dd className="tabular-nums text-body text-primary">
                      {data.pickupMetrics.totalBooked} of {data.pickupMetrics.totalCapacity}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-body text-secondary">Pickups completed</dt>
                    <dd className="tabular-nums text-body text-primary">{data.pickupMetrics.completedCount}</dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-body text-secondary">No shows</dt>
                    <dd className="tabular-nums text-body text-primary">{data.pickupMetrics.noShowCount}</dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-body text-secondary">Controlled prescriptions dispensed</dt>
                    <dd className="tabular-nums text-body text-primary">
                      {data.controlledDrugSummary.totalControlledPrescriptionsDispensed}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2 text-caption text-secondary">
                  {data.pickupMetrics.totalCapacity === 0
                    ? 'No pickup slots open in this period.'
                    : `${Math.round((data.pickupMetrics.totalBooked / Math.max(1, data.pickupMetrics.totalCapacity)) * 100)} percent of pickup places are booked.`}
                </p>
              </section>
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
