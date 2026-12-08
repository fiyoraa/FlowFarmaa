import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, List, PackagePlus, SlidersHorizontal, Trash2, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { drugsApi, inventoryApi } from '../../api/endpoints';
import type { Batch, BatchStatus } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { DataTable, TBody, Td, Th, THead, Tr, type TableDensity } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { FormField, TextInput } from '../../components/ui/FormField';
import { InlineBanner } from '../../components/ui/InlineBanner';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { StockBar } from '../../components/ui/StockBar';
import { useToast } from '../../components/ui/Toast';
import { BATCH_STATUS, DRUG_FORM, STORAGE_LOCATION_TYPE, plural } from '../../lib/labels';
import { formatRecordDate } from '../../lib/format';

type StockAction = 'receive' | 'adjust' | 'discard';

const STATUS_FILTERS: Array<'' | BatchStatus> = ['', 'AVAILABLE', 'QUARANTINED', 'EXPIRED', 'DEPLETED'];

const ACTION_TITLE: Record<StockAction, string> = {
  receive: 'Receive stock',
  adjust: 'Adjust stock count',
  discard: 'Discard remaining stock',
};

const ACTION_VERB: Record<StockAction, string> = {
  receive: 'Add to stock',
  adjust: 'Record adjustment',
  discard: 'Discard remaining stock',
};

function daysUntil(date: string): number {
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000);
}

export function AdminBatchesPage() {
  const queryClient = useQueryClient();
  const { show } = useToast();

  const [statusFilter, setStatusFilter] = useState<'' | BatchStatus>('');
  const [nearExpiryOnly, setNearExpiryOnly] = useState(false);
  const [density, setDensity] = useState<TableDensity>('comfortable');
  const [createOpen, setCreateOpen] = useState(false);

  const [drugId, setDrugId] = useState('');
  const [storageLocationId, setStorageLocationId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [initialQuantity, setInitialQuantity] = useState('50');
  const [receiveReason, setReceiveReason] = useState('Initial supplier batch receipt');
  const [createError, setCreateError] = useState<string | null>(null);

  const [stockAction, setStockAction] = useState<{ batch: Batch; type: StockAction } | null>(null);
  const [quantity, setQuantity] = useState('10');
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const batchesQuery = useQuery({
    queryKey: ['admin', 'batches', statusFilter, nearExpiryOnly],
    queryFn: () =>
      inventoryApi.listBatches({
        status: statusFilter || undefined,
        expiringWithinDays: nearExpiryOnly ? 60 : undefined,
        limit: 100,
      }),
  });

  const lowStockQuery = useQuery({
    queryKey: ['admin', 'low-stock'],
    queryFn: () => inventoryApi.getOverview({ lowStockOnly: true, limit: 20 }),
  });

  const drugsQuery = useQuery({
    queryKey: ['admin', 'drugs-for-batches'],
    queryFn: () => drugsApi.list({ limit: 100 }),
  });

  const locationsQuery = useQuery({
    queryKey: ['admin', 'storage-locations'],
    queryFn: inventoryApi.listStorageLocations,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'batches'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'low-stock'] });
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
  };

  const createBatch = useMutation({
    mutationFn: inventoryApi.createBatch,
    onSuccess: (created) => {
      show({ message: `Batch ${created.batchNumber} received with ${plural(created.quantityOnHand, 'unit')}`, tone: 'ok' });
      setCreateOpen(false);
      refresh();
    },
  });

  const stockMutation = useMutation({
    mutationFn: async (payload: { batch: Batch; type: StockAction; quantity: number; reason: string }) => {
      if (payload.type === 'receive') {
        return inventoryApi.receiveStock(payload.batch.id, {
          quantity: payload.quantity,
          reason: payload.reason,
        });
      }
      if (payload.type === 'adjust') {
        return inventoryApi.adjustStock(payload.batch.id, {
          delta: payload.quantity,
          reason: payload.reason,
        });
      }
      return inventoryApi.discardBatch(payload.batch.id, { reason: payload.reason });
    },
    onSuccess: (updated, variables) => {
      show({
        message:
          variables.type === 'discard'
            ? `Discarded the remaining stock in ${updated.batchNumber}`
            : `Recorded the change in ${updated.batchNumber}`,
        tone: 'ok',
      });
      setStockAction(null);
      refresh();
    },
  });

  const drugs = drugsQuery.data?.items ?? [];
  const locations = locationsQuery.data ?? [];
  const selectedDrug = drugs.find((drug) => drug.id === drugId);
  const filteredLocations = selectedDrug?.requiresColdChain
    ? locations.filter((location) => location.locationType === 'REFRIGERATOR')
    : locations;

  const saveBatch = (): boolean => {
    setCreateError(null);
    if (!drugId || !storageLocationId || !batchNumber.trim() || !expiryDate) {
      setCreateError('Choose a drug, a storage location, a batch number, and an expiry date.');
      return false;
    }
    const quantityNumber = Number(initialQuantity);
    if (!Number.isInteger(quantityNumber) || quantityNumber < 0) {
      setCreateError('The starting quantity must be a whole number of 0 or more.');
      return false;
    }
    const location = locations.find((candidate) => candidate.id === storageLocationId);
    createBatch.mutate({
      drugId,
      storageLocationId,
      refrigeratorId: location?.refrigeratorId ?? null,
      batchNumber: batchNumber.trim(),
      expiryDate,
      initialQuantity: quantityNumber,
      receiveReason: receiveReason.trim() || undefined,
    });
    return true;
  };

  const saveStockAction = (): boolean => {
    if (!stockAction) return false;
    setActionError(null);
    if (!reason.trim()) {
      setActionError('Write a reason. It is stored in the stock ledger with your name.');
      return false;
    }
    if (stockAction.type === 'discard') {
      stockMutation.mutate({ batch: stockAction.batch, type: 'discard', quantity: 0, reason: reason.trim() });
      return true;
    }
    const value = Number(quantity);
    if (stockAction.type === 'receive') {
      if (!Number.isInteger(value) || value < 1) {
        setActionError('The quantity to receive must be a whole number of at least 1.');
        return false;
      }
    } else if (!Number.isInteger(value) || value === 0) {
      setActionError('The adjustment must be a whole number, positive or negative, that is not 0.');
      return false;
    }
    stockMutation.mutate({ batch: stockAction.batch, type: stockAction.type, quantity: value, reason: reason.trim() });
    return true;
  };

  const openStockAction = (batch: Batch, type: StockAction) => {
    setQuantity(type === 'adjust' ? '-1' : '20');
    setReason(
      type === 'receive'
        ? 'Supplier restock delivery'
        : type === 'adjust'
          ? 'Stock count variance'
          : 'Expired or damaged lot write-off',
    );
    setActionError(null);
    setStockAction({ batch, type });
  };

  const batches = batchesQuery.data?.items ?? [];
  const lowStockItems = lowStockQuery.data?.items ?? [];

  return (
    <AppShell
      title="Inventory"
      subtitle="Batches, expiry dates, storage, stock counts, and discards for this depot"
    >
      <div className="space-y-4">
        {lowStockItems.length > 0 ? (
          <InlineBanner family="warn">
            {lowStockItems.length === 1
              ? `${lowStockItems[0]!.genericName} is below its reorder level: ${lowStockItems[0]!.totalAvailable} left, reorder at ${lowStockItems[0]!.reorderLevel}.`
              : `${plural(lowStockItems.length, 'drug')} are below their reorder level: ${lowStockItems
                  .map((item) => `${item.genericName}, ${item.totalAvailable} left`)
                  .join('; ')}.`}
          </InlineBanner>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <FilterChipRow label="Filter inventory by status">
              {STATUS_FILTERS.map((status) => (
                <FilterChip
                  key={status || 'all'}
                  label={status === '' ? 'All' : BATCH_STATUS[status].label}
                  selected={statusFilter === status}
                  onClick={() => setStatusFilter(status)}
                />
              ))}
            </FilterChipRow>
            <FilterChip
              label="Expiring within 60 days"
              selected={nearExpiryOnly}
              onClick={() => setNearExpiryOnly((value) => !value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Row density"
              className="inline-flex overflow-hidden rounded-control border border-border"
            >
              {(['comfortable', 'compact'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setDensity(option)}
                  aria-pressed={density === option}
                  className={[
                    'inline-flex h-8 items-center gap-1.5 px-2.5 text-caption',
                    density === option
                      ? 'bg-action-subtle font-medium text-action'
                      : 'bg-surface-panel text-secondary hover:bg-surface-subtle',
                  ].join(' ')}
                >
                  {option === 'comfortable' ? (
                    <LayoutGrid aria-hidden="true" className="h-3.5 w-3.5" />
                  ) : (
                    <List aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                  {option === 'comfortable' ? 'Comfortable' : 'Compact'}
                </button>
              ))}
            </div>

            <Button
              level="primary"
              icon={<PackagePlus aria-hidden="true" className="h-4 w-4" />}
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
            >
              Receive new batch
            </Button>
          </div>
        </div>

        {batchesQuery.isLoading ? (
          <LoadingState label="Loading inventory" />
        ) : batchesQuery.isError ? (
          <ErrorAlert error={batchesQuery.error} onRetry={() => void batchesQuery.refetch()} />
        ) : batches.length === 0 ? (
          <EmptyState
            title="No batches match this filter"
            description="Clear the status filter, or receive a new batch into this depot."
            action={
              <Button level="secondary" onClick={() => setCreateOpen(true)}>
                Receive new batch
              </Button>
            }
          />
        ) : (
          <div className="panel-surface overflow-hidden">
            <DataTable label="Inventory batches">
              <THead>
                <Tr density={density}>
                  <Th>Batch</Th>
                  <Th>Drug</Th>
                  <Th>Location</Th>
                  <Th>Expiry</Th>
                  <Th numeric>On hand</Th>
                  <Th numeric>Reserved</Th>
                  <Th numeric>Available</Th>
                  <Th>Stock</Th>
                  <Th>Status</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </Tr>
              </THead>
              <TBody>
                {batches.map((batch) => {
                  const remaining = daysUntil(batch.expiryDate);
                  return (
                    <Tr key={batch.id} density={density}>
                      <Td mono density={density}>{batch.batchNumber}</Td>
                      <Td density={density}>
                        <p className="font-medium text-primary">{batch.drugName}</p>
                        <p className="font-mono text-caption text-tertiary">{batch.drugSku}</p>
                      </Td>
                      <Td mono density={density}>{batch.storageLocationCode}</Td>
                      <Td density={density}>
                        <span className="tabular-nums">{formatRecordDate(batch.expiryDate)}</span>
                        {remaining > 0 && remaining <= 60 ? (
                          <span className="mt-1 block">
                            <StatusBadge family={remaining <= 14 ? 'danger' : 'warn'}>
                              {plural(remaining, 'day')} left
                            </StatusBadge>
                          </span>
                        ) : remaining <= 0 ? (
                          <span className="mt-1 block">
                            <StatusBadge family="neutral">{plural(0, 'day')} left</StatusBadge>
                          </span>
                        ) : null}
                      </Td>
                      <Td numeric density={density}>{batch.quantityOnHand}</Td>
                      <Td numeric density={density}>{batch.quantityReserved}</Td>
                      <Td numeric density={density} className="font-medium">
                        {batch.availableQuantity}
                      </Td>
                      <Td density={density}>
                        <StockBar
                          available={batch.availableQuantity}
                          reserved={batch.quantityReserved}
                          onHand={batch.quantityOnHand}
                        />
                      </Td>
                      <Td density={density}>
                        <StatusBadge family={BATCH_STATUS[batch.status].family}>
                          {BATCH_STATUS[batch.status].label}
                        </StatusBadge>
                      </Td>
                      <Td density={density}>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            level="secondary"
                            aria-label={`Receive stock into ${batch.batchNumber}`}
                            icon={<PackagePlus aria-hidden="true" className="h-3.5 w-3.5" />}
                            onClick={() => openStockAction(batch, 'receive')}
                          >
                            Receive
                          </Button>
                          <Button
                            level="secondary"
                            aria-label={`Adjust the count for ${batch.batchNumber}`}
                            icon={<SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5" />}
                            onClick={() => openStockAction(batch, 'adjust')}
                          >
                            Adjust
                          </Button>
                          <Button
                            level="secondary"
                            aria-label={`Discard the remaining stock in ${batch.batchNumber}`}
                            icon={<Trash2 aria-hidden="true" className="h-3.5 w-3.5" />}
                            disabled={batch.quantityOnHand <= 0 || batch.quantityReserved > 0}
                            onClick={() => openStockAction(batch, 'discard')}
                          >
                            Discard
                          </Button>
                        </div>
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </DataTable>
          </div>
        )}

        <p className="flex items-center gap-2 text-caption text-tertiary">
          <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" />
          You cannot discard a batch while units are reserved. Release the reservation first.
        </p>
      </div>

      <Dialog
        open={createOpen}
        title="Receive a new batch"
        description="Cold-chain medications must go into a refrigerator location. The receipt is written to the stock ledger."
        onClose={() => setCreateOpen(false)}
        confirmLabel="Receive batch"
        confirmLoading={createBatch.isPending}
        onConfirm={() => {
          saveBatch();
        }}
      >
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            saveBatch();
          }}
          className="space-y-3"
        >
          {createError ? (
            <p role="alert" className="text-caption text-danger">
              {createError}
            </p>
          ) : null}
          <ErrorAlert error={createBatch.error} />

          <FormField label="Medication" required>
            {({ controlId }) => (
              <select
                id={controlId}
                value={drugId}
                onChange={(event) => {
                  setDrugId(event.target.value);
                  setStorageLocationId('');
                }}
                className="h-9 w-full rounded-control border border-border-strong bg-surface-panel px-3 text-body text-primary"
              >
                <option value="">Choose a medication</option>
                {drugs.map((drug) => (
                  <option key={drug.id} value={drug.id}>
                    {drug.genericName}, {DRUG_FORM[drug.form]} {drug.strength}
                    {drug.requiresColdChain ? ', cold chain' : ''}
                  </option>
                ))}
              </select>
            )}
          </FormField>

          <FormField
            label="Storage location"
            required
            helper={selectedDrug?.requiresColdChain ? 'This medication must go into a refrigerator.' : undefined}
          >
            {({ controlId }) => (
              <select
                id={controlId}
                value={storageLocationId}
                onChange={(event) => setStorageLocationId(event.target.value)}
                className="h-9 w-full rounded-control border border-border-strong bg-surface-panel px-3 text-body text-primary"
              >
                <option value="">Choose a location</option>
                {filteredLocations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.code}, {STORAGE_LOCATION_TYPE[location.locationType]}
                  </option>
                ))}
              </select>
            )}
          </FormField>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Batch number" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  value={batchNumber}
                  onChange={(event) => setBatchNumber(event.target.value)}
                  placeholder="LOT-2026-099"
                  className="font-mono"
                />
              )}
            </FormField>
            <FormField label="Expiry date" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="date"
                  value={expiryDate}
                  onChange={(event) => setExpiryDate(event.target.value)}
                />
              )}
            </FormField>
            <FormField label="Starting quantity" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="number"
                  min={0}
                  value={initialQuantity}
                  onChange={(event) => setInitialQuantity(event.target.value)}
                  className="tabular-nums"
                />
              )}
            </FormField>
          </div>

          <FormField label="Reason for the stock ledger" required>
            {({ controlId }) => (
              <TextInput
                id={controlId}
                value={receiveReason}
                onChange={(event) => setReceiveReason(event.target.value)}
              />
            )}
          </FormField>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(stockAction)}
        title={
          stockAction ? `${ACTION_TITLE[stockAction.type]}, batch ${stockAction.batch.batchNumber}` : ''
        }
        description={
          stockAction?.type === 'discard'
            ? `Discarding removes the ${stockAction.batch.quantityOnHand} units left in this batch. This cannot be undone.`
            : 'Every stock change is written to the stock ledger with your name and this reason.'
        }
        onClose={() => setStockAction(null)}
        confirmLabel={stockAction ? ACTION_VERB[stockAction.type] : 'Confirm'}
        confirmLevel={stockAction?.type === 'discard' ? 'destructive' : 'primary'}
        confirmLoading={stockMutation.isPending}
        onConfirm={() => {
          saveStockAction();
        }}
      >
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            saveStockAction();
          }}
          className="space-y-3"
        >
          {actionError ? (
            <p role="alert" className="text-caption text-danger">
              {actionError}
            </p>
          ) : null}
          <ErrorAlert error={stockMutation.error} />

          {stockAction && stockAction.type !== 'discard' ? (
            <FormField
              label={stockAction.type === 'receive' ? 'Quantity to add' : 'Adjustment, for example -2 or 5'}
              required
            >
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="number"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  className="tabular-nums"
                />
              )}
            </FormField>
          ) : null}

          <FormField label="Reason" required>
            {({ controlId }) => (
              <textarea
                id={controlId}
                rows={2}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className="w-full rounded-control border border-border-strong bg-surface-panel px-3 py-2 text-body text-primary"
              />
            )}
          </FormField>
        </form>
      </Dialog>
    </AppShell>
  );
}
