import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { drugsApi, inventoryApi } from '../../api/endpoints';
import type { LedgerMovementType } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { Badge, LedgerMovementBadge } from '../../components/ui/StatusBadge';

const MOVEMENT_TYPES: LedgerMovementType[] = [
  'RECEIVE',
  'RESERVE',
  'RELEASE',
  'DISPENSE',
  'ADJUST',
  'DISCARD',
];

export function AdminLedgerPage() {
  const [movementType, setMovementType] = useState<'' | LedgerMovementType>('');
  const [drugId, setDrugId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const drugsQuery = useQuery({
    queryKey: ['admin', 'drugs-filter'],
    queryFn: () => drugsApi.list({ limit: 100 }),
  });

  const ledgerQuery = useQuery({
    queryKey: ['admin', 'ledger', movementType, drugId, fromDate, toDate, page],
    queryFn: () =>
      inventoryApi.listLedger({
        movementType: movementType || undefined,
        drugId: drugId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
        page,
        limit: 25,
      }),
  });

  const entries = ledgerQuery.data?.items ?? [];
  const meta = ledgerQuery.data?.meta;

  return (
    <AppShell
      title="Append-Only Stock Ledger"
      subtitle="Immutable audit trail proving batch quantity_on_hand and quantity_reserved balances"
    >
      <div className="space-y-5">
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
          <div>
            <label htmlFor="ledger-type" className="block text-xs font-medium">
              Movement type
            </label>
            <select
              id="ledger-type"
              value={movementType}
              onChange={(e) => {
                setMovementType(e.target.value as '' | LedgerMovementType);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            >
              <option value="">All movements</option>
              {MOVEMENT_TYPES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ledger-drug" className="block text-xs font-medium">
              Medication
            </label>
            <select
              id="ledger-drug"
              value={drugId}
              onChange={(e) => {
                setDrugId(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            >
              <option value="">All drugs</option>
              {(drugsQuery.data?.items ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.genericName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ledger-from" className="block text-xs font-medium">
              From date
            </label>
            <input
              id="ledger-from"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            />
          </div>

          <div>
            <label htmlFor="ledger-to" className="block text-xs font-medium">
              To date
            </label>
            <input
              id="ledger-to"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            />
          </div>
        </div>

        {ledgerQuery.isLoading ? (
          <LoadingState label="Loading stock ledger entries..." />
        ) : ledgerQuery.isError ? (
          <ErrorAlert error={ledgerQuery.error} onRetry={() => void ledgerQuery.refetch()} />
        ) : entries.length === 0 ? (
          <EmptyState
            title="No stock ledger entries match filters"
            description="Adjust date or movement filters to view recorded stock mutations."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-[#1E2E2E] dark:bg-[#0D1414] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Drug & batch</th>
                    <th className="px-4 py-3 font-medium">On-hand Δ</th>
                    <th className="px-4 py-3 font-medium">Reserved Δ</th>
                    <th className="px-4 py-3 font-medium">Balance after</th>
                    <th className="px-4 py-3 font-medium">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E2E2E]">
                  {entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-[#1A2828]/40">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                        {new Date(entry.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <LedgerMovementBadge type={entry.movementType} />
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {entry.drugName}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">{entry.batchNumber}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {entry.onHandDelta > 0 ? `+${entry.onHandDelta}` : entry.onHandDelta}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {entry.reservedDelta > 0 ? `+${entry.reservedDelta}` : entry.reservedDelta}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        OH {entry.balanceOnHandAfter} · Res {entry.balanceReservedAfter}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                        <p>{entry.reason}</p>
                        {entry.excursionEventId ? (
                          <span className="mt-1 inline-block">
                            <Badge label="Cold-chain excursion" variant="rose" />
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {meta && meta.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-sm dark:border-[#1E2E2E]">
            <span className="text-slate-600 dark:text-slate-400">
              Page {meta.page} of {meta.totalPages} ({meta.total} entries)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium disabled:opacity-40 dark:border-[#243636]"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium disabled:opacity-40 dark:border-[#243636]"
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
