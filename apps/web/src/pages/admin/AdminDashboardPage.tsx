import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  Clock,
  PackageX,
  ShieldAlert,
  ThermometerSnowflake,
} from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyticsApi, coldChainApi } from '../../api/endpoints';
import { AppShell } from '../../components/layout/AppShell';
import { ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { Badge, BatchStatusBadge, LedgerMovementBadge } from '../../components/ui/StatusBadge';
import { plural } from '../../lib/labels';

function formatIdr(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function AdminDashboardPage() {
  const [days, setDays] = useState<number>(14);
  const [selectedFridgeId, setSelectedFridgeId] = useState<string>('');

  const refrigeratorsQuery = useQuery({
    queryKey: ['admin', 'dashboard-refrigerators'],
    queryFn: coldChainApi.listRefrigerators,
  });

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'analytics', days, selectedFridgeId],
    queryFn: () =>
      analyticsApi.getDashboard({
        days,
        refrigeratorId: selectedFridgeId || undefined,
      }),
  });

  const data = analyticsQuery.data;
  const fridges = refrigeratorsQuery.data ?? [];

  const temperatureChartData =
    data?.coldChainTimeline.points.map((pt) => ({
      label: pt.bucketTime.slice(5, 16).replace('T', ' '),
      avgCelsius: pt.avgCelsius,
      minCelsius: pt.minCelsius,
      maxCelsius: pt.maxCelsius,
      hasOutOfRange: pt.hasOutOfRange,
    })) ?? [];

  const waitingChartData =
    data?.waitingTime.daily.map((d) => ({
      date: d.date.slice(5),
      nonCompoundedAvg: d.nonCompoundedAvg,
      nonCompoundedP90: d.nonCompoundedP90,
      compoundedAvg: d.compoundedAvg,
      compoundedP90: d.compoundedP90,
    })) ?? [];

  return (
    <AppShell
      title="Analytics"
      subtitle={
        data
          ? 'Waiting times, stock, and fridge status for the last 14 days'
          : 'Waiting time SLAs, inventory risks, pickup utilization, and cold-chain telemetry'
      }
    >
      <div className="space-y-6">
        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  days === d
                    ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Last {d} days
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="analytics-fridge"
              className="text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Cold-chain unit:
            </label>
            <select
              id="analytics-fridge"
              value={selectedFridgeId || data?.coldChainTimeline.refrigeratorId || ''}
              onChange={(e) => setSelectedFridgeId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-[#243636] dark:bg-[#131D1D]"
            >
              {fridges.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code}, {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {analyticsQuery.isLoading ? (
          <LoadingState label="Loading analytics" />
        ) : analyticsQuery.isError ? (
          <ErrorAlert error={analyticsQuery.error} onRetry={() => void analyticsQuery.refetch()} />
        ) : data ? (
          <>
            {/* Top KPI Cards */}
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Waiting time (Avg / P90)</span>
                  <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                </div>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {data.waitingTime.overallAvgMinutes !== null
                    ? `${data.waitingTime.overallAvgMinutes} min / ${data.waitingTime.overallP90Minutes ?? 'not available'} min`
                    : 'No dispensed Rx'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Targets: {data.waitingTime.nonCompoundedTargetMinutes} min standard,{' '}
                  {data.waitingTime.compoundedTargetMinutes}m compounded
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Pickup slot utilization</span>
                  <CalendarClock className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                </div>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {data.pickupMetrics.utilizationPercent}%
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {data.pickupMetrics.totalBooked} of {data.pickupMetrics.totalCapacity} slots booked.{' '}
                  No-show rate {data.pickupMetrics.noShowRatePercent}%
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Stock-out / Low-stock</span>
                  <PackageX className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                </div>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {plural(data.stockAlerts.length, 'drug')}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {plural(data.stockAlerts.filter((a) => a.severity === 'STOCK_OUT').length, 'drug')} out of stock.{' '}
                  {plural(data.stockAlerts.filter((a) => a.severity === 'LOW_STOCK').length, 'drug')} below reorder level
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Near-expiry value at risk</span>
                  <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                </div>
                <p className="mt-2 font-mono text-xl font-bold tabular-nums text-rose-700 dark:text-rose-300">
                  {formatIdr(data.nearExpiry.totalEstimatedValueAtRisk)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {data.nearExpiry.batches.length} batches expiring ≤ 60 days
                </p>
              </div>
            </section>

            {/* Charts Row 1: Waiting Time vs SLA & Cold Chain Timeline */}
            <section className="grid gap-6 xl:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Daily waiting time, average and 90th percentile, against target
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Dashed lines mark {data.waitingTime.nonCompoundedTargetMinutes}m non-compounded
                  and {data.waitingTime.compoundedTargetMinutes}m compounded targets
                </p>
                <div className="mt-4 h-64 w-full">
                  {waitingChartData.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">
                      Dispense prescriptions to populate waiting-time trend
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={waitingChartData}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis unit="m" tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <ReferenceLine
                          y={data.waitingTime.nonCompoundedTargetMinutes}
                          stroke="#0d9488"
                          strokeDasharray="4 4"
                          label={{ value: '30m Std', fontSize: 10, fill: '#0d9488' }}
                        />
                        <ReferenceLine
                          y={data.waitingTime.compoundedTargetMinutes}
                          stroke="#d97706"
                          strokeDasharray="4 4"
                          label={{ value: '60m Comp', fontSize: 10, fill: '#d97706' }}
                        />
                        <Line
                          type="monotone"
                          dataKey="nonCompoundedAvg"
                          name="Non-comp Avg"
                          stroke="#0d9488"
                          strokeWidth={2}
                          connectNulls
                        />
                        <Line
                          type="monotone"
                          dataKey="nonCompoundedP90"
                          name="Non-comp P90"
                          stroke="#0284c7"
                          strokeWidth={2}
                          strokeDasharray="3 3"
                          connectNulls
                        />
                        <Line
                          type="monotone"
                          dataKey="compoundedP90"
                          name="Compounded P90"
                          stroke="#e11d48"
                          strokeWidth={2}
                          connectNulls
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                      <ThermometerSnowflake className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                      Temperature history for {data.coldChainTimeline.refrigeratorCode ?? 'the selected refrigerator'}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Safe range {data.coldChainTimeline.minSafeCelsius} to {' '}
                      {data.coldChainTimeline.maxSafeCelsius}°C. {
                        data.coldChainTimeline.excursions.length === 0
                          ? 'No excursions in this period'
                          : `${data.coldChainTimeline.excursions.length} ${data.coldChainTimeline.excursions.length === 1 ? 'excursion' : 'excursions'} in this period`
                      }
                    </p>
                  </div>
                </div>
                <div className="mt-4 h-64 w-full">
                  {temperatureChartData.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">
                      No sensor temperature logs in selected window
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={temperatureChartData}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                        <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                        <YAxis domain={[-2, 18]} unit="°C" tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <ReferenceArea
                          y1={data.coldChainTimeline.minSafeCelsius}
                          y2={data.coldChainTimeline.maxSafeCelsius}
                          fill="#10b981"
                          fillOpacity={0.14}
                        />
                        <Line
                          type="monotone"
                          dataKey="avgCelsius"
                          name="Avg °C"
                          stroke="#0284c7"
                          strokeWidth={2}
                        />
                        <Line
                          type="monotone"
                          dataKey="maxCelsius"
                          name="Peak °C"
                          stroke="#e11d48"
                          strokeWidth={1.5}
                        />
                        {temperatureChartData
                          .filter((pt) => pt.hasOutOfRange)
                          .map((pt) => (
                            <ReferenceDot
                              key={pt.label}
                              x={pt.label}
                              y={pt.maxCelsius}
                              r={5}
                              fill="#e11d48"
                              stroke="#ffffff"
                            />
                          ))}
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </section>

            {/* Charts: prescriptions per status, top dispensed drugs */}
            <section className="grid gap-6 xl:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Prescriptions by workflow status
                </h2>
                <div className="mt-4 h-60 w-full">
                  {data.prescriptionsByStatus.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">
                      No prescriptions in depot yet
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.prescriptionsByStatus}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                        <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar
                          dataKey="count"
                          name="Prescriptions"
                          fill="#0d9488"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Top dispensed medications (units)
                </h2>
                <div className="mt-4 h-60 w-full">
                  {data.topDispensedDrugs.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">
                      No dispense ledger entries in selected period
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.topDispensedDrugs}
                        layout="vertical"
                        margin={{ left: 30 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis
                          type="category"
                          dataKey="genericName"
                          width={120}
                          tick={{ fontSize: 10 }}
                        />
                        <Tooltip />
                        <Bar
                          dataKey="totalUnitsDispensed"
                          name="Units dispensed"
                          fill="#0284c7"
                          radius={[0, 4, 4, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </section>

            {/* Operational Tables Row: Stock Alerts, Near-Expiry Risk, Controlled & Pickup Summary */}
            <section className="grid gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stock-out and low-stock watchlist
                </h2>
                <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto text-xs">
                  {data.stockAlerts.length === 0 ? (
                    <li className="text-slate-400">All formulary drugs meet reorder thresholds.</li>
                  ) : (
                    data.stockAlerts.map((item) => (
                      <li
                        key={item.drugId}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-[#0D1414]"
                      >
                        <div>
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {item.genericName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            Avail {item.availableQuantity} / Reorder {item.reorderLevel}
                          </p>
                        </div>
                        <Badge
                          label={item.severity === 'STOCK_OUT' ? 'Stock out' : 'Low stock'}
                          variant={item.severity === 'STOCK_OUT' ? 'rose' : 'amber'}
                        />
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Near-expiry batches (≤ 60 days)
                </h2>
                <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto text-xs">
                  {data.nearExpiry.batches.length === 0 ? (
                    <li className="text-slate-400">No batches expiring within 60 days.</li>
                  ) : (
                    data.nearExpiry.batches.map((b) => (
                      <li
                        key={b.batchId}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-[#0D1414]"
                      >
                        <div>
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {b.drugName} ({b.batchNumber})
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {b.expiryDate}, {b.daysUntilExpiry} days left, {b.quantityOnHand} units
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono font-semibold text-rose-700 dark:text-rose-300">
                            {formatIdr(b.estimatedValueAtRisk)}
                          </p>
                          <BatchStatusBadge status={b.status} />
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
                <div>
                  <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                    Controlled-drug ledger summary
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Dual-approved controlled prescriptions dispensed:{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {data.controlledDrugSummary.totalControlledPrescriptionsDispensed}
                    </strong>
                  </p>
                  <ul className="mt-3 space-y-1.5 text-xs">
                    {data.controlledDrugSummary.movementsByType.length === 0 ? (
                      <li className="text-slate-400">No controlled movements in window.</li>
                    ) : (
                      data.controlledDrugSummary.movementsByType.map((m) => (
                        <li
                          key={m.movementType}
                          className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-[#0D1414]"
                        >
                          <LedgerMovementBadge type={m.movementType} />
                          <span className="font-mono">
                            {m.totalQuantity} units ({m.entryCount} entries)
                          </span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="border-t border-slate-200 pt-3 dark:border-[#1E2E2E]">
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Pickup booking outcomes
                  </h3>
                  <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs">
                    <div className="rounded bg-slate-50 px-2.5 py-1.5 dark:bg-[#0D1414]">
                      Completed: {data.pickupMetrics.completedCount}
                    </div>
                    <div className="rounded bg-slate-50 px-2.5 py-1.5 dark:bg-[#0D1414]">
                      No-show: {data.pickupMetrics.noShowCount}
                    </div>
                    <div className="rounded bg-slate-50 px-2.5 py-1.5 dark:bg-[#0D1414]">
                      Active: {data.pickupMetrics.activeCount}
                    </div>
                    <div className="rounded bg-slate-50 px-2.5 py-1.5 dark:bg-[#0D1414]">
                      Cancelled: {data.pickupMetrics.cancelledCount}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
