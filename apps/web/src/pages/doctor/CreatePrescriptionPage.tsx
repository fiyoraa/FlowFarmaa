import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Search, Trash2, X } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { drugsApi, patientsApi, pharmaciesApi, prescriptionsApi } from '../../api/endpoints';
import type { Drug, PatientAllergy, PatientSummary } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { FormField, TextInput } from '../../components/ui/FormField';
import { InlineBanner } from '../../components/ui/InlineBanner';
import { EmptyState, ErrorAlert } from '../../components/ui/StateFeedback';
import { SeverityBadge, StatusBadge } from '../../components/ui/StatusBadge';
import { formatRecordDate } from '../../lib/format';
import { DRUG_FORM, plural } from '../../lib/labels';
import { LiveSafetyPanel } from './LiveSafetyPanel';

interface DraftItem {
  key: string;
  drug: Drug;
  dose: string;
  frequency: string;
  quantity: string;
  instructions: string;
}

function draftFromDrug(drug: Drug): DraftItem {
  return {
    key: `${drug.id}_${Math.random().toString(36).slice(2, 7)}`,
    drug,
    dose: '',
    frequency: '',
    quantity: '1',
    instructions: '',
  };
}

/** Warnings that must be read before the submit button, never after it. */
function AllergyPanel({ allergies }: { allergies: PatientAllergy[] }) {
  if (allergies.length === 0) {
    return (
      <p className="text-caption text-secondary">
        No allergies recorded for this patient. Confirm with the patient if you are unsure.
      </p>
    );
  }

  return (
    <div className="rounded-panel border border-danger bg-danger-subtle p-3 text-danger">
      <p className="flex items-center gap-2 text-body font-medium">
        <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
        {plural(allergies.length, 'recorded allergy', 'recorded allergies')}
      </p>
      <ul className="mt-2 space-y-1 text-caption">
        {allergies.map((allergy) => (
          <li key={allergy.id} className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{allergy.allergen}</span>
            <SeverityBadge severity={allergy.severity} />
            {allergy.reactionNote ? <span>{allergy.reactionNote}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CreatePrescriptionPage() {
  const navigate = useNavigate();
  const formId = useId();

  const [pharmacyId, setPharmacyId] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<PatientSummary | null>(null);
  const [drugSearch, setDrugSearch] = useState('');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [isCompounded, setIsCompounded] = useState(false);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const pharmaciesQuery = useQuery({ queryKey: ['pharmacies'], queryFn: pharmaciesApi.list });

  useEffect(() => {
    if (!pharmacyId && pharmaciesQuery.data && pharmaciesQuery.data.length > 0) {
      setPharmacyId(pharmaciesQuery.data[0]!.id);
    }
  }, [pharmacyId, pharmaciesQuery.data]);

  const patientsQuery = useQuery({
    queryKey: ['patients', 'search', patientSearch],
    queryFn: () => patientsApi.list({ search: patientSearch.trim() || undefined, limit: 10 }),
  });

  const drugsQuery = useQuery({
    queryKey: ['drugs', 'search', drugSearch],
    queryFn: () => drugsApi.list({ search: drugSearch.trim() || undefined, limit: 20 }),
  });

  const createMutation = useMutation({
    mutationFn: prescriptionsApi.create,
    onSuccess: (created) => {
      navigate('/doctor', { replace: true, state: { createdNumber: created.prescriptionNumber } });
    },
  });

  const allergies = selectedPatient?.allergies ?? [];
  const allergyMatchedDrugIds = new Set(
    allergies.map((allergy) => allergy.drugId).filter((id): id is string => Boolean(id)),
  );

  const addDrug = (drug: Drug) => {
    if (items.some((item) => item.drug.id === drug.id)) {
      setFormError(`${drug.genericName} is already on this prescription.`);
      return;
    }
    setFormError(null);
    setItems((current) => [...current, draftFromDrug(drug)]);
  };

  const updateItem = (key: string, patch: Partial<DraftItem>) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const removeItem = (key: string) => {
    setItems((current) => current.filter((item) => item.key !== key));
  };

  /** Warnings the doctor must acknowledge before submitting. */
  const allergyWarnings = items.filter((item) => allergyMatchedDrugIds.has(item.drug.id));
  const controlledItems = items.filter((item) => item.drug.isControlled);
  const coldChainItems = items.filter((item) => item.drug.requiresColdChain);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!pharmacyId) return setFormError('Choose the pharmacy depot that will fill this prescription.');
    if (!selectedPatient) return setFormError('Choose a patient before submitting.');
    if (items.length === 0) return setFormError('Add at least one medication.');

    const payloadItems: Array<{
      drugId: string;
      dose: string;
      frequency: string;
      quantity: number;
      instructions: string;
    }> = [];
    for (const item of items) {
      const label = item.drug.genericName;
      if (!item.dose.trim()) return setFormError(`Enter a dose for ${label}.`);
      if (!item.frequency.trim()) return setFormError(`Enter a frequency for ${label}.`);
      if (!item.instructions.trim()) {
        return setFormError(`Enter instructions for ${label}, such as "Take after meals".`);
      }
      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity < 1) {
        return setFormError(`Quantity for ${label} must be a whole number of at least 1.`);
      }
      if (
        item.drug.isControlled &&
        item.drug.maxControlledQuantity !== null &&
        quantity > item.drug.maxControlledQuantity
      ) {
        return setFormError(
          `${label} is controlled and capped at ${item.drug.maxControlledQuantity} ${item.drug.unit} per prescription.`,
        );
      }
      payloadItems.push({
        drugId: item.drug.id,
        dose: item.dose.trim(),
        frequency: item.frequency.trim(),
        quantity,
        instructions: item.instructions.trim(),
      });
    }

    createMutation.mutate({
      pharmacyId,
      patientId: selectedPatient.id,
      isCompounded,
      clinicalNotes: clinicalNotes.trim() || undefined,
      items: payloadItems,
    });
  };

  const canSubmit = Boolean(selectedPatient) && items.length > 0 && !createMutation.isPending;

  return (
    <AppShell
      title="New prescription"
      subtitle="Choose the patient, review allergies, then add medications"
      actions={
        <Link to="/doctor" className="text-body text-action hover:underline">
          Back to my prescriptions
        </Link>
      }
    >
      {/* Two columns on desktop: the form, and a safety panel that updates as you write. */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <form onSubmit={handleSubmit} className="min-w-0 space-y-6">
          {formError ? <InlineBanner family="danger">{formError}</InlineBanner> : null}
          <ErrorAlert error={createMutation.error} />

          {/* 1. Patient. The allergy panel appears here, before any medication. */}
          <section aria-labelledby={`${formId}-patient`} className="panel-surface p-4 sm:p-6">
            <h2 id={`${formId}-patient`} className="text-section-title text-primary">
              Patient
            </h2>

            {selectedPatient ? (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-body font-medium text-primary">{selectedPatient.fullName}</p>
                    <p className="font-mono text-caption text-secondary">
                      {selectedPatient.medicalRecordNumber}, born{' '}
                      {formatRecordDate(selectedPatient.dateOfBirth)}
                    </p>
                  </div>
                  <Button level="secondary" onClick={() => setSelectedPatient(null)}>
                    <X aria-hidden="true" className="h-4 w-4" />
                    Change patient
                  </Button>
                </div>
                <AllergyPanel allergies={allergies} />
              </div>
            ) : (
            <>
              <FormField label="Find the patient by name or medical record number">
                {({ controlId }) => (
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tertiary"
                    />
                    <TextInput
                      id={controlId}
                      type="search"
                      value={patientSearch}
                      onChange={(event) => setPatientSearch(event.target.value)}
                      placeholder="For example, Budi or MRN-2026-0001"
                      className="pl-field-icon"
                    />
                  </div>
                )}
              </FormField>

              <div className="mt-3 max-h-56 divide-y divide-border overflow-y-auto rounded-control border border-border">
                {patientsQuery.isLoading ? (
                  <p className="p-3 text-caption text-tertiary">Searching patients</p>
                ) : patientsQuery.isError ? (
                  <p className="p-3 text-caption text-danger">Could not load patients. Try again.</p>
                ) : (patientsQuery.data?.items ?? []).length === 0 ? (
                  <p className="p-3 text-caption text-tertiary">No patient matches that search.</p>
                ) : (
                  (patientsQuery.data?.items ?? []).map((patient) => (
                    <button
                      key={patient.id}
                      type="button"
                      onClick={() => setSelectedPatient(patient)}
                      className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-surface-subtle"
                    >
                      <span>
                        <span className="block text-body text-primary">{patient.fullName}</span>
                        <span className="block font-mono text-caption text-tertiary">
                          {patient.medicalRecordNumber}
                        </span>
                      </span>
                      {patient.allergies.length > 0 ? (
                        <StatusBadge family="danger">
                          {plural(patient.allergies.length, 'allergy', 'allergies')}
                        </StatusBadge>
                      ) : null}
                    </button>
                  ))
                )}
              </div>
            </>
          )}

          <div className="mt-4">
            <FormField label="Pharmacy depot">
              {({ controlId }) => (
                <select
                  id={controlId}
                  value={pharmacyId}
                  onChange={(event) => setPharmacyId(event.target.value)}
                  className="h-9 w-full rounded-control border border-border-strong bg-surface-panel px-3 text-body text-primary"
                >
                  {(pharmaciesQuery.data ?? []).map((pharmacy) => (
                    <option key={pharmacy.id} value={pharmacy.id}>
                      {pharmacy.name} ({pharmacy.code})
                    </option>
                  ))}
                </select>
              )}
            </FormField>
          </div>
        </section>

        {/* 2. Medications. */}
        <section aria-labelledby={`${formId}-items`} className="panel-surface p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={`${formId}-items`} className="text-section-title text-primary">
              Medications
            </h2>
            <span className="text-caption text-tertiary">
              {items.length === 0 ? 'None added' : plural(items.length, 'medication')}
            </span>
          </div>

          {items.length > 0 ? (
            <ul className="mt-3 space-y-3">
              {items.map((item) => {
                const matchesAllergy = allergyMatchedDrugIds.has(item.drug.id);
                return (
                  <li
                    key={item.key}
                    className="rounded-control border border-border p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-body font-medium text-primary">
                          {item.drug.genericName}{' '}
                          <span className="font-normal text-secondary">
                            {DRUG_FORM[item.drug.form]} {item.drug.strength}
                          </span>
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.drug.isControlled ? (
                            <StatusBadge family="warn">Controlled</StatusBadge>
                          ) : null}
                          {item.drug.requiresColdChain ? (
                            <StatusBadge family="neutral">Cold chain</StatusBadge>
                          ) : null}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.key)}
                        aria-label={`Remove ${item.drug.genericName}`}
                        className="rounded-control p-2 text-secondary hover:bg-surface-subtle hover:text-danger"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>

                    {matchesAllergy ? (
                      <p className="mt-2 flex items-start gap-2 rounded-control bg-danger-subtle p-2 text-caption text-danger">
                        <AlertTriangle aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0" />
                        This patient has a recorded allergy to this medication. The pharmacist will
                        need an override reason to dispense it.
                      </p>
                    ) : null}

                    <div className="mt-2 grid gap-2 sm:grid-cols-3">
                      <FormField label="Dose">
                        {({ controlId }) => (
                          <TextInput
                            id={controlId}
                            value={item.dose}
                            onChange={(event) => updateItem(item.key, { dose: event.target.value })}
                            placeholder="500 mg"
                          />
                        )}
                      </FormField>
                      <FormField label="Frequency">
                        {({ controlId }) => (
                          <TextInput
                            id={controlId}
                            value={item.frequency}
                            onChange={(event) =>
                              updateItem(item.key, { frequency: event.target.value })
                            }
                            placeholder="Three times daily"
                          />
                        )}
                      </FormField>
                      <FormField label={`Quantity (${item.drug.unit})`}>
                        {({ controlId }) => (
                          <TextInput
                            id={controlId}
                            type="number"
                            min={1}
                            max={
                              item.drug.isControlled && item.drug.maxControlledQuantity
                                ? item.drug.maxControlledQuantity
                                : undefined
                            }
                            value={item.quantity}
                            onChange={(event) =>
                              updateItem(item.key, { quantity: event.target.value })
                            }
                            className="tabular-nums"
                          />
                        )}
                      </FormField>
                    </div>

                    <div className="mt-2">
                      <FormField label="Instructions for the patient">
                        {({ controlId }) => (
                          <TextInput
                            id={controlId}
                            value={item.instructions}
                            onChange={(event) =>
                              updateItem(item.key, { instructions: event.target.value })
                            }
                            placeholder="Take after meals for 5 days"
                          />
                        )}
                      </FormField>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-3">
              <EmptyState
                title="No medications yet"
                description="Search the formulary below and add the first medication."
              />
            </div>
          )}

          <div className="mt-4 border-t border-border pt-4">
            <FormField label="Add a medication from the formulary">
              {({ controlId }) => (
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tertiary"
                  />
                  <TextInput
                    id={controlId}
                    type="search"
                    value={drugSearch}
                    onChange={(event) => setDrugSearch(event.target.value)}
                    placeholder="Generic name or drug class"
                    className="pl-field-icon"
                  />
                </div>
              )}
            </FormField>

            <div className="mt-2 max-h-64 divide-y divide-border overflow-y-auto rounded-control border border-border">
              {drugsQuery.isLoading ? (
                <p className="p-3 text-caption text-tertiary">Searching the formulary</p>
              ) : drugsQuery.isError ? (
                <p className="p-3 text-caption text-danger">Could not load the formulary. Try again.</p>
              ) : (drugsQuery.data?.items ?? []).length === 0 ? (
                <p className="p-3 text-caption text-tertiary">No medication matches that search.</p>
              ) : (
                (drugsQuery.data?.items ?? []).map((drug) => {
                  const added = items.some((item) => item.drug.id === drug.id);
                  const allergyMatch =
                    selectedPatient?.allergies.some((allergy) => allergy.drugId === drug.id) ?? false;
                  return (
                    <button
                      key={drug.id}
                      type="button"
                      onClick={() => addDrug(drug)}
                      disabled={added}
                      className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-surface-subtle disabled:opacity-50"
                    >
                      <span className="min-w-0">
                        <span className="block text-body text-primary">
                          {drug.genericName}{' '}
                          <span className="text-secondary">
                            {DRUG_FORM[drug.form]} {drug.strength}
                          </span>
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-1">
                          {drug.isControlled ? (
                            <StatusBadge family="warn">Controlled</StatusBadge>
                          ) : null}
                          {drug.requiresColdChain ? (
                            <StatusBadge family="neutral">Cold chain</StatusBadge>
                          ) : null}
                          {allergyMatch ? <StatusBadge family="danger">Allergy</StatusBadge> : null}
                        </span>
                      </span>
                      <span className="shrink-0 text-caption text-secondary">
                        {added ? 'Added' : 'Add'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* 3. Preparation and notes. */}
        <section aria-labelledby={`${formId}-notes`} className="panel-surface p-4 sm:p-6">
          <h2 id={`${formId}-notes`} className="text-section-title text-primary">
            Preparation and notes
          </h2>

          <label className="mt-3 flex min-h-[44px] items-start gap-3 py-1 text-body text-primary">
            <input
              type="checkbox"
              checked={isCompounded}
              onChange={(event) => setIsCompounded(event.target.checked)}
              className="mt-1 h-4 w-4 rounded border-border-strong"
            />
            <span>
              Compounded preparation (racikan)
              <span className="block text-caption text-tertiary">
                Gives the pharmacy a 60 min target instead of 30 min.
              </span>
            </span>
          </label>

          <div className="mt-2">
            <FormField label="Clinical notes for the pharmacist (optional)">
              {({ controlId }) => (
                <textarea
                  id={controlId}
                  rows={3}
                  value={clinicalNotes}
                  onChange={(event) => setClinicalNotes(event.target.value)}
                  placeholder="Anything the verifying pharmacist should know about this patient"
                  className="w-full rounded-control border border-border-strong bg-surface-panel px-3 py-2 text-body text-primary placeholder:text-tertiary"
                />
              )}
            </FormField>
          </div>
        </section>

        {/* 4. Review before submit. Warnings sit above the button, never after it. */}
        <section aria-labelledby={`${formId}-review`} className="panel-surface p-4 sm:p-6">
          <h2 id={`${formId}-review`} className="text-section-title text-primary">
            Before you submit
          </h2>

          <ul className="mt-3 space-y-2 text-body">
            <li className="flex items-start gap-2 text-secondary">
              <span className="font-medium text-primary">Patient:</span>
              {selectedPatient ? (
                <span>
                  {selectedPatient.fullName} ({selectedPatient.medicalRecordNumber})
                </span>
              ) : (
                <span className="text-danger">None chosen</span>
              )}
            </li>
            <li className="flex items-start gap-2 text-secondary">
              <span className="font-medium text-primary">Medications:</span>
              {items.length === 0 ? (
                <span className="text-danger">None added</span>
              ) : (
                <span>{items.map((item) => item.drug.genericName).join(', ')}</span>
              )}
            </li>
          </ul>

          {allergyWarnings.length > 0 ? (
            <div className="mt-3">
              <InlineBanner family="danger">
                {allergyWarnings.length === 1
                  ? `This patient has a recorded allergy to ${allergyWarnings[0]!.drug.genericName}. The pharmacist will need an override reason.`
                  : `${allergyWarnings.length} medications conflict with a recorded allergy: ${allergyWarnings
                      .map((item) => item.drug.genericName)
                      .join(', ')}. The pharmacist will need an override reason.`}
              </InlineBanner>
            </div>
          ) : null}

          {controlledItems.length > 0 ? (
            <div className="mt-2">
              <InlineBanner family="warn">
                This prescription contains a controlled drug. A second pharmacist must approve it
                before dispensing.
              </InlineBanner>
            </div>
          ) : null}

          {coldChainItems.length > 0 ? (
            <p className="mt-2 text-caption text-secondary">
              Cold chain: {coldChainItems.map((item) => item.drug.genericName).join(', ')} must stay
              between 2 and 8 C. The pharmacy will keep it refrigerated until collection.
            </p>
          ) : null}

          <div className="mt-4 flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Link
              to="/doctor"
              className="inline-flex h-11 items-center justify-center rounded-control border border-border-strong px-4 text-body text-primary hover:bg-surface-subtle sm:h-9"
            >
              Cancel
            </Link>
            <Button
              type="submit"
              level="primary"
              size="touch"
              loading={createMutation.isPending}
              loadingLabel="Sending to pharmacy"
              disabled={!canSubmit}
            >
              Send prescription to pharmacy
            </Button>
          </div>
          {!canSubmit ? (
            <p className="mt-2 text-caption text-tertiary">
              Choose a patient and add at least one medication to send this prescription.
            </p>
          ) : null}
        </section>
        </form>

        {/* The live safety panel: sticky beside the form on desktop, below it on phones. */}
        <div className="xl:sticky xl:top-24 xl:self-start">
          <LiveSafetyPanel
            patientName={selectedPatient?.fullName ?? null}
            allergies={allergies}
            items={items.map((item) => ({
              drugId: item.drug.id,
              drugName: item.drug.genericName,
              isControlled: item.drug.isControlled,
              requiresColdChain: item.drug.requiresColdChain,
            }))}
          />
        </div>
      </div>
    </AppShell>
  );
}
