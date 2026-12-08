import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, PowerOff, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { drugsApi } from '../../api/endpoints';
import type { Drug, DrugForm } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { DataTable, TBody, Td, Th, THead, Tr, TableEmptyRow } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { FormField, Select, TextInput } from '../../components/ui/FormField';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/Toast';
import { DRUG_FORM } from '../../lib/labels';

const DRUG_FORMS: DrugForm[] = ['TABLET', 'CAPSULE', 'SYRUP', 'INJECTION', 'VIAL_PEN', 'INHALER', 'TOPICAL'];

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

function formatIdr(amount: string | number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(amount));
}

export function AdminDrugsPage() {
  const queryClient = useQueryClient();
  const { show } = useToast();

  const [search, setSearch] = useState('');
  const [controlledOnly, setControlledOnly] = useState(false);
  const [coldChainOnly, setColdChainOnly] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Drug | null>(null);
  const [form, setForm] = useState<DrugFormState>(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Drug | null>(null);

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

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'drugs'] });
    void queryClient.invalidateQueries({ queryKey: ['drugs'] });
  };

  const createMutation = useMutation({
    mutationFn: drugsApi.create,
    onSuccess: (created) => {
      show({
        message: `Added ${created.genericName} (${created.sku}) to the formulary`,
        tone: 'ok',
      });
      setDialogOpen(false);
      refresh();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof drugsApi.update>[1] }) =>
      drugsApi.update(id, payload),
    onSuccess: (updated) => {
      show({ message: `Saved changes to ${updated.genericName}`, tone: 'ok' });
      setDialogOpen(false);
      refresh();
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: drugsApi.deactivate,
    onSuccess: (updated) => {
      show({
        message: `Deactivated ${updated.genericName}. It can no longer be prescribed`,
        tone: 'ok',
      });
      setDeactivateTarget(null);
      refresh();
    },
  });

  const openCreate = () => {
    setEditing(null);
    setForm(INITIAL_FORM);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (drug: Drug) => {
    setEditing(drug);
    setForm({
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
    setFormError(null);
    setDialogOpen(true);
  };

  /** Validates, then saves. Returns false when a message has been set instead. */
  const save = (): boolean => {
    setFormError(null);

    if (
      !form.sku.trim() ||
      !form.genericName.trim() ||
      !form.strength.trim() ||
      !form.unit.trim() ||
      !form.drugClass.trim()
    ) {
      setFormError('Fill in the SKU, generic name, strength, unit, and drug class.');
      return false;
    }

    const reorderLevel = Number(form.reorderLevel);
    const unitPrice = Number(form.unitPrice);
    if (!Number.isInteger(reorderLevel) || reorderLevel < 0) {
      setFormError('Reorder level must be a whole number of 0 or more.');
      return false;
    }
    if (Number.isNaN(unitPrice) || unitPrice < 0) {
      setFormError('Unit price must be 0 or more.');
      return false;
    }

    let maxControlledQuantity: number | null = null;
    if (form.isControlled && form.maxControlledQuantity.trim()) {
      maxControlledQuantity = Number(form.maxControlledQuantity);
      if (!Number.isInteger(maxControlledQuantity) || maxControlledQuantity < 1) {
        setFormError('The controlled quantity cap must be a whole number of at least 1.');
        return false;
      }
    }

    const payload = {
      sku: form.sku.trim(),
      genericName: form.genericName.trim(),
      form: form.form,
      strength: form.strength.trim(),
      unit: form.unit.trim(),
      drugClass: form.drugClass.trim(),
      isControlled: form.isControlled,
      maxControlledQuantity: form.isControlled ? maxControlledQuantity : null,
      requiresColdChain: form.requiresColdChain,
      reorderLevel,
      unitPrice,
    };

    if (editing) {
      updateMutation.mutate({ id: editing.id, payload });
    } else {
      createMutation.mutate(payload);
    }
    return true;
  };

  const items = drugsQuery.data?.items ?? [];

  return (
    <AppShell
      title="Drug formulary"
      subtitle="Medications, controlled caps, cold-chain flags, and reorder levels for this depot"
    >
      <div className="space-y-4">
        <ErrorAlert error={deactivateMutation.error} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tertiary"
              />
              <input
                type="search"
                aria-label="Search the formulary"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="SKU, name, or drug class"
                className="h-9 w-56 rounded-control border border-border-strong bg-surface-panel pl-field-icon pr-3 text-body text-primary placeholder:text-tertiary"
              />
            </div>
            <FilterChipRow label="Filter the formulary">
              <FilterChip
                label="Controlled"
                selected={controlledOnly}
                onClick={() => setControlledOnly((value) => !value)}
              />
              <FilterChip
                label="Cold chain"
                selected={coldChainOnly}
                onClick={() => setColdChainOnly((value) => !value)}
              />
              <FilterChip
                label="Include inactive"
                selected={includeInactive}
                onClick={() => setIncludeInactive((value) => !value)}
              />
            </FilterChipRow>
          </div>

          <Button
            level="primary"
            icon={<Plus aria-hidden="true" className="h-4 w-4" />}
            onClick={openCreate}
          >
            Add medication
          </Button>
        </div>

        {drugsQuery.isLoading ? (
          <LoadingState label="Loading the formulary" />
        ) : drugsQuery.isError ? (
          <ErrorAlert error={drugsQuery.error} onRetry={() => void drugsQuery.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No medications match these filters"
            description="Clear the search or filters, or add a new medication to the formulary."
            illustration="blister"
            action={
              <Button level="secondary" onClick={openCreate}>
                Add medication
              </Button>
            }
          />
        ) : (
          <DataTable label="Formulary medications">
            <THead>
              <Tr>
                <Th>SKU</Th>
                <Th>Medication</Th>
                <Th>Flags</Th>
                <Th numeric>Reorder level</Th>
                <Th numeric>Unit price</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </Tr>
            </THead>
            <TBody>
              {items.length === 0 ? (
                <TableEmptyRow colSpan={6}>No medications match these filters.</TableEmptyRow>
              ) : (
                items.map((drug) => (
                  <Tr key={drug.id}>
                    <Td mono>{drug.sku}</Td>
                    <Td>
                      <p className="font-medium text-primary">{drug.genericName}</p>
                      <p className="text-caption text-tertiary">
                        {DRUG_FORM[drug.form]}, {drug.strength} ({drug.unit}), {drug.drugClass}
                      </p>
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {drug.isControlled ? (
                          <StatusBadge family="warn">
                            {drug.maxControlledQuantity
                              ? `Controlled, max ${drug.maxControlledQuantity}`
                              : 'Controlled'}
                          </StatusBadge>
                        ) : null}
                        {drug.requiresColdChain ? (
                          <StatusBadge family="neutral">Cold chain</StatusBadge>
                        ) : null}
                        {!drug.isActive ? <StatusBadge family="neutral">Inactive</StatusBadge> : null}
                      </div>
                    </Td>
                    <Td numeric>{drug.reorderLevel}</Td>
                    <Td numeric>{formatIdr(drug.unitPrice)}</Td>
                    <Td>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button level="secondary" icon={<Pencil aria-hidden="true" className="h-3.5 w-3.5" />} onClick={() => openEdit(drug)}>
                          Edit {drug.genericName}
                        </Button>
                        {drug.isActive ? (
                          <Button
                            level="secondary"
                            icon={<PowerOff aria-hidden="true" className="h-3.5 w-3.5" />}
                            disabled={deactivateMutation.isPending}
                            onClick={() => setDeactivateTarget(drug)}
                          >
                            Deactivate {drug.genericName}
                          </Button>
                        ) : null}
                      </div>
                    </Td>
                  </Tr>
                ))
              )}
            </TBody>
          </DataTable>
        )}
      </div>

      <Dialog
        open={dialogOpen}
        title={editing ? `Edit ${editing.genericName}` : 'Add a medication'}
        description={
          editing
            ? 'Changes apply to new prescriptions. Stock already on the shelf is unchanged.'
            : 'This adds the medication to the formulary. Receive stock before it can be prescribed.'
        }
        onClose={() => setDialogOpen(false)}
        confirmLabel={editing ? 'Save medication' : 'Add medication'}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
        onConfirm={() => {
          save();
        }}
      >
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            save();
          }}
          className="space-y-3"
        >
          {formError ? (
            <p role="alert" className="text-caption text-danger">
              {formError}
            </p>
          ) : null}
          <ErrorAlert error={createMutation.error || updateMutation.error} />

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="SKU" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  value={form.sku}
                  onChange={(event) => setForm((state) => ({ ...state, sku: event.target.value }))}
                  placeholder="FF-STD-099"
                  className="font-mono"
                />
              )}
            </FormField>
            <FormField label="Generic name" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  value={form.genericName}
                  onChange={(event) =>
                    setForm((state) => ({ ...state, genericName: event.target.value }))
                  }
                  placeholder="Loratadine-F"
                />
              )}
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Form" required>
              {({ controlId }) => (
                <Select
                  id={controlId}
                  value={form.form}
                  onChange={(event) =>
                    setForm((state) => ({ ...state, form: event.target.value as DrugForm }))
                  }
                >
                  {DRUG_FORMS.map((drugForm) => (
                    <option key={drugForm} value={drugForm}>
                      {DRUG_FORM[drugForm]}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField label="Strength" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  value={form.strength}
                  onChange={(event) =>
                    setForm((state) => ({ ...state, strength: event.target.value }))
                  }
                  placeholder="10 mg"
                />
              )}
            </FormField>
            <FormField label="Unit" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  value={form.unit}
                  onChange={(event) => setForm((state) => ({ ...state, unit: event.target.value }))}
                  placeholder="tablet"
                />
              )}
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Drug class" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  value={form.drugClass}
                  onChange={(event) =>
                    setForm((state) => ({ ...state, drugClass: event.target.value }))
                  }
                  placeholder="Antihistamine"
                />
              )}
            </FormField>
            <FormField label="Reorder level" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="number"
                  min={0}
                  value={form.reorderLevel}
                  onChange={(event) =>
                    setForm((state) => ({ ...state, reorderLevel: event.target.value }))
                  }
                  className="tabular-nums"
                />
              )}
            </FormField>
            <FormField label="Unit price" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.unitPrice}
                  onChange={(event) =>
                    setForm((state) => ({ ...state, unitPrice: event.target.value }))
                  }
                  className="tabular-nums"
                />
              )}
            </FormField>
          </div>

          <fieldset className="space-y-1 rounded-control border border-border p-3">
            <legend className="px-1 text-caption text-secondary">Handling</legend>
            <label className="flex min-h-[36px] items-center gap-2 text-body text-primary">
              <input
                type="checkbox"
                checked={form.requiresColdChain}
                onChange={(event) =>
                  setForm((state) => ({ ...state, requiresColdChain: event.target.checked }))
                }
                className="h-4 w-4 rounded border-border-strong"
              />
              Keep refrigerated between 2 and 8 °C
            </label>
            <label className="flex min-h-[36px] items-center gap-2 text-body text-primary">
              <input
                type="checkbox"
                checked={form.isControlled}
                onChange={(event) =>
                  setForm((state) => ({ ...state, isControlled: event.target.checked }))
                }
                className="h-4 w-4 rounded border-border-strong"
              />
              Controlled drug, needs a second pharmacist to approve
            </label>
            {form.isControlled ? (
              <FormField label="Maximum quantity per prescription" helper="Leave empty for no cap.">
                {({ controlId }) => (
                  <TextInput
                    id={controlId}
                    type="number"
                    min={1}
                    value={form.maxControlledQuantity}
                    onChange={(event) =>
                      setForm((state) => ({ ...state, maxControlledQuantity: event.target.value }))
                    }
                    className="w-40 tabular-nums"
                  />
                )}
              </FormField>
            ) : null}
          </fieldset>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(deactivateTarget)}
        title={deactivateTarget ? `Deactivate ${deactivateTarget.genericName}` : 'Deactivate medication'}
        description="A deactivated medication stays in stock and on past prescriptions but cannot be chosen for a new one."
        onClose={() => setDeactivateTarget(null)}
        confirmLabel={deactivateTarget ? `Deactivate ${deactivateTarget.genericName}` : 'Deactivate'}
        confirmLevel="destructive"
        confirmLoading={deactivateMutation.isPending}
        onConfirm={() => {
          if (deactivateTarget) deactivateMutation.mutate(deactivateTarget.id);
        }}
      >
        <ErrorAlert error={deactivateMutation.error} />
        <p className="text-body text-secondary">
          Stock on the shelf is untouched. Receive it, adjust it, or discard it from Inventory.
        </p>
      </Dialog>
    </AppShell>
  );
}
