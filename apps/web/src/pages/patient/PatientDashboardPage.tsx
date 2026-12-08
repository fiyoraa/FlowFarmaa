import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CalendarCheck2, CircleAlert, Clock, MapPin } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { notificationsApi, pickupApi, prescriptionsApi } from '../../api/endpoints';
import type { PickupBooking, PrescriptionDetail } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { SlotPicker } from '../../components/ui/SlotPicker';
import { PrescriptionTimeline } from '../../components/ui/PrescriptionTimeline';
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  SuccessBanner,
} from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { PICKUP_BOOKING_STATUS, PRESCRIPTION_STATUS, patientNextStep, plural } from '../../lib/labels';
import { formatRecordDate, formatSlotLine } from '../../lib/format';
import { describeSlot } from '../../lib/slots';

/** The one thing a patient needs to do next, stated before the detail. */
function NextStep({ status }: { status: PrescriptionDetail['status'] }) {
  const isAttention = status === 'NEEDS_ATTENTION' || status === 'REJECTED';
  return (
    <p
      className={[
        'flex items-start gap-2 text-body',
        isAttention ? 'text-danger' : 'text-primary',
      ].join(' ')}
    >
      {isAttention ? (
        <CircleAlert aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
      ) : (
        <Clock aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
      )}
      <span>{patientNextStep(status)}</span>
    </p>
  );
}

function BookingSummary({
  booking,
  onCancel,
  canCancel,
}: {
  booking: PickupBooking;
  onCancel: () => void;
  canCancel: boolean;
}) {
  const family = PICKUP_BOOKING_STATUS[booking.status].family;
  return (
    <div className="rounded-panel border border-border bg-surface-subtle p-3">
      <div className="flex flex-wrap items-center gap-2">
        <CalendarCheck2 aria-hidden="true" className="h-4 w-4 text-ok" />
        <span className="font-mono text-caption font-semibold text-primary">
          {booking.bookingCode}
        </span>
        <StatusBadge family={family}>{PICKUP_BOOKING_STATUS[booking.status].label}</StatusBadge>
        {booking.isAtRisk ? <StatusBadge family="danger">At risk</StatusBadge> : null}
      </div>

      <p className="mt-2 flex items-center gap-2 tabular-nums text-body text-primary">
        <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-secondary" />
        {formatSlotLine(booking.slotStartTime, booking.slotEndTime)}, {booking.counterCode} (
        {booking.counterName})
      </p>

      {booking.isAtRisk && booking.atRiskReason ? (
        <p className="mt-1 text-caption text-danger">{booking.atRiskReason}</p>
      ) : null}

      {canCancel ? (
        <Button level="secondary" size="touch" className="mt-3" onClick={onCancel}>
          Cancel booking
        </Button>
      ) : null}
    </div>
  );
}

export function PatientDashboardPage() {
  const queryClient = useQueryClient();

  const [bookingFor, setBookingFor] = useState<PrescriptionDetail | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PickupBooking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [confirmation, setConfirmation] = useState<string | null>(null);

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

  const unreadQuery = useQuery({
    queryKey: ['notifications', 'patient-banner'],
    queryFn: () => notificationsApi.list({ isRead: false, limit: 3 }),
    refetchInterval: 15_000,
  });

  const slotsQuery = useQuery({
    queryKey: ['patient', 'available-slots', bookingFor?.pharmacyId],
    queryFn: () =>
      pickupApi.listSlots({ pharmacyId: bookingFor!.pharmacyId, availableOnly: true }),
    enabled: Boolean(bookingFor),
  });

  const bookMutation = useMutation({
    mutationFn: (payload: { prescriptionId: string; slotId: string }) =>
      pickupApi.createBooking(payload),
    onSuccess: (created) => {
      const where = describeSlot({
        startTime: created.slotStartTime,
        endTime: created.slotEndTime,
        counterCode: created.counterCode,
        counterName: created.counterName,
      });
      setConfirmation(`Pickup slot booked: ${where}.`);
      setBookingFor(null);
      setSelectedSlotId(null);
      void queryClient.invalidateQueries({ queryKey: ['patient', 'bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['patient', 'available-slots'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      pickupApi.cancelBooking(id, { reason: reason.trim() || undefined }),
    onSuccess: (updated) => {
      setConfirmation(`Booking ${updated.bookingCode} cancelled. You can book a new time.`);
      setCancelTarget(null);
      setCancelReason('');
      void queryClient.invalidateQueries({ queryKey: ['patient', 'bookings'] });
    },
  });

  const prescriptions = prescriptionsQuery.data?.items ?? [];
  const bookings = bookingsQuery.data?.items ?? [];
  const unread = unreadQuery.data?.items ?? [];
  const unreadTotal = unreadQuery.data?.unreadCount ?? 0;
  const selectedSlot = (slotsQuery.data ?? []).find((slot) => slot.id === selectedSlotId) ?? null;

  return (
    <AppShell title="My prescriptions" subtitle="Where each prescription is and when to collect it">
      <div className="space-y-4">
        <SuccessBanner message={confirmation} onDismiss={() => setConfirmation(null)} />

        {unreadTotal > 0 ? (
          <section
            aria-label="Unread pharmacy messages"
            className="rounded-panel border border-warn bg-warn-subtle p-3 text-warn"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-body font-medium">
                <Bell aria-hidden="true" className="h-4 w-4 shrink-0" />
                {unreadTotal === 1 ? 'You have 1 unread message' : `You have ${unreadTotal} unread messages`}
              </p>
              <Link to="/notifications" className="text-caption font-medium text-warn underline">
                View messages
              </Link>
            </div>
            <ul className="mt-2 space-y-1 text-caption">
              {unread.map((n) => (
                <li key={n.id}>
                  <span className="font-medium">{n.title}.</span> {n.message}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {prescriptionsQuery.isLoading ? (
          <LoadingState label="Loading your prescriptions" />
        ) : prescriptionsQuery.isError ? (
          <ErrorAlert
            error={prescriptionsQuery.error}
            onRetry={() => void prescriptionsQuery.refetch()}
          />
        ) : prescriptions.length === 0 ? (
          <EmptyState
            title="No prescriptions yet"
            description="When a hospital doctor writes a prescription for you, it appears here with its next step."
            illustration="clipboard"
          />
        ) : (
          <ul className="space-y-4">
            {prescriptions.map((rx) => {
              const rxBookings = bookings.filter((b) => b.prescriptionId === rx.id);
              const activeBooking =
                rxBookings.find((b) => b.status === 'CONFIRMED' || b.status === 'CHECKED_IN') ??
                null;
              const latestBooking = activeBooking ?? rxBookings[0] ?? null;
              const canBook = rx.status === 'READY' && !activeBooking;

              return (
                <li key={rx.id}>
                  <article className="panel-surface overflow-hidden">
                    {/* Status leads, so a glance answers "where is it". */}
                    <div className="flex flex-wrap items-start justify-between gap-2 p-4">
                      <div className="min-w-0">
                        <p className="font-mono text-caption text-tertiary">{rx.prescriptionNumber}</p>
                        <p className="mt-0.5 text-body font-medium text-primary">
                          {rx.items[0]?.drugName || 'Medication'}
                          {rx.items.length > 1 ? (
                            <span className="font-normal text-secondary"> and {rx.items.length - 1} more</span>
                          ) : null}
                        </p>
                      </div>
                      <StatusBadge family={PRESCRIPTION_STATUS[rx.status].family}>
                        {PRESCRIPTION_STATUS[rx.status].label}
                      </StatusBadge>
                    </div>

                    <div className="px-4">
                      <NextStep status={rx.status} />
                    </div>

                    <div className="mt-3 border-y border-border bg-surface-subtle px-4 py-3">
                      <PrescriptionTimeline
                        status={rx.status}
                        submittedAt={rx.submittedAt}
                        verifiedAt={rx.verifiedAt}
                        preparingAt={rx.preparingAt}
                        readyAt={rx.readyAt}
                        dispensedAt={rx.dispensedAt}
                      />
                    </div>

                    {rx.status === 'REJECTED' && rx.rejectionReason ? (
                      <p className="mx-4 mt-3 rounded-control border border-danger bg-danger-subtle p-3 text-caption text-danger">
                        Reason given by the pharmacy: {rx.rejectionReason}
                      </p>
                    ) : null}

                    <div className="p-4">
                      <h3 className="text-subsection-title text-primary">{plural(rx.items.length, 'medication')}</h3>
                      <ul className="mt-2 divide-y divide-border">
                        {rx.items.map((item) => (
                          <li key={item.id} className="flex items-baseline justify-between gap-3 py-2">
                            <div className="min-w-0">
                              <p className="text-body font-medium text-primary">
                                {item.drugName || 'Medication'}
                                {item.drugStrength ? (
                                  <span className="font-normal text-tertiary"> {item.drugStrength}</span>
                                ) : null}
                              </p>
                              <p className="text-caption text-secondary">
                                {item.dose}, {item.frequency}. {item.instructions}
                              </p>
                            </div>
                            <span className="shrink-0 tabular-nums text-caption text-secondary">
                              {plural(item.quantity, 'unit')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {latestBooking ? (
                      <div className="px-4 pb-4">
                        <BookingSummary
                          booking={latestBooking}
                          canCancel={latestBooking.status === 'CONFIRMED'}
                          onCancel={() => {
                            setCancelTarget(latestBooking);
                            setCancelReason('');
                          }}
                        />
                      </div>
                    ) : null}

                    {canBook ? (
                      <div className="px-4 pb-4">
                        <Button
                          level="primary"
                          size="touch"
                          className="w-full sm:w-auto"
                          onClick={() => {
                            setBookingFor(rx);
                            setSelectedSlotId(null);
                          }}
                        >
                          Choose pickup time
                        </Button>
                      </div>
                    ) : null}

                    <p className="border-t border-border px-4 py-2 text-caption text-tertiary">
                      Submitted {formatRecordDate(rx.submittedAt)}. Collect before {formatRecordDate(rx.expiresAt)}.
                    </p>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog
        open={Boolean(bookingFor)}
        title={`Choose a pickup time for ${bookingFor?.prescriptionNumber ?? 'your prescription'}`}
        description="Pick an open window. You can change it later from this page."
        onClose={() => setBookingFor(null)}
        confirmLabel={
          selectedSlot
            ? `Book ${describeSlot(selectedSlot)}`
            : 'Book this pickup time'
        }
        confirmLoading={bookMutation.isPending}
        onConfirm={() => {
          if (bookingFor && selectedSlotId) {
            bookMutation.mutate({ prescriptionId: bookingFor.id, slotId: selectedSlotId });
          }
        }}
        cancelLabel="Keep looking"
      >
        <ErrorAlert error={bookMutation.error || slotsQuery.error} />
        {selectedSlot ? null : (
          <p className="text-caption text-secondary">Pick a time to continue.</p>
        )}
        <div className="mt-3 max-h-[50vh] overflow-y-auto pr-1">
          {slotsQuery.isLoading ? (
            <LoadingState label="Finding open pickup times" />
          ) : (slotsQuery.data ?? []).length === 0 ? (
            <EmptyState
              title="No open pickup times"
              description="All windows in this depot are booked. Try again later or collect without a booking."
            />
          ) : (
            <SlotPicker
              slots={slotsQuery.data ?? []}
              selectedId={selectedSlotId}
              onSelect={(slot) => setSelectedSlotId(slot.id)}
            />
          )}
        </div>
      </Dialog>

      <Dialog
        open={Boolean(cancelTarget)}
        title={`Cancel booking ${cancelTarget?.bookingCode ?? ''}`}
        description="Cancelling frees the time for another patient. You can book again while the prescription is ready."
        onClose={() => setCancelTarget(null)}
        confirmLabel="Cancel booking"
        confirmLevel="destructive"
        confirmLoading={cancelMutation.isPending}
        onConfirm={() => {
          if (cancelTarget) {
            cancelMutation.mutate({ id: cancelTarget.id, reason: cancelReason });
          }
        }}
        cancelLabel="Keep booking"
      >
        <ErrorAlert error={cancelMutation.error} />
        <label htmlFor="cancel-reason" className="block text-body font-medium text-primary">
          Reason (optional)
        </label>
        <textarea
          id="cancel-reason"
          rows={2}
          value={cancelReason}
          onChange={(event) => setCancelReason(event.target.value)}
          placeholder="For example, I will collect another day"
          className="mt-1 w-full rounded-control border border-border-strong bg-surface-panel px-3 py-2 text-body text-primary placeholder:text-tertiary"
        />
      </Dialog>
    </AppShell>
  );
}
