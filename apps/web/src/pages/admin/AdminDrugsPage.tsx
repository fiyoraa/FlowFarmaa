import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, PowerOff, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { drugsApi } from '../../api/endpoints';
import type { Drug, DrugForm } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Modal } from '../../components/ui/Modal';
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  SuccessBanner,
} from '../../components/ui/StateFeedback';
import { Badge } from '../../components/ui/StatusBadge';

const DRUG_FORMS: DrugForm[] = [
  'TABLET',
  'CAPSULE',
  'SYRUP',
  'INJECTION',
  'VIAL_PEN',
  'INHALER',
  'TOPICAL',
];

interface DrugFormState {
  sku: string;
  genericName: string;
  form: DrugForm;
  strength: string;
  unit: string;
  drugClass: string;
  isControlled: boolean;
  maxControlledQuantity: string;
  requiresColdChain: boolean;
  reorderLevel: string;
  unitPrice: string;
}

const INITIAL_FORM: DrugFormState = {
  sku: '',
  genericName: '',
  form: 'TABLET',
  strength: '',
  unit: 'tablet',
  drugClass: '',
  isControlled: false,
  maxControlledQuantity: '',
  requiresColdChain: false,
  reorderLevel: '20',
  unitPrice: '0',
};

export function AdminDrugsPage() {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [controlledOnly, setControlledOnly] = useState(false);
  const [coldChainOnly, setColdChainOnly] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDrug, setEditingDrug] = useState<Drug | null>(null);
  const [formState, setFormState] = useState<DrugFormState>(INITIAL_FORM);
  const [formValidationError, setFormValidationError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const drugsQuery = useQuery({
    queryKey: ['admin', 'drugs', search, controlledOnly, coldChainOnly, includeInactive],
    queryFn: () =>
      drugsApi.list({
        search: search.trim() || undefined,
        isControlled: controlledOnly ? true : undefined,
        requiresColdChain: coldChainOnly ? true : undefined,
        includeInactive,
        limit: 100,
      }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'drugs'] });
    void queryClient.invalidateQueries({ queryKey: ['drugs'] });
  };

  const createMutation = useMutation({
    mutationFn: drugsApi.create,
    onSuccess: (created) => {
      setBannerMessage(`Added ${created.genericName} (${created.sku}) to the formulary.`);
      setModalOpen(false);
      invalidate();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof drugsApi.update>[1] }) =>
      drugsApi.update(id, payload),
    onSuccess: (updated) => {
      setBannerMessage(`Updated ${updated.genericName} (${updated.sku}).`);
      setModalOpen(false);
      invalidate();
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: drugsApi.deactivate,
    onSuccess: (updated) => {
      setBannerMessage(`Deactivated ${updated.genericName}.`);
      invalidate();
    },
  });

  const openCreateModal = () => {
    setEditingDrug(null);
    setFormState(INITIAL_FORM);
    setFormValidationError(null);
    setModalOpen(true);
  };

  const openEditModal = (drug: Drug) => {
    setEditingDrug(drug);
    setFormState({
      sku: drug.sku,
      genericName: drug.genericName,
      form: drug.form,
      strength: drug.strength,
      unit: drug.unit,
      drugClass: drug.drugClass,
      isControlled: drug.isControlled,
      maxControlledQuantity:
        drug.maxControlledQuantity !== null ? String(drug.maxControlledQuantity) : '',
      requiresColdChain: drug.requiresColdChain,
      reorderLevel: String(drug.reorderLevel),
      unitPrice: drug.unitPrice,
    });
    setFormValidationError(null);
    setModalOpen(true);
  };

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    setFormValidationError(null);

    if (
      !formState.sku.trim() ||
      !formState.genericName.trim() ||
      !formState.strength.trim() ||
      !formState.unit.trim() ||
      !formState.drugClass.trim()
    ) {
      setFormValidationError('SKU, generic name, strength, unit, and drug class are required.');
      return;
    }

    const reorderLevel = Number(formState.reorderLevel);
    const unitPrice = Number(formState.unitPrice);
    if (!Number.isInteger(reorderLevel) || reorderLevel < 0) {
      setFormValidationError('Reorder level must be a non-negative integer.');
      return;
    }
    if (Number.isNaN(unitPrice) || unitPrice < 0) {
      setFormValidationError('Unit price must be 0 or greater.');
      return;
    }

    let maxControlledQuantity: number | null = null;
    if (formState.isControlled && formState.maxControlledQuantity.trim()) {
      maxControlledQuantity = Number(formState.maxControlledQuantity);
      if (!Number.isInteger(maxControlledQuantity) || maxControlledQuantity < 1) {
        setFormValidationError('Controlled quantity cap must be an integer >= 1.');
        return;
      }
    }

    const payload = {
      sku: formState.sku.trim(),
      genericName: formState.genericName.trim(),
      form: formState.form,
      strength: formState.strength.trim(),
      unit: formState.unit.trim(),
      drugClass: formState.drugClass.trim(),
      isControlled: formState.isControlled,
      maxControlledQuantity: formState.isControlled ? maxControlledQuantity : null,
      requiresColdChain: formState.requiresColdChain,
      reorderLevel,
      unitPrice,
    };

    if (editingDrug) {
      updateMutation.mutate({ id: editingDrug.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const items = drugsQuery.data?.items ?? [];

  return (
    <AppShell
      title="Drug Formulary Management"
      subtitle="Manage outpatient medications, controlled caps, cold-chain flags, and reorder thresholds"
    >
      <div className="space-y-5">
        <SuccessBanner message={bannerMessage} onDismiss={() => setBannerMessage(null)} />
        <ErrorAlert error={deactivateMutation.error} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                aria-label="Search formulary"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, name, class..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-[#243636] dark:bg-[#131D1D]"
              />
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={controlledOnly}
                onChange={(e) => setControlledOnly(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              Controlled only
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={coldChainOnly}
                onChange={(e) => setColdChainOnly(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              Cold chain only
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              Show inactive
            </label>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950"
          >
            <Plus className="h-4 w-4" />
            Add medication
          </button>
        </div>

        {drugsQuery.isLoading ? (
          <LoadingState label="Loading drug formulary..." />
        ) : drugsQuery.isError ? (
          <ErrorAlert error={drugsQuery.error} onRetry={() => void drugsQuery.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No medications match your filter"
            description="Adjust the search text or add a new drug to the formulary."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-[#1E2E2E] dark:bg-[#0D1414] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">SKU</th>
                    <th className="px-4 py-3 font-medium">Medication</th>
                    <th className="px-4 py-3 font-medium">Flags</th>
                    <th className="px-4 py-3 font-medium">Reorder</th>
                    <th className="px-4 py-3 font-medium">Price (IDR)</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E2E2E]">
                  {items.map((drug) => (
                    <tr key={drug.id} className="hover:bg-slate-50/70 dark:hover:bg-[#1A2828]/40">
                      <td className="px-4 py-3 font-mono text-xs">{drug.sku}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {drug.genericName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {drug.form} · {drug.strength} ({drug.unit}) · {drug.drugClass}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {drug.isControlled ? (
                            <Badge
                              label={`Controlled${drug.maxControlledQuantity ? ` max ${drug.maxControlledQuantity}` : ''}`}
                              variant="amber"
                            />
                          ) : null}
                          {drug.requiresColdChain ? (
                            <Badge label="Cold chain" variant="sky" />
                          ) : null}
                          {!drug.isActive ? <Badge label="Inactive" variant="slate" /> : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{drug.reorderLevel}</td>
                      <td className="px-4 py-3 font-mono text-xs">{drug.unitPrice}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(drug)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-[#243636]"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          {drug.isActive ? (
                            <button
                              type="button"
                              disabled={deactivateMutation.isPending}
                              onClick={() => deactivateMutation.mutate(drug.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300"
                            >
                              <PowerOff className="h-3 w-3" />
                              Deactivate
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editingDrug ? `Edit ${editingDrug.genericName}` : 'Add new formulary medication'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {formValidationError ? (
            <div className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              {formValidationError}
            </div>
          ) : null}
          <ErrorAlert error={createMutation.error || updateMutation.error} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="drug-sku" className="block text-xs font-medium">
                SKU
              </label>
              <input
                id="drug-sku"
                type="text"
                value={formState.sku}
                onChange={(e) => setFormState((s) => ({ ...s, sku: e.target.value }))}
                placeholder="FF-STD-099"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="drug-name" className="block text-xs font-medium">
                Generic name
              </label>
              <input
                id="drug-name"
                type="text"
                value={formState.genericName}
                onChange={(e) => setFormState((s) => ({ ...s, genericName: e.target.value }))}
                placeholder="Loratadine-F"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="drug-form" className="block text-xs font-medium">
                Form
              </label>
              <select
                id="drug-form"
                value={formState.form}
                onChange={(e) => setFormState((s) => ({ ...s, form: e.target.value as DrugForm }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              >
                {DRUG_FORMS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="drug-strength" className="block text-xs font-medium">
                Strength
              </label>
              <input
                id="drug-strength"
                type="text"
                value={formState.strength}
                onChange={(e) => setFormState((s) => ({ ...s, strength: e.target.value }))}
                placeholder="10 mg"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="drug-unit" className="block text-xs font-medium">
                Unit
              </label>
              <input
                id="drug-unit"
                type="text"
                value={formState.unit}
                onChange={(e) => setFormState((s) => ({ ...s, unit: e.target.value }))}
                placeholder="tablet"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="drug-class" className="block text-xs font-medium">
                Drug class
              </label>
              <input
                id="drug-class"
                type="text"
                value={formState.drugClass}
                onChange={(e) => setFormState((s) => ({ ...s, drugClass: e.target.value }))}
                placeholder="ANTIHISTAMINE"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="drug-reorder" className="block text-xs font-medium">
                Reorder level
              </label>
              <input
                id="drug-reorder"
                type="number"
                min={0}
                value={formState.reorderLevel}
                onChange={(e) => setFormState((s) => ({ ...s, reorderLevel: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="drug-price" className="block text-xs font-medium">
                Unit price
              </label>
              <input
                id="drug-price"
                type="number"
                min={0}
                step="0.01"
                value={formState.unitPrice}
                onChange={(e) => setFormState((s) => ({ ...s, unitPrice: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-[#243636]">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={formState.requiresColdChain}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, requiresColdChain: e.target.checked }))
                }
              />
              Requires cold-chain refrigeration (2–8 °C)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={formState.isControlled}
                onChange={(e) => setFormState((s) => ({ ...s, isControlled: e.target.checked }))}
              />
              Controlled drug (requires dual-pharmacist approval)
            </label>
            {formState.isControlled ? (
              <div className="pt-1">
                <label htmlFor="drug-max-ctrl" className="block text-xs font-medium">
                  Max quantity per prescription (optional)
                </label>
                <input
                  id="drug-max-ctrl"
                  type="number"
                  min={1}
                  value={formState.maxControlledQuantity}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, maxControlledQuantity: e.target.value }))
                  }
                  className="mt-1 w-40 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
                />
              </div>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm dark:border-[#243636]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {createMutation.isPending || updateMutation.isPending ? 'Saving...' : 'Save drug'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
