import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { pickupApi } from '../../api/endpoints';
import { AppShell } from '../../components/layout/AppShell';
import { Modal } from '../../components/ui/Modal';
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  SuccessBanner,
} from '../../components/ui/StateFeedback';
import { Badge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';

export function AdminPickupPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [dateFilter, setDateFilter] = useState('');
  const [counterModalOpen, setCounterModalOpen] = useState(false);
  const [counterCode, setCounterCode] = useState('');
  const [counterName, setCounterName] = useState('');
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [slotCounterId, setSlotCounterId] = useState('');
  const [slotDate, setSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startClock, setStartClock] = useState('09:00');
  const [endClock, setEndClock] = useState('10:00');
  const [capacity, setCapacity] = useState('10');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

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
      pickupApi.listSlots({
        pharmacyId: user?.pharmacyId ?? undefined,
        date: dateFilter || undefined,
      }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'pickup-counters'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'pickup-slots'] });
  };

  const createCounterMutation = useMutation({
    mutationFn: pickupApi.createCounter,
    onSuccess: (created) => {
      setBannerMessage(`Created pickup counter ${created.code} (${created.name}).`);
      setCounterModalOpen(false);
      setCounterCode('');
      setCounterName('');
      invalidate();
    },
  });

  const createSlotMutation = useMutation({
    mutationFn: pickupApi.createSlot,
    onSuccess: (created) => {
      setBannerMessage(
        `Created slot at counter ${created.counterCode} (capacity ${created.capacity}).`,
      );
      setSlotModalOpen(false);
      invalidate();
    },
  });

  const toggleSlotMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      pickupApi.updateSlot(id, { isActive }),
    onSuccess: () => {
      setBannerMessage('Updated pickup slot availability.');
      invalidate();
    },
  });

  const handleCreateCounter = (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    if (!counterCode.trim() || !counterName.trim()) {
      setValidationError('Counter code and name are required.');
      return;
    }
    createCounterMutation.mutate({ code: counterCode.trim(), name: counterName.trim() });
  };

  const handleCreateSlot = (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    if (!slotCounterId || !slotDate || !startClock || !endClock) {
      setValidationError('Counter, date, start time, and end time are required.');
      return;
    }
    const capNum = Number(capacity);
    if (!Number.isInteger(capNum) || capNum < 1) {
      setValidationError('Capacity must be a positive integer.');
      return;
    }
    const startIso = new Date(`${slotDate}T${startClock}:00`).toISOString();
    const endIso = new Date(`${slotDate}T${endClock}:00`).toISOString();
    if (endIso <= startIso) {
      setValidationError('End time must be later than start time.');
      return;
    }

    createSlotMutation.mutate({
      counterId: slotCounterId,
      slotDate,
      startTime: startIso,
      endTime: endIso,
      capacity: capNum,
    });
  };

  const counters = countersQuery.data ?? [];
  const slots = slotsQuery.data ?? [];

  return (
    <AppShell
      title="Pickup Counters & Time Slots"
      subtitle="Manage pharmacy dispensing counters and time-slot capacities to prevent patient queues"
    >
      <div className="space-y-6">
        <SuccessBanner message={bannerMessage} onDismiss={() => setBannerMessage(null)} />
        <ErrorAlert error={toggleSlotMutation.error} />

        {/* Counters */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Pharmacy counters ({counters.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                setValidationError(null);
                setCounterModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 dark:border-teal-500 dark:text-teal-300"
            >
              <Plus className="h-3.5 w-3.5" />
              Add counter
            </button>
          </div>

          {countersQuery.isLoading ? (
            <div className="mt-3">
              <LoadingState label="Loading counters..." />
            </div>
          ) : counters.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No counters configured yet.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {counters.map((counter) => (
                <div
                  key={counter.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#243636] dark:bg-[#0D1414]"
                >
                  <div>
                    <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                      {counter.code}
                    </p>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {counter.name}
                    </p>
                  </div>
                  <Badge
                    label={counter.isActive ? 'Active' : 'Inactive'}
                    variant={counter.isActive ? 'emerald' : 'slate'}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Slots */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Pickup slots ({slots.length})
              </h2>
              <input
                type="date"
                aria-label="Filter slots by date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs dark:border-[#243636] dark:bg-[#0D1414]"
              />
              {dateFilter ? (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="text-xs font-medium text-teal-700 underline dark:text-teal-400"
                >
                  Clear date
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => {
                setValidationError(null);
                setSlotModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950"
            >
              <CalendarPlus className="h-4 w-4" />
              Create slot
            </button>
          </div>

          {slotsQuery.isLoading ? (
            <div className="mt-4">
              <LoadingState label="Loading pickup slots..." />
            </div>
          ) : slotsQuery.isError ? (
            <div className="mt-4">
              <ErrorAlert error={slotsQuery.error} onRetry={() => void slotsQuery.refetch()} />
            </div>
          ) : slots.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No pickup slots scheduled"
                description="Create time slots so patients with READY prescriptions can reserve pickup times."
              />
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {slots.map((slot) => {
                const pct = Math.min(100, Math.round((slot.booked / slot.capacity) * 100));
                return (
                  <div
                    key={slot.id}
                    className="rounded-xl border border-slate-200 p-4 dark:border-[#243636] dark:bg-[#0D1414]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                          {slot.counterCode} · {slot.slotDate.slice(0, 10)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          {new Date(slot.startTime).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          –{' '}
                          {new Date(slot.endTime).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                      <Badge
                        label={slot.isActive ? 'Open' : 'Paused'}
                        variant={slot.isActive ? 'teal' : 'slate'}
                      />
                    </div>

                    <div className="mt-3">
                      <div className="flex justify-between font-mono text-xs">
                        <span>
                          Booked {slot.booked}/{slot.capacity}
                        </span>
                        <span>{slot.remainingCapacity} left</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        disabled={toggleSlotMutation.isPending}
                        onClick={() =>
                          toggleSlotMutation.mutate({ id: slot.id, isActive: !slot.isActive })
                        }
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-[#243636]"
                      >
                        {slot.isActive ? 'Pause slot' : 'Re-open slot'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <Modal
        open={counterModalOpen}
        title="Add pharmacy pickup counter"
        onClose={() => setCounterModalOpen(false)}
      >
        <form onSubmit={handleCreateCounter} className="space-y-4">
          {validationError ? (
            <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-800">{validationError}</p>
          ) : null}
          <ErrorAlert error={createCounterMutation.error} />
          <div>
            <label htmlFor="ctr-code" className="block text-xs font-medium">
              Counter code
            </label>
            <input
              id="ctr-code"
              type="text"
              value={counterCode}
              onChange={(e) => setCounterCode(e.target.value)}
              placeholder="CTR-A3"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            />
          </div>
          <div>
            <label htmlFor="ctr-name" className="block text-xs font-medium">
              Counter name
            </label>
            <input
              id="ctr-name"
              type="text"
              value={counterName}
              onChange={(e) => setCounterName(e.target.value)}
              placeholder="Fast-Track Outpatient Counter 3"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCounterModalOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm dark:border-[#243636]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createCounterMutation.isPending}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Create counter
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={slotModalOpen}
        title="Create pickup slot"
        onClose={() => setSlotModalOpen(false)}
      >
        <form onSubmit={handleCreateSlot} className="space-y-4">
          {validationError ? (
            <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-800">{validationError}</p>
          ) : null}
          <ErrorAlert error={createSlotMutation.error} />
          <div>
            <label htmlFor="slot-ctr" className="block text-xs font-medium">
              Counter
            </label>
            <select
              id="slot-ctr"
              value={slotCounterId}
              onChange={(e) => setSlotCounterId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            >
              {counters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="slot-date" className="block text-xs font-medium">
                Date
              </label>
              <input
                id="slot-date"
                type="date"
                value={slotDate}
                onChange={(e) => setSlotDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="slot-cap" className="block text-xs font-medium">
                Capacity
              </label>
              <input
                id="slot-cap"
                type="number"
                min={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="slot-start" className="block text-xs font-medium">
                Start time
              </label>
              <input
                id="slot-start"
                type="time"
                value={startClock}
                onChange={(e) => setStartClock(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
            <div>
              <label htmlFor="slot-end" className="block text-xs font-medium">
                End time
              </label>
              <input
                id="slot-end"
                type="time"
                value={endClock}
                onChange={(e) => setEndClock(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSlotModalOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm dark:border-[#243636]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createSlotMutation.isPending}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Create slot
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
