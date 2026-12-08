import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, TriangleAlert, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { pickupApi } from '../../api/endpoints';
import type { PickupBookingStatus } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { EmptyState, ErrorAlert, LoadingState, SuccessBanner } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { PICKUP_BOOKING_STATUS } from '../../lib/labels';
import { formatSlotLine } from '../../lib/format';

const FILTERS: Array<{ value: '' | PickupBookingStatus; label: string }> = [
  { value: '', label: 'All' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'CHECKED_IN', label: 'Checked in' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'NO_SHOW', label: 'No show' },
];

export function PharmacistPickupsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'' | PickupBookingStatus>('');
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const bookingsQuery = useQuery({
    queryKey: ['pharmacist', 'pickup-bookings', statusFilter],
    queryFn: () => pickupApi.listBookings({ status: statusFilter || undefined, limit: 50 }),
    refetchInterval: 15_000,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['pharmacist', 'pickup-bookings'] });
  };

  const checkIn = useMutation({
    mutationFn: (id: string) => pickupApi.checkInBooking(id),
    onSuccess: (updated) => {
      setConfirmation(`Checked in ${updated.bookingCode}.`);
      refresh();
    },
  });

  const complete = useMutation({
    mutationFn: (id: string) => pickupApi.completeBooking(id),
    onSuccess: (updated) => {
      setConfirmation(`Completed pickup ${updated.bookingCode}.`);
      refresh();
    },
  });

  const items = bookingsQuery.data?.items ?? [];

  return (
    <AppShell
      title="Counter pickups"
      subtitle="Check in arriving patients and complete counter handovers"
    >
      <div className="space-y-4">
        <SuccessBanner message={confirmation} onDismiss={() => setConfirmation(null)} />
        <ErrorAlert error={checkIn.error || complete.error} />

        <FilterChipRow label="Filter bookings by status">
          {FILTERS.map((filter) => (
            <FilterChip
              key={filter.label}
              label={filter.label}
              selected={statusFilter === filter.value}
              onClick={() => setStatusFilter(filter.value)}
            />
          ))}
        </FilterChipRow>

        {bookingsQuery.isLoading ? (
          <LoadingState label="Loading pickup bookings" />
        ) : bookingsQuery.isError ? (
          <ErrorAlert error={bookingsQuery.error} onRetry={() => void bookingsQuery.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No pickup bookings"
            description="Bookings appear here once a patient with a ready prescription chooses a time."
          />
        ) : (
          <ul className="space-y-2">
            {items.map((booking) => (
              <li
                key={booking.id}
                className="rounded-panel border border-border bg-surface-panel p-3 sm:p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-body font-semibold text-primary">
                        {booking.bookingCode}
                      </span>
                      <StatusBadge family={PICKUP_BOOKING_STATUS[booking.status].family}>
                        {PICKUP_BOOKING_STATUS[booking.status].label}
                      </StatusBadge>
                      {booking.isAtRisk ? <StatusBadge family="danger">At risk</StatusBadge> : null}
                    </div>
                    <p className="text-body text-secondary">
                      Prescription{' '}
                      <Link
                        to={`/pharmacist/prescriptions/${booking.prescriptionId}`}
                        className="font-mono font-medium text-accent hover:underline"
                      >
                        {booking.prescriptionNumber}
                      </Link>
                    </p>
                    <p className="tabular-nums text-caption text-secondary">
                      {formatSlotLine(booking.slotStartTime, booking.slotEndTime)}, {booking.counterCode}{' '}
                      ({booking.counterName})
                    </p>
                    {booking.isAtRisk && booking.atRiskReason ? (
                      <p className="flex items-start gap-2 text-caption text-danger">
                        <TriangleAlert aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0" />
                        {booking.atRiskReason}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2">
                    {booking.status === 'CONFIRMED' ? (
                      <Button
                        level="primary"
                        icon={<UserCheck aria-hidden="true" className="h-4 w-4" />}
                        loading={checkIn.isPending}
                        loadingLabel="Checking in"
                        onClick={() => checkIn.mutate(booking.id)}
                      >
                        Check in patient
                      </Button>
                    ) : null}
                    {booking.status === 'CHECKED_IN' ? (
                      <Button
                        level="primary"
                        icon={<CheckCircle2 aria-hidden="true" className="h-4 w-4" />}
                        loading={complete.isPending}
                        loadingLabel="Completing pickup"
                        onClick={() => complete.mutate(booking.id)}
                      >
                        Complete pickup
                      </Button>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
