import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Bell, CalendarCheck2, Check, Clock, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { notificationsApi, pickupApi, prescriptionsApi } from '../../api/endpoints';
import type { PickupBooking, PrescriptionDetail, PrescriptionStatus } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Modal } from '../../components/ui/Modal';
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  SuccessBanner,
} from '../../components/ui/StateFeedback';
import {
  Badge,
  BookingStatusBadge,
  PrescriptionStatusBadge,
} from '../../components/ui/StatusBadge';

const TIMELINE_STEPS: Array<{ key: PrescriptionStatus; label: string }> = [
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'VERIFIED', label: 'Verified' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY', label: 'Ready' },
  { key: 'DISPENSED', label: 'Dispensed' },
];

function getStepTimestamp(
  rx: PrescriptionDetail,
  key: PrescriptionStatus,
): string | null | undefined {
  switch (key) {
    case 'SUBMITTED':
      return rx.submittedAt;
    case 'VERIFIED':
      return rx.verifiedAt;
    case 'PREPARING':
      return rx.preparingAt;
    case 'READY':
      return rx.readyAt;
    case 'DISPENSED':
      return rx.dispensedAt;
    default:
      return null;
  }
}

function PrescriptionTimeline({ rx }: { rx: PrescriptionDetail }) {
  const activeStepIndex = TIMELINE_STEPS.findIndex((s) => s.key === rx.status);
  const completedCount =
    activeStepIndex >= 0
      ? activeStepIndex
      : rx.dispensedAt
        ? 4
        : rx.readyAt
          ? 3
          : rx.preparingAt
            ? 2
            : rx.verifiedAt
              ? 1
              : 0;

  return (
    <ol aria-label="Prescription progress" className="grid grid-cols-5 gap-2">
      {TIMELINE_STEPS.map((step, index) => {
        const ts = getStepTimestamp(rx, step.key);
        const reached =
          activeStepIndex >= 0 ? index <= activeStepIndex : index <= completedCount && Boolean(ts);
        const isCurrent = rx.status === step.key;

        return (
          <li key={step.key} className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  isCurrent
                    ? 'bg-teal-600 text-white ring-2 ring-teal-200 dark:bg-teal-500 dark:text-slate-950 dark:ring-teal-900'
                    : reached
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                      : 'border border-slate-300 bg-white text-slate-400 dark:border-[#243636] dark:bg-[#0D1414]'
                }`}
              >
                {reached && !isCurrent ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span
                className={`truncate text-xs font-medium ${
                  reached
                    ? 'text-slate-900 dark:text-slate-100'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {step.label}
              </span>
            </div>
            <span className="mt-1 pl-7 text-[10px] text-slate-500 dark:text-slate-400">
              {ts
                ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Pending'}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function PatientDashboardPage() {
  const queryClient = useQueryClient();

  const [bookingPickerForRx, setBookingPickerForRx] = useState<PrescriptionDetail | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [cancelBookingTarget, setCancelBookingTarget] = useState<PickupBooking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const prescriptionsQuery = useQuery({
    queryKey: ['patient', 'prescriptions'],
    queryFn: () => prescriptionsApi.list({ limit: 50 }),
    refetchInterval: 15_000,
  });

  const bookingsQuery = useQuery({
    queryKey: ['patient', 'bookings'],
    queryFn: () => pickupApi.listBookings({ limit: 50 }),
    refetchInterval: 15_000,
  });

  const unreadNotifsQuery = useQuery({
    queryKey: ['notifications', 'patient-banner'],
    queryFn: () => notificationsApi.list({ isRead: false, limit: 3 }),
    refetchInterval: 15_000,
  });

  const slotsQuery = useQuery({
    queryKey: ['patient', 'available-slots', bookingPickerForRx?.pharmacyId],
    queryFn: () =>
      pickupApi.listSlots({
        pharmacyId: bookingPickerForRx!.pharmacyId,
        availableOnly: true,
      }),
    enabled: Boolean(bookingPickerForRx),
  });

  const bookMutation = useMutation({
    mutationFn: (payload: { prescriptionId: string; slotId: string }) =>
      pickupApi.createBooking(payload),
    onSuccess: (created) => {
      setBannerMessage(`Pickup slot confirmed! Booking code: ${created.bookingCode}`);
      setBookingPickerForRx(null);
      setSelectedSlotId(null);
      void queryClient.invalidateQueries({ queryKey: ['patient', 'bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['patient', 'available-slots'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      pickupApi.cancelBooking(id, { reason: reason.trim() || undefined }),
    onSuccess: (updated) => {
      setBannerMessage(`Booking ${updated.bookingCode} cancelled.`);
      setCancelBookingTarget(null);
      setCancelReason('');
      void queryClient.invalidateQueries({ queryKey: ['patient', 'bookings'] });
    },
  });

  const prescriptions = prescriptionsQuery.data?.items ?? [];
  const bookings = bookingsQuery.data?.items ?? [];
  const unreadNotifs = unreadNotifsQuery.data?.items ?? [];
  const unreadTotal = unreadNotifsQuery.data?.unreadCount ?? 0;

  return (
    <AppShell
      title="My Prescriptions & Pickup Slots"
      subtitle="Follow prescription preparation progress and schedule a counter pickup time"
    >
      <div className="space-y-6">
        <SuccessBanner message={bannerMessage} onDismiss={() => setBannerMessage(null)} />

        {unreadTotal > 0 ? (
          <section
            aria-label="Unread pharmacy alerts"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200">
                <Bell className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                <h2 className="text-sm font-semibold">
                  You have {unreadTotal} unread{' '}
                  {unreadTotal === 1 ? 'notification' : 'notifications'}
                </h2>
              </div>
              <Link
                to="/notifications"
                className="text-xs font-semibold text-teal-800 underline hover:text-teal-900 dark:text-teal-300"
              >
                View all notifications
              </Link>
            </div>
            <ul className="mt-2 space-y-1 text-xs text-amber-900 dark:text-amber-200/90">
              {unreadNotifs.map((n) => (
                <li key={n.id}>
                  <span className="font-semibold">{n.title}:</span> {n.message}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {prescriptionsQuery.isLoading ? (
          <LoadingState label="Loading your prescriptions..." />
        ) : prescriptionsQuery.isError ? (
          <ErrorAlert
            error={prescriptionsQuery.error}
            onRetry={() => void prescriptionsQuery.refetch()}
          />
        ) : prescriptions.length === 0 ? (
          <EmptyState
            title="No prescriptions yet"
            description="Prescriptions ordered for your medical record by a hospital doctor will appear here."
          />
        ) : (
          <div className="space-y-4">
            {prescriptions.map((rx) => {
              const rxBookings = bookings.filter((b) => b.prescriptionId === rx.id);
              const activeBooking = rxBookings.find(
                (b) => b.status === 'CONFIRMED' || b.status === 'CHECKED_IN',
              );
              const latestBooking = activeBooking ?? rxBookings[0] ?? null;

              return (
                <article
                  key={rx.id}
                  className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-mono text-base font-semibold text-slate-900 dark:text-white">
                          {rx.prescriptionNumber}
                        </h2>
                        <PrescriptionStatusBadge status={rx.status} />
                        {rx.isCompounded ? <Badge label="Compounded" variant="amber" /> : null}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Submitted {new Date(rx.submittedAt).toLocaleString()} · Valid until{' '}
                        {new Date(rx.expiresAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {/* Timeline */}
                  <div className="overflow-x-auto pb-1">
                    <div className="min-w-[520px]">
                      <PrescriptionTimeline rx={rx} />
                    </div>
                  </div>

                  {/* Alert callouts for exception statuses */}
                  {rx.status === 'NEEDS_ATTENTION' ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <div>
                        <p className="font-semibold">Pharmacy review in progress</p>
                        <p className="mt-0.5">
                          A cold-chain temperature alert temporarily affected stock for this
                          prescription. Our pharmacists are assigning replacement inventory before
                          pickup.
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {rx.status === 'REJECTED' && rx.rejectionReason ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                      <span className="font-semibold">Rejected by pharmacy:</span>{' '}
                      {rx.rejectionReason}
                    </div>
                  ) : null}

                  {/* Medication list */}
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 dark:divide-[#1E2E2E] dark:border-[#1E2E2E] dark:bg-[#0D1414]">
                    {rx.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {item.drugName || 'Medication'}{' '}
                            {item.drugStrength ? (
                              <span className="text-xs text-slate-500">({item.drugStrength})</span>
                            ) : null}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {item.dose} · {item.frequency} · {item.instructions}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Qty {item.quantity}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {/* Pickup booking area */}
                  <div className="border-t border-slate-200 pt-4 dark:border-[#1E2E2E]">
                    {latestBooking ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#243636] dark:bg-[#0D1414]">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <CalendarCheck2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                              {latestBooking.bookingCode}
                            </span>
                            <BookingStatusBadge status={latestBooking.status} />
                            {latestBooking.isAtRisk ? (
                              <Badge label="At risk" variant="rose" />
                            ) : null}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {latestBooking.counterCode} ({latestBooking.counterName}) ·{' '}
                            {new Date(latestBooking.slotStartTime).toLocaleString()} –{' '}
                            {new Date(latestBooking.slotEndTime).toLocaleTimeString()}
                          </p>
                          {latestBooking.isAtRisk && latestBooking.atRiskReason ? (
                            <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                              {latestBooking.atRiskReason}
                            </p>
                          ) : null}
                        </div>

                        {latestBooking.status === 'CONFIRMED' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelBookingTarget(latestBooking);
                              setCancelReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/40"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel booking
                          </button>
                        ) : null}
                      </div>
                    ) : null}

                    {rx.status === 'READY' && !activeBooking ? (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-xs text-teal-800 dark:text-teal-300">
                          <Clock className="h-4 w-4" />
                          Your prescription is ready! Book a counter slot to avoid waiting in line.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setBookingPickerForRx(rx);
                            setSelectedSlotId(null);
                          }}
                          className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950"
                        >
                          Book pickup slot
                        </button>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Book Pickup Slot Modal */}
      <Modal
        open={Boolean(bookingPickerForRx)}
        title={`Select pickup slot for ${bookingPickerForRx?.prescriptionNumber ?? ''}`}
        description="Choose an available pharmacy counter window."
        onClose={() => setBookingPickerForRx(null)}
      >
        <div className="space-y-4">
          <ErrorAlert error={bookMutation.error || slotsQuery.error} />
          {slotsQuery.isLoading ? (
            <LoadingState label="Finding open pickup slots..." />
          ) : (slotsQuery.data ?? []).length === 0 ? (
            <EmptyState
              title="No open slots right now"
              description="No available pickup windows were found for this pharmacy depot yet."
            />
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {(slotsQuery.data ?? []).map((slot) => {
                const isSelected = selectedSlotId === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setSelectedSlotId(slot.id)}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-sm transition-colors ${
                      isSelected
                        ? 'border-teal-600 bg-teal-50 dark:border-teal-500 dark:bg-teal-950/40'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-[#243636] dark:hover:bg-[#1A2828]'
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {slot.counterCode} — {slot.counterName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {new Date(slot.startTime).toLocaleDateString()} ·{' '}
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
                    <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-300">
                      {slot.remainingCapacity} left
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBookingPickerForRx(null)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium dark:border-[#243636]"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!selectedSlotId || bookMutation.isPending}
              onClick={() => {
                if (bookingPickerForRx && selectedSlotId) {
                  bookMutation.mutate({
                    prescriptionId: bookingPickerForRx.id,
                    slotId: selectedSlotId,
                  });
                }
              }}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {bookMutation.isPending ? 'Booking...' : 'Confirm pickup booking'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Cancel Pickup Booking Modal */}
      <Modal
        open={Boolean(cancelBookingTarget)}
        title={`Cancel booking ${cancelBookingTarget?.bookingCode ?? ''}?`}
        description="Cancellation is allowed up to 30 minutes before the slot starts."
        onClose={() => setCancelBookingTarget(null)}
      >
        <div className="space-y-4">
          <ErrorAlert error={cancelMutation.error} />
          <div>
            <label
              htmlFor="cancel-booking-reason"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Reason (optional)
            </label>
            <textarea
              id="cancel-booking-reason"
              rows={2}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Rescheduling to tomorrow morning"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#243636] dark:bg-[#0D1414]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelBookingTarget(null)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium dark:border-[#243636]"
            >
              Keep booking
            </button>
            <button
              type="button"
              disabled={cancelMutation.isPending}
              onClick={() => {
                if (cancelBookingTarget) {
                  cancelMutation.mutate({
                    id: cancelBookingTarget.id,
                    reason: cancelReason,
                  });
                }
              }}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {cancelMutation.isPending ? 'Cancelling...' : 'Confirm cancel'}
            </button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
