import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Boxes, PackagePlus, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { drugsApi, inventoryApi } from '../../api/endpoints';
import type { Batch, BatchStatus } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Modal } from '../../components/ui/Modal';
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  SuccessBanner,
} from '../../components/ui/StateFeedback';
import { Badge, BatchStatusBadge } from '../../components/ui/StatusBadge';

type StockActionType = 'receive' | 'adjust' | 'discard';

export function AdminBatchesPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<'' | BatchStatus>('');
  const [nearExpiryOnly, setNearExpiryOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  // Create batch state
  const [drugId, setDrugId] = useState('');
  const [storageLocationId, setStorageLocationId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [initialQuantity, setInitialQuantity] = useState('50');
  const [receiveReason, setReceiveReason] = useState('Initial supplier batch receipt');
  const [createValidationError, setCreateValidationError] = useState<string | null>(null);

  // Receive / Adjust / Discard modal state
  const [stockModal, setStockModal] = useState<{ batch: Batch; type: StockActionType } | null>(
    null,
  );
  const [qtyOrDelta, setQtyOrDelta] = useState('10');
  const [actionReason, setActionReason] = useState('');
  const [actionValidationError, setActionValidationError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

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

  const refreshInventory = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'batches'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'low-stock'] });
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
  };

  const createBatchMutation = useMutation({
    mutationFn: inventoryApi.createBatch,
    onSuccess: (created) => {
      setBannerMessage(`Created batch ${created.batchNumber} (${created.quantityOnHand} on hand).`);
      setCreateOpen(false);
      refreshInventory();
    },
  });

  const receiveMutation = useMutation({
    mutationFn: ({ id, quantity, reason }: { id: string; quantity: number; reason: string }) =>
      inventoryApi.receiveStock(id, { quantity, reason }),
    onSuccess: (updated) => {
      setBannerMessage(`Received stock into ${updated.batchNumber}.`);
      setStockModal(null);
      refreshInventory();
    },
  });

  const adjustMutation = useMutation({
    mutationFn: ({ id, delta, reason }: { id: string; delta: number; reason: string }) =>
      inventoryApi.adjustStock(id, { delta, reason }),
    onSuccess: (updated) => {
      setBannerMessage(`Stock opname adjustment recorded on ${updated.batchNumber}.`);
      setStockModal(null);
      refreshInventory();
    },
  });

  const discardMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      inventoryApi.discardBatch(id, { reason }),
    onSuccess: (updated) => {
      setBannerMessage(`Discarded remaining stock in ${updated.batchNumber}.`);
      setStockModal(null);
      refreshInventory();
    },
  });

  const drugs = drugsQuery.data?.items ?? [];
  const locations = locationsQuery.data ?? [];
  const selectedDrug = drugs.find((d) => d.id === drugId);
  const filteredLocations = selectedDrug?.requiresColdChain
    ? locations.filter((loc) => loc.locationType === 'REFRIGERATOR' && Boolean(loc.refrigeratorId))
    : locations;

  const handleCreateBatch = (event: FormEvent) => {
    event.preventDefault();
    setCreateValidationError(null);
    if (!drugId || !storageLocationId || !batchNumber.trim() || !expiryDate) {
      setCreateValidationError(
        'Drug, storage location, batch number, and expiry date are required.',
      );
      return;
    }
    const qty = Number(initialQuantity);
    if (!Number.isInteger(qty) || qty < 0) {
      setCreateValidationError('Initial quantity must be a whole number >= 0.');
      return;
    }

    const loc = locations.find((l) => l.id === storageLocationId);
    createBatchMutation.mutate({
      drugId,
      storageLocationId,
      refrigeratorId: loc?.refrigeratorId ?? null,
      batchNumber: batchNumber.trim(),
      expiryDate,
      initialQuantity: qty,
      receiveReason: receiveReason.trim() || undefined,
    });
  };

  const handleStockAction = (event: FormEvent) => {
    event.preventDefault();
    setActionValidationError(null);
    if (!stockModal) return;

    if (!actionReason.trim()) {
      setActionValidationError('Provide a documented reason for the stock ledger.');
      return;
    }

    if (stockModal.type === 'discard') {
      discardMutation.mutate({ id: stockModal.batch.id, reason: actionReason.trim() });
      return;
    }

    const num = Number(qtyOrDelta);
    if (stockModal.type === 'receive') {
      if (!Number.isInteger(num) || num < 1) {
        setActionValidationError('Receive quantity must be a whole number >= 1.');
        return;
      }
      receiveMutation.mutate({
        id: stockModal.batch.id,
        quantity: num,
        reason: actionReason.trim(),
      });
    } else {
      if (!Number.isInteger(num) || num === 0) {
        setActionValidationError('Adjustment delta must be a non-zero integer (+ or -).');
        return;
      }
      adjustMutation.mutate({
        id: stockModal.batch.id,
        delta: num,
        reason: actionReason.trim(),
      });
    }
  };

  const batches = batchesQuery.data?.items ?? [];
  const lowStockItems = lowStockQuery.data?.items ?? [];

  return (
    <AppShell
      title="Inventory & Batch Tracking"
      subtitle="Manage lot expiry dates, refrigerator placement, receiving, stock opname, and discards"
    >
      <div className="space-y-5">
        <SuccessBanner message={bannerMessage} onDismiss={() => setBannerMessage(null)} />

        {lowStockItems.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span>
                <strong>Low stock alert ({lowStockItems.length}):</strong>{' '}
                {lowStockItems
                  .map((i) => `${i.genericName} (${i.totalAvailable}/${i.reorderLevel})`)
                  .join(', ')}
              </span>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['', 'AVAILABLE', 'QUARANTINED', 'EXPIRED', 'DEPLETED'] as const).map((status) => (
              <button
                key={status || 'ALL'}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === status
                    ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                    : 'border border-slate-200 bg-white text-slate-700 dark:border-[#1E2E2E] dark:bg-[#131D1D] dark:text-slate-300'
                }`}
              >
                {status || 'All statuses'}
              </button>
            ))}

            <label className="ml-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={nearExpiryOnly}
                onChange={(e) => setNearExpiryOnly(e.target.checked)}
              />
              Expiring ≤ 60 days
            </label>
          </div>

          <button
            type="button"
            onClick={() => {
              setCreateValidationError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950"
          >
            <Plus className="h-4 w-4" />
            Receive new batch
          </button>
        </div>

        {batchesQuery.isLoading ? (
          <LoadingState label="Loading inventory batches..." />
        ) : batchesQuery.isError ? (
          <ErrorAlert error={batchesQuery.error} onRetry={() => void batchesQuery.refetch()} />
        ) : batches.length === 0 ? (
          <EmptyState
            title="No batches found"
            description="No stock batches match the selected filters."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-[#1E2E2E] dark:bg-[#0D1414] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Batch #</th>
                    <th className="px-4 py-3 font-medium">Medication</th>
                    <th className="px-4 py-3 font-medium">Location</th>
                    <th className="px-4 py-3 font-medium">Expiry</th>
                    <th className="px-4 py-3 font-medium">On hand / Res / Avail</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E2E2E]">
                  {batches.map((batch) => {
                    const daysLeft = Math.ceil(
                      (new Date(batch.expiryDate).getTime() - Date.now()) / 86_400_000,
                    );
                    return (
                      <tr
                        key={batch.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-[#1A2828]/40"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                          {batch.batchNumber}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900 dark:text-white">
                            {batch.drugName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">{batch.drugSku}</p>
                        </td>
                        <td className="px-4 py-3 text-xs">{batch.storageLocationCode}</td>
                        <td className="px-4 py-3 font-mono text-xs">
                          <span>{batch.expiryDate.slice(0, 10)}</span>
                          {daysLeft > 0 && daysLeft <= 60 ? (
                            <span className="ml-1.5">
                              <Badge label={`${daysLeft}d`} variant="amber" />
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">
                          {batch.quantityOnHand} / {batch.quantityReserved} /{' '}
                          <strong className="text-teal-700 dark:text-teal-300">
                            {batch.availableQuantity}
                          </strong>
                        </td>
                        <td className="px-4 py-3">
                          <BatchStatusBadge status={batch.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setQtyOrDelta('20');
                                setActionReason('Supplier restock delivery');
                                setActionValidationError(null);
                                setStockModal({ batch, type: 'receive' });
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium hover:bg-slate-100 dark:border-[#243636]"
                            >
                              <PackagePlus className="h-3 w-3" /> Receive
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setQtyOrDelta('-1');
                                setActionReason('Monthly stock opname count variance');
                                setActionValidationError(null);
                                setStockModal({ batch, type: 'adjust' });
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium hover:bg-slate-100 dark:border-[#243636]"
                            >
                              <SlidersHorizontal className="h-3 w-3" /> Adjust
                            </button>
                            <button
                              type="button"
                              disabled={batch.quantityOnHand <= 0 || batch.quantityReserved > 0}
                              title={
                                batch.quantityReserved > 0
                                  ? 'Cannot discard while units are reserved'
                                  : undefined
                              }
                              onClick={() => {
                                setActionReason('Expired or damaged lot write-off');
                                setActionValidationError(null);
                                setStockModal({ batch, type: 'discard' });
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-900/60 dark:text-rose-300"
                            >
                              <Trash2 className="h-3 w-3" /> Discard
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Create Batch Modal */}
      <Modal
        open={createOpen}
        title="Receive new inventory batch"
        description="Cold-chain medications must be assigned to an active refrigerator location."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreateBatch} className="space-y-3.5">
          {createValidationError ? (
            <div className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              {createValidationError}
            </div>
          ) : null}
          <ErrorAlert error={createBatchMutation.error} />

          <div>
            <label htmlFor="batch-drug" className="block text-xs font-medium">
              Medication
            </label>
            <select
              id="batch-drug"
              value={drugId}
              onChange={(e) => {
                setDrugId(e.target.value);
                setStorageLocationId('');
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            >
              <option value="">Select medication...</option>
              {drugs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.genericName} ({d.strength}) {d.requiresColdChain ? '[Cold Chain]' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="batch-loc" className="block text-xs font-medium">
              Storage location {selectedDrug?.requiresColdChain ? '(Refrigerator required)' : ''}
            </label>
            <select
              id="batch-loc"
              value={storageLocationId}
              onChange={(e) => setStorageLocationId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            >
              <option value="">Select location...</option>
              {filteredLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.code} — {loc.name} ({loc.locationType})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="batch-no" className="block text-xs font-medium">
                Batch number
              </label>
              <input
                id="batch-no"
                type="text"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                placeholder="LOT-2026-099"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="batch-exp" className="block text-xs font-medium">
                Expiry date
              </label>
              <input
                id="batch-exp"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="batch-qty" className="block text-xs font-medium">
                Initial quantity
              </label>
              <input
                id="batch-qty"
                type="number"
                min={0}
                value={initialQuantity}
                onChange={(e) => setInitialQuantity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="batch-reason" className="block text-xs font-medium">
              Ledger receipt reason
            </label>
            <input
              id="batch-reason"
              type="text"
              value={receiveReason}
              onChange={(e) => setReceiveReason(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm dark:border-[#243636]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createBatchMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              <Boxes className="h-4 w-4" />
              {createBatchMutation.isPending ? 'Saving...' : 'Create batch'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock Action Modal (Receive / Adjust / Discard) */}
      <Modal
        open={Boolean(stockModal)}
        title={
          stockModal
            ? `${stockModal.type === 'receive' ? 'Receive stock' : stockModal.type === 'adjust' ? 'Stock opname adjustment' : 'Discard remaining stock'} — ${stockModal.batch.batchNumber}`
            : ''
        }
        description="Every stock mutation appends an immutable entry to stock_ledger."
        onClose={() => setStockModal(null)}
      >
        <form onSubmit={handleStockAction} className="space-y-4">
          {actionValidationError ? (
            <div className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              {actionValidationError}
            </div>
          ) : null}
          <ErrorAlert
            error={receiveMutation.error || adjustMutation.error || discardMutation.error}
          />

          {stockModal && stockModal.type !== 'discard' ? (
            <div>
              <label htmlFor="stock-qty-input" className="block text-xs font-medium">
                {stockModal.type === 'receive'
                  ? 'Quantity to add (positive integer)'
                  : 'Signed adjustment delta (e.g., -2 or +5)'}
              </label>
              <input
                id="stock-qty-input"
                type="number"
                value={qtyOrDelta}
                onChange={(e) => setQtyOrDelta(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="stock-action-reason" className="block text-xs font-medium">
              Audit / ledger reason
            </label>
            <textarea
              id="stock-action-reason"
              rows={2}
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStockModal(null)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm dark:border-[#243636]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                receiveMutation.isPending || adjustMutation.isPending || discardMutation.isPending
              }
              className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
                stockModal?.type === 'discard'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-teal-600 hover:bg-teal-700'
              }`}
            >
              Confirm movement
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
