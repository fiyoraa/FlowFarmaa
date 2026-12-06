import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { drugsApi, patientsApi, pharmaciesApi, prescriptionsApi } from '../../api/endpoints';
import type { Drug, PatientSummary } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { Badge, SeverityBadge } from '../../components/ui/StatusBadge';

interface DraftPrescriptionItem {
  key: string;
  drug: Drug | null;
  dose: string;
  frequency: string;
  quantity: string;
  instructions: string;
}

function createEmptyItem(): DraftPrescriptionItem {
  return {
    key: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    drug: null,
    dose: '',
    frequency: '',
    quantity: '1',
    instructions: '',
  };
}

export function CreatePrescriptionPage() {
  const navigate = useNavigate();

  const [pharmacyId, setPharmacyId] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<PatientSummary | null>(null);
  const [drugSearch, setDrugSearch] = useState('');
  const [activeRowKey, setActiveRowKey] = useState<string | null>(null);
  const [items, setItems] = useState<DraftPrescriptionItem[]>([createEmptyItem()]);
  const [isCompounded, setIsCompounded] = useState(false);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const pharmaciesQuery = useQuery({
    queryKey: ['pharmacies'],
    queryFn: pharmaciesApi.list,
  });

  useEffect(() => {
    if (!pharmacyId && pharmaciesQuery.data && pharmaciesQuery.data.length > 0) {
      setPharmacyId(pharmaciesQuery.data[0]!.id);
    }
  }, [pharmacyId, pharmaciesQuery.data]);

  const patientsQuery = useQuery({
    queryKey: ['patients', 'search', patientSearch],
    queryFn: () => patientsApi.list({ search: patientSearch.trim() || undefined, limit: 15 }),
  });

  const drugsQuery = useQuery({
    queryKey: ['drugs', 'search', drugSearch],
    queryFn: () => drugsApi.list({ search: drugSearch.trim() || undefined, limit: 25 }),
  });

  const createMutation = useMutation({
    mutationFn: prescriptionsApi.create,
    onSuccess: (created) => {
      navigate('/doctor', {
        replace: true,
        state: { createdNumber: created.prescriptionNumber },
      });
    },
  });

  const assignDrugToActiveRow = (drug: Drug) => {
    const targetKey = activeRowKey ?? items[items.length - 1]?.key;
    setItems((prev) =>
      prev.map((row) =>
        row.key === targetKey
          ? {
              ...row,
              drug,
              dose: row.dose || drug.strength,
            }
          : row,
      ),
    );
    setActiveRowKey(null);
  };

  const updateRow = (key: string, patch: Partial<DraftPrescriptionItem>) => {
    setItems((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const addRow = () => {
    const next = createEmptyItem();
    setItems((prev) => [...prev, next]);
    setActiveRowKey(next.key);
  };

  const removeRow = (key: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((row) => row.key !== key));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!pharmacyId) {
      setFormError('Select a target pharmacy depot.');
      return;
    }
    if (!selectedPatient) {
      setFormError('Select a patient from the directory before submitting.');
      return;
    }

    const parsedItems: Array<{
      drugId: string;
      dose: string;
      frequency: string;
      quantity: number;
      instructions: string;
    }> = [];

    for (let i = 0; i < items.length; i += 1) {
      const row = items[i]!;
      const label = `Item #${i + 1}`;
      if (!row.drug) {
        setFormError(`${label}: choose a medication from the drug catalog.`);
        return;
      }
      const qty = Number(row.quantity);
      if (!Number.isInteger(qty) || qty < 1) {
        setFormError(`${label}: quantity must be a whole number of at least 1.`);
        return;
      }
      if (
        row.drug.isControlled &&
        row.drug.maxControlledQuantity !== null &&
        qty > row.drug.maxControlledQuantity
      ) {
        setFormError(
          `${label}: ${row.drug.genericName} is controlled and capped at ${row.drug.maxControlledQuantity} ${row.drug.unit} per prescription.`,
        );
        return;
      }
      if (!row.dose.trim() || !row.frequency.trim() || !row.instructions.trim()) {
        setFormError(`${label}: enter dose, frequency, and patient instructions.`);
        return;
      }

      parsedItems.push({
        drugId: row.drug.id,
        dose: row.dose.trim(),
        frequency: row.frequency.trim(),
        quantity: qty,
        instructions: row.instructions.trim(),
      });
    }

    createMutation.mutate({
      pharmacyId,
      patientId: selectedPatient.id,
      isCompounded,
      clinicalNotes: clinicalNotes.trim() || undefined,
      items: parsedItems,
    });
  };

  return (
    <AppShell
      title="New E-Prescription"
      subtitle="Select outpatient, review recorded allergies, and add prescribed medications"
    >
      <div className="space-y-6">
        <div>
          <Link
            to="/doctor"
            className="text-sm font-medium text-teal-700 hover:underline dark:text-teal-400"
          >
            Back to my prescriptions
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {formError}
            </div>
          ) : null}

          <ErrorAlert error={createMutation.error} />

          {/* Step 1: Pharmacy & Patient */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              1. Pharmacy depot & patient selection
            </h2>

            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              <div>
                <label
                  htmlFor="rx-pharmacy"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Fulfilling pharmacy depot
                </label>
                {pharmaciesQuery.isLoading ? (
                  <p className="mt-2 text-xs text-slate-500">Loading pharmacy depots...</p>
                ) : (
                  <select
                    id="rx-pharmacy"
                    value={pharmacyId}
                    onChange={(e) => setPharmacyId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-100"
                  >
                    {(pharmaciesQuery.data ?? []).map((ph) => (
                      <option key={ph.id} value={ph.id}>
                        {ph.name} ({ph.code}) — {ph.location}
                      </option>
                    ))}
                  </select>
                )}

                {selectedPatient ? (
                  <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/50 p-4 dark:border-teal-800 dark:bg-teal-950/30">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {selectedPatient.fullName}
                        </p>
                        <p className="font-mono text-xs text-slate-600 dark:text-slate-400">
                          {selectedPatient.medicalRecordNumber} · DOB{' '}
                          {selectedPatient.dateOfBirth.slice(0, 10)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedPatient(null)}
                        className="text-xs font-medium text-teal-700 underline dark:text-teal-400"
                      >
                        Change
                      </button>
                    </div>

                    {selectedPatient.allergies.length > 0 ? (
                      <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 dark:border-rose-900/60 dark:bg-rose-950/40">
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Recorded allergies ({selectedPatient.allergies.length})
                        </p>
                        <ul className="mt-1.5 space-y-1 text-xs text-rose-900 dark:text-rose-200">
                          {selectedPatient.allergies.map((al) => (
                            <li key={al.id} className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">{al.allergen}</span>
                              <SeverityBadge severity={al.severity} />
                              {al.reactionNote ? <span>— {al.reactionNote}</span> : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                        No known drug allergies on record.
                      </p>
                    )}
                  </div>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="patient-search"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Search outpatient (MRN or name)
                </label>
                <div className="relative mt-1.5">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="patient-search"
                    type="search"
                    value={patientSearch}
                    onChange={(e) => setPatientSearch(e.target.value)}
                    placeholder="e.g., Budi or MRN-2026-0001"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-100"
                  />
                </div>

                <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 dark:border-[#243636] dark:divide-[#1E2E2E]">
                  {patientsQuery.isLoading ? (
                    <p className="p-3 text-xs text-slate-500">Searching patients...</p>
                  ) : (patientsQuery.data?.items ?? []).length === 0 ? (
                    <p className="p-3 text-xs text-slate-500">No matching patients found.</p>
                  ) : (
                    (patientsQuery.data?.items ?? []).map((pt) => {
                      const isPicked = selectedPatient?.id === pt.id;
                      return (
                        <button
                          key={pt.id}
                          type="button"
                          onClick={() => setSelectedPatient(pt)}
                          className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-sm transition-colors ${
                            isPicked
                              ? 'bg-teal-50 dark:bg-teal-950/50'
                              : 'hover:bg-slate-50 dark:hover:bg-[#1A2828]'
                          }`}
                        >
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {pt.fullName}
                            </p>
                            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                              {pt.medicalRecordNumber}
                            </p>
                          </div>
                          {pt.allergies.length > 0 ? (
                            <Badge
                              label={`${pt.allergies.length} ${pt.allergies.length === 1 ? 'allergy' : 'allergies'}`}
                              variant="rose"
                            />
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Step 2: Drug Search + Line Items */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                2. Prescribed medications
              </h2>
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 dark:border-teal-500 dark:text-teal-300 dark:hover:bg-teal-950/40"
              >
                <Plus className="h-3.5 w-3.5" />
                Add medication item
              </button>
            </div>

            <div className="mt-4 grid gap-6 lg:grid-cols-12">
              {/* Drug catalog selector */}
              <div className="lg:col-span-5">
                <label
                  htmlFor="drug-search"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Search formulary (assigns to selected row)
                </label>
                <div className="relative mt-1.5">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="drug-search"
                    type="search"
                    value={drugSearch}
                    onChange={(e) => setDrugSearch(e.target.value)}
                    placeholder="Generic name, SKU, or class..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-100"
                  />
                </div>
                <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 dark:border-[#243636] dark:divide-[#1E2E2E]">
                  {drugsQuery.isLoading ? (
                    <LoadingState label="Searching formulary..." />
                  ) : (drugsQuery.data?.items ?? []).length === 0 ? (
                    <p className="p-3 text-xs text-slate-500">No formulary matches.</p>
                  ) : (
                    (drugsQuery.data?.items ?? []).map((drug) => {
                      const matchesPatientAllergy = selectedPatient?.allergies.some(
                        (a) => a.drugId === drug.id,
                      );
                      return (
                        <button
                          key={drug.id}
                          type="button"
                          onClick={() => assignDrugToActiveRow(drug)}
                          className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-[#1A2828]"
                        >
                          <div>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {drug.genericName}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              {drug.form} · {drug.strength} ({drug.unit})
                            </p>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {drug.isControlled ? (
                                <Badge
                                  label={`Controlled${drug.maxControlledQuantity ? ` (max ${drug.maxControlledQuantity})` : ''}`}
                                  variant="amber"
                                />
                              ) : null}
                              {drug.requiresColdChain ? (
                                <Badge label="Cold chain" variant="sky" />
                              ) : null}
                              {matchesPatientAllergy ? (
                                <Badge label="Patient allergic" variant="rose" />
                              ) : null}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-slate-500">
                            {drug.sku}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Prescription items list */}
              <div className="space-y-4 lg:col-span-7">
                {items.map((row, index) => {
                  const isFocusedRow =
                    activeRowKey === row.key || (!activeRowKey && index === items.length - 1);
                  const allergyMatch =
                    row.drug && selectedPatient?.allergies.find((a) => a.drugId === row.drug?.id);

                  return (
                    <div
                      key={row.key}
                      onClick={() => setActiveRowKey(row.key)}
                      className={`rounded-xl border p-4 transition-colors ${
                        isFocusedRow
                          ? 'border-teal-500 bg-teal-50/20 dark:border-teal-600 dark:bg-teal-950/20'
                          : 'border-slate-200 dark:border-[#243636]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            Item #{index + 1}
                          </p>
                          {row.drug ? (
                            <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                              {row.drug.genericName} — {row.drug.form} {row.drug.strength}
                            </p>
                          ) : (
                            <p className="mt-0.5 text-sm text-slate-500">
                              Click a medication on the left to assign it to this item
                            </p>
                          )}
                        </div>
                        {items.length > 1 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeRow(row.key);
                            }}
                            aria-label={`Remove item ${index + 1}`}
                            className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>

                      {allergyMatch ? (
                        <div className="mt-2 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                          <ShieldAlert className="h-4 w-4 shrink-0" />
                          <span>
                            Warning: patient has a recorded {allergyMatch.severity.toLowerCase()}{' '}
                            allergy to {allergyMatch.allergen}. Verification will require an
                            override.
                          </span>
                        </div>
                      ) : null}

                      <div className="mt-3 grid gap-3 sm:grid-cols-3">
                        <div>
                          <label
                            htmlFor={`dose-${row.key}`}
                            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Dose
                          </label>
                          <input
                            id={`dose-${row.key}`}
                            type="text"
                            value={row.dose}
                            onChange={(e) => updateRow(row.key, { dose: e.target.value })}
                            placeholder="500 mg"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`freq-${row.key}`}
                            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Frequency
                          </label>
                          <input
                            id={`freq-${row.key}`}
                            type="text"
                            value={row.frequency}
                            onChange={(e) => updateRow(row.key, { frequency: e.target.value })}
                            placeholder="3x daily"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`qty-${row.key}`}
                            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Quantity {row.drug ? `(${row.drug.unit})` : ''}
                          </label>
                          <input
                            id={`qty-${row.key}`}
                            type="number"
                            min={1}
                            max={
                              row.drug?.isControlled && row.drug.maxControlledQuantity
                                ? row.drug.maxControlledQuantity
                                : undefined
                            }
                            value={row.quantity}
                            onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
                          />
                        </div>
                      </div>

                      <div className="mt-3">
                        <label
                          htmlFor={`instr-${row.key}`}
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Patient instructions
                        </label>
                        <input
                          id={`instr-${row.key}`}
                          type="text"
                          value={row.instructions}
                          onChange={(e) => updateRow(row.key, { instructions: e.target.value })}
                          placeholder="Take after meals for 5 days"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Step 3: Compounding & Notes */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              3. Preparation details & clinical notes
            </h2>

            <div className="mt-4 space-y-4">
              <label className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={isCompounded}
                  onChange={(e) => setIsCompounded(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
                <span>
                  <span className="font-medium">Compounded prescription (Racikan)</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Sets service-time SLA target to 60 minutes (default 30 minutes for
                    non-compounded).
                  </span>
                </span>
              </label>

              <div>
                <label
                  htmlFor="rx-notes"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Clinical notes (optional)
                </label>
                <textarea
                  id="rx-notes"
                  rows={2}
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  placeholder="Optional outpatient assessment notes for the verifying pharmacist"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-[#1E2E2E]">
              <Link
                to="/doctor"
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-[#243636] dark:text-slate-300"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="rounded-lg bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                {createMutation.isPending ? 'Submitting...' : 'Submit e-prescription'}
              </button>
            </div>
          </section>
        </form>
      </div>
    </AppShell>
  );
}
