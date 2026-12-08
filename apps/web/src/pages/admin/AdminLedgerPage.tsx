import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { drugsApi, inventoryApi } from '../../api/endpoints';
import type { LedgerMovementType } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { DataTable, TBody, Td, Th, THead, Tr, TableEmptyRow } from '../../components/ui/DataTable';
import { FormField, TextInput } from '../../components/ui/FormField';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { LEDGER_MOVEMENT, plural } from '../../lib/labels';
import { formatClock, formatRecordDate } from '../../lib/format';

const MOVEMENT_TYPES: LedgerMovementType[] = [
  'RECEIVE',
  'RESERVE',
  'RELEASE',
  'DISPENSE',
  'ADJUST',
  'DISCARD',
];

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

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
      title="Stock ledger"
      subtitle="Every stock change in order, with who made it and why"
    >
      <div className="space-y-4">
        <div className="grid gap-3 rounded-panel border border-border bg-surface-panel p-4 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Movement type">
            {({ controlId }) => (
              <select
                id={controlId}
                value={movementType}
                onChange={(event) => {
                  setMovementType(event.target.value as '' | LedgerMovementType);
                  setPage(1);
                }}
                className="h-9 w-full rounded-control border border-border-strong bg-surface-panel px-3 text-body text-primary"
              >
                <option value="">All movements</option>
                {MOVEMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {LEDGER_MOVEMENT[type].label}
                  </option>
                ))}
              </select>
            )}
          </FormField>

          <FormField label="Medication">
            {({ controlId }) => (
              <select
                id={controlId}
                value={drugId}
                onChange={(event) => {
                  setDrugId(event.target.value);
                  setPage(1);
                }}
                className="h-9 w-full rounded-control border border-border-strong bg-surface-panel px-3 text-body text-primary"
              >
                <option value="">All drugs</option>
                {(drugsQuery.data?.items ?? []).map((drug) => (
                  <option key={drug.id} value={drug.id}>
                    {drug.genericName}
                  </option>
                ))}
              </select>
            )}
          </FormField>

          <FormField label="From date">
            {({ controlId }) => (
              <TextInput
                id={controlId}
                type="date"
                value={fromDate}
                onChange={(event) => {
                  setFromDate(event.target.value);
                  setPage(1);
                }}
              />
            )}
          </FormField>

          <FormField label="To date">
            {({ controlId }) => (
              <TextInput
                id={controlId}
                type="date"
                value={toDate}
                onChange={(event) => {
                  setToDate(event.target.value);
                  setPage(1);
                }}
              />
            )}
          </FormField>
        </div>

        {ledgerQuery.isLoading ? (
          <LoadingState label="Loading ledger entries" />
        ) : ledgerQuery.isError ? (
          <ErrorAlert error={ledgerQuery.error} onRetry={() => void ledgerQuery.refetch()} />
        ) : entries.length === 0 ? (
          <EmptyState
            title="No ledger entries match these filters"
            description="Widen the dates or clear the movement filter. Every stock change is recorded here."
          />
        ) : (
          <DataTable label="Stock ledger entries">
            <THead>
              <Tr>
                <Th>Time</Th>
                <Th>Movement</Th>
                <Th>Drug and batch</Th>
                <Th numeric>Change on hand</Th>
                <Th numeric>Change reserved</Th>
                <Th numeric>After the change</Th>
                <Th>Reason</Th>
              </Tr>
            </THead>
            <TBody>
              {entries.map((entry) => (
                <Tr key={entry.id}>
                  <Td mono>
                    {formatRecordDate(entry.createdAt)}, {formatClock(entry.createdAt)}
                  </Td>
                  <Td>
                    <StatusBadge family={LEDGER_MOVEMENT[entry.movementType].family}>
                      {LEDGER_MOVEMENT[entry.movementType].label}
                    </StatusBadge>
                  </Td>
                  <Td>
                    <p className="font-medium text-primary">{entry.drugName}</p>
                    <p className="font-mono text-caption text-tertiary">{entry.batchNumber}</p>
                  </Td>
                  <Td numeric>{signed(entry.onHandDelta)}</Td>
                  <Td numeric>{signed(entry.reservedDelta)}</Td>
                  <Td numeric>
                    {entry.balanceOnHandAfter} on hand, {entry.balanceReservedAfter} reserved
                  </Td>
                  <Td>
                    <p className="text-secondary">{entry.reason}</p>
                    {entry.excursionEventId ? (
                      <span className="mt-1 inline-block">
                        <StatusBadge family="danger">Cold chain</StatusBadge>
                      </span>
                    ) : null}
                  </Td>
                </Tr>
              ))}
              {entries.length === 0 ? <TableEmptyRow colSpan={7}>No entries.</TableEmptyRow> : null}
            </TBody>
          </DataTable>
        )}

        {meta && meta.totalPages > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <span className="text-caption text-secondary">
              Page {meta.page} of {meta.totalPages}, {plural(meta.total, 'entry', 'entries')}
            </span>
            <div className="flex gap-2">
              <Button level="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous page
              </Button>
              <Button
                level="secondary"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next page
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
