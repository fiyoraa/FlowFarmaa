import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { pickupApi } from '../../api/endpoints';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { FormField, TextInput } from '../../components/ui/FormField';
import { EmptyState, ErrorAlert, LoadingState, SuccessBanner } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { formatRecordDate, formatWindow } from '../../lib/format';
import { plural } from '../../lib/labels';

export function AdminPickupPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [dateFilter, setDateFilter] = useState('');
  const [counterDialogOpen, setCounterDialogOpen] = useState(false);
  const [counterCode, setCounterCode] = useState('');
  const [counterName, setCounterName] = useState('');
  const [slotDialogOpen, setSlotDialogOpen] = useState(false);
  const [slotCounterId, setSlotCounterId] = useState('');
  const [slotDate, setSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startClock, setStartClock] = useState('09:00');
  const [endClock, setEndClock] = useState('10:00');
  const [capacity, setCapacity] = useState('10');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const countersQuery = useQuery({
    queryKey: ['admin', 'pickup-counters', user?.pharmacyId],
    queryFn: () => pickupApi.listCounters(user?.pharmacyId ?? undefined),
  });

  useEffect(() => {
    if (!slotCounterId && countersQuery.data && countersQuery.data.length > 0) {
      setSlotCounterId(countersQuery.data[0]!.id);
    }
  }, [slotCounterId, countersQuery.data]);

  const slotsQuery = useQuery({
    queryKey: ['admin', 'pickup-slots', user?.pharmacyId, dateFilter],
    queryFn: () =>
      pickupApi.listSlots({ pharmacyId: user?.pharmacyId ?? undefined, date: dateFilter || undefined }),
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'pickup-counters'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'pickup-slots'] });
  };

  const createCounter = useMutation({
    mutationFn: pickupApi.createCounter,
    onSuccess: (created) => {
      setConfirmation(`Created counter ${created.code}, ${created.name}.`);
      setCounterDialogOpen(false);
      setCounterCode('');
      setCounterName('');
      refresh();
    },
  });

  const createSlot = useMutation({
    mutationFn: pickupApi.createSlot,
    onSuccess: (created) => {
      setConfirmation(
        `Created ${formatWindow(created.startTime, created.endTime)} at ${created.counterCode} with ${plural(created.capacity, 'place')}.`,
      );
      setSlotDialogOpen(false);
      refresh();
    },
  });

  const pauseSlot = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      pickupApi.updateSlot(id, { isActive }),
    onSuccess: (updated) => {
      setConfirmation(updated.isActive ? 'Slot reopened for booking.' : 'Slot paused for booking.');
      refresh();
    },
  });

  const handleCreateCounter = (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    if (!counterCode.trim() || !counterName.trim()) {
      setValidationError('Enter a counter code and a counter name.');
      return;
    }
    createCounter.mutate({ code: counterCode.trim(), name: counterName.trim() });
  };

  const handleCreateSlot = (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    if (!slotCounterId || !slotDate || !startClock || !endClock) {
      setValidationError('Choose a counter, date, start time, and end time.');
      return;
    }
    const seats = Number(capacity);
    if (!Number.isInteger(seats) || seats < 1) {
      setValidationError('Capacity must be a whole number of at least 1.');
      return;
    }
    const startIso = new Date(`${slotDate}T${startClock}:00`).toISOString();
    const endIso = new Date(`${slotDate}T${endClock}:00`).toISOString();
    if (endIso <= startIso) {
      setValidationError('The end time must be later than the start time.');
      return;
    }
    createSlot.mutate({ counterId: slotCounterId, slotDate, startTime: startIso, endTime: endIso, capacity: seats });
  };

  const counters = countersQuery.data ?? [];
  const slots = slotsQuery.data ?? [];

  return (
    <AppShell title="Counters and slots" subtitle="Pickup counters and the capacity of each time window">
      <div className="space-y-6">
        <SuccessBanner message={confirmation} onDismiss={() => setConfirmation(null)} />
        <ErrorAlert error={pauseSlot.error} />

        <section aria-labelledby="counters-heading" className="rounded-panel border border-border bg-surface-panel p-4 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="counters-heading" className="text-section-title text-primary">
              Counters ({counters.length})
            </h2>
            <Button
              level="secondary"
              icon={<Plus aria-hidden="true" className="h-4 w-4" />}
              onClick={() => {
                setValidationError(null);
                setCounterDialogOpen(true);
              }}
            >
              Add counter
            </Button>
          </div>

          {countersQuery.isLoading ? (
            <div className="mt-3">
              <LoadingState label="Loading counters" />
            </div>
          ) : countersQuery.isError ? (
            <div className="mt-3">
              <ErrorAlert error={countersQuery.error} onRetry={() => void countersQuery.refetch()} />
            </div>
          ) : counters.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                title="No counters yet"
                description="Add the first counter so patients have somewhere to collect prescriptions."
              />
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {counters.map((counter) => (
                <li key={counter.id} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-mono text-caption font-medium text-primary">{counter.code}</p>
                    <p className="text-body text-secondary">{counter.name}</p>
                  </div>
                  <StatusBadge family={counter.isActive ? 'ok' : 'neutral'}>
                    {counter.isActive ? 'Open' : 'Closed'}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="slots-heading" className="rounded-panel border border-border bg-surface-panel p-4 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="slots-heading" className="text-section-title text-primary">
                Pickup slots ({slots.length})
              </h2>
              <FormField label="Filter by date" className="w-44">
                {({ controlId }) => (
                  <TextInput
                    id={controlId}
                    type="date"
                    value={dateFilter}
                    onChange={(event) => setDateFilter(event.target.value)}
                  />
                )}
              </FormField>
              {dateFilter ? (
                <Button level="tertiary" onClick={() => setDateFilter('')}>
                  Clear date
                </Button>
              ) : null}
            </div>
            <Button
              level="primary"
              icon={<CalendarPlus aria-hidden="true" className="h-4 w-4" />}
              onClick={() => {
                setValidationError(null);
                setSlotDialogOpen(true);
              }}
            >
              Create slot
            </Button>
          </div>

          {slotsQuery.isLoading ? (
            <div className="mt-3">
              <LoadingState label="Loading pickup slots" />
            </div>
          ) : slotsQuery.isError ? (
            <div className="mt-3">
              <ErrorAlert error={slotsQuery.error} onRetry={() => void slotsQuery.refetch()} />
            </div>
          ) : slots.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                title="No pickup slots scheduled"
                description="Create slots so patients with ready prescriptions can choose a collection time."
              />
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {slots.map((slot) => {
                const full = slot.remainingCapacity === 0;
                return (
                  <li key={slot.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="tabular-nums text-body text-primary">
                        {formatRecordDate(slot.slotDate)}, {formatWindow(slot.startTime, slot.endTime)}
                      </p>
                      <p className="text-caption text-secondary">
                        {slot.counterCode}, {slot.counterName}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums text-caption text-secondary">
                        {slot.booked} of {slot.capacity} booked
                      </span>
                      <StatusBadge family={full ? 'neutral' : 'ok'}>
                        {full ? 'Full' : `${plural(slot.remainingCapacity, 'place')} left`}
                      </StatusBadge>
                      <StatusBadge family={slot.isActive ? 'ok' : 'neutral'}>
                        {slot.isActive ? 'Open' : 'Paused'}
                      </StatusBadge>
                      <Button
                        level="secondary"
                        disabled={pauseSlot.isPending}
                        onClick={() => pauseSlot.mutate({ id: slot.id, isActive: !slot.isActive })}
                      >
                        {slot.isActive ? 'Pause slot' : 'Reopen slot'}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <Dialog
        open={counterDialogOpen}
        title="Add pickup counter"
        description="A counter is where patients collect prescriptions. The code goes on every booking confirmation."
        onClose={() => setCounterDialogOpen(false)}
        confirmLabel="Create counter"
        confirmLoading={createCounter.isPending}
        onConfirm={() => {
          if (!counterCode.trim() || !counterName.trim()) {
            setValidationError('Enter a counter code and a counter name.');
            return;
          }
          createCounter.mutate({ code: counterCode.trim(), name: counterName.trim() });
        }}
      >
        <form onSubmit={handleCreateCounter} className="space-y-3">
          {validationError ? (
            <p role="alert" className="text-caption text-danger">
              {validationError}
            </p>
          ) : null}
          <ErrorAlert error={createCounter.error} />
          <FormField label="Counter code" required>
            {({ controlId }) => (
              <TextInput
                id={controlId}
                value={counterCode}
                onChange={(event) => setCounterCode(event.target.value)}
                placeholder="CTR-A3"
                className="font-mono"
              />
            )}
          </FormField>
          <FormField label="Counter name" required>
            {({ controlId }) => (
              <TextInput
                id={controlId}
                value={counterName}
                onChange={(event) => setCounterName(event.target.value)}
                placeholder="Outpatient counter 3"
              />
            )}
          </FormField>
        </form>
      </Dialog>

      <Dialog
        open={slotDialogOpen}
        title="Create pickup slot"
        description="Patients book one place in this window. Capacity is enforced when they book."
        onClose={() => setSlotDialogOpen(false)}
        confirmLabel="Create slot"
        confirmLoading={createSlot.isPending}
        onConfirm={() => {
          if (!slotCounterId || !slotDate || !startClock || !endClock) {
            setValidationError('Choose a counter, date, start time, and end time.');
            return;
          }
          const seats = Number(capacity);
          if (!Number.isInteger(seats) || seats < 1) {
            setValidationError('Capacity must be a whole number of at least 1.');
            return;
          }
          const startIso = new Date(`${slotDate}T${startClock}:00`).toISOString();
          const endIso = new Date(`${slotDate}T${endClock}:00`).toISOString();
          if (endIso <= startIso) {
            setValidationError('The end time must be later than the start time.');
            return;
          }
          createSlot.mutate({
            counterId: slotCounterId,
            slotDate,
            startTime: startIso,
            endTime: endIso,
            capacity: seats,
          });
        }}
      >
        <form onSubmit={handleCreateSlot} className="space-y-3">
          {validationError ? (
            <p role="alert" className="text-caption text-danger">
              {validationError}
            </p>
          ) : null}
          <ErrorAlert error={createSlot.error} />
          <FormField label="Counter" required>
            {({ controlId }) => (
              <select
                id={controlId}
                value={slotCounterId}
                onChange={(event) => setSlotCounterId(event.target.value)}
                className="h-9 w-full rounded-control border border-border-strong bg-surface-panel px-3 text-body text-primary"
              >
                {counters.map((counter) => (
                  <option key={counter.id} value={counter.id}>
                    {counter.code}, {counter.name}
                  </option>
                ))}
              </select>
            )}
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Date" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="date"
                  value={slotDate}
                  onChange={(event) => setSlotDate(event.target.value)}
                />
              )}
            </FormField>
            <FormField label="Capacity" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(event) => setCapacity(event.target.value)}
                  className="tabular-nums"
                />
              )}
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Start time" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="time"
                  value={startClock}
                  onChange={(event) => setStartClock(event.target.value)}
                />
              )}
            </FormField>
            <FormField label="End time" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="time"
                  value={endClock}
                  onChange={(event) => setEndClock(event.target.value)}
                />
              )}
            </FormField>
          </div>
        </form>
      </Dialog>
    </AppShell>
  );
}
