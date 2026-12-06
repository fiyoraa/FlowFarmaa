import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { pickupApi } from '../../api/endpoints';
import type { PickupBookingStatus } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  SuccessBanner,
} from '../../components/ui/StateFeedback';
import { Badge, BookingStatusBadge } from '../../components/ui/StatusBadge';

const BOOKING_FILTERS: Array<{ value: '' | PickupBookingStatus; label: string }> = [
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
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const bookingsQuery = useQuery({
    queryKey: ['pharmacist', 'pickup-bookings', statusFilter],
    queryFn: () =>
      pickupApi.listBookings({
        status: statusFilter || undefined,
        limit: 50,
      }),
    refetchInterval: 15_000,
  });

  const checkInMutation = useMutation({
    mutationFn: (id: string) => pickupApi.checkInBooking(id),
    onSuccess: (updated) => {
      setBannerMessage(`Checked in booking ${updated.bookingCode}.`);
      void queryClient.invalidateQueries({ queryKey: ['pharmacist', 'pickup-bookings'] });
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => pickupApi.completeBooking(id),
    onSuccess: (updated) => {
      setBannerMessage(`Marked pickup ${updated.bookingCode} as completed.`);
      void queryClient.invalidateQueries({ queryKey: ['pharmacist', 'pickup-bookings'] });
    },
  });

  const items = bookingsQuery.data?.items ?? [];

  return (
    <AppShell
      title="Counter Pickup Desk"
      subtitle="Check in arriving outpatients and complete counter handoffs"
    >
      <div className="space-y-5">
        <SuccessBanner message={bannerMessage} onDismiss={() => setBannerMessage(null)} />
        <ErrorAlert error={checkInMutation.error || completeMutation.error} />

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter bookings by status">
          {BOOKING_FILTERS.map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === opt.value
                  ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#1E2E2E] dark:bg-[#131D1D] dark:text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {bookingsQuery.isLoading ? (
          <LoadingState label="Loading pickup bookings..." />
        ) : bookingsQuery.isError ? (
          <ErrorAlert error={bookingsQuery.error} onRetry={() => void bookingsQuery.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No pickup bookings found"
            description="Patient slot bookings for READY prescriptions will appear here."
          />
        ) : (
          <div className="space-y-3">
            {items.map((booking) => (
              <div
                key={booking.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                      {booking.bookingCode}
                    </span>
                    <BookingStatusBadge status={booking.status} />
                    {booking.isAtRisk ? (
                      <Badge label="At risk (cold chain)" variant="rose" />
                    ) : null}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    Prescription:{' '}
                    <Link
                      to={`/pharmacist/prescriptions/${booking.prescriptionId}`}
                      className="font-mono font-semibold text-teal-700 hover:underline dark:text-teal-400"
                    >
                      {booking.prescriptionNumber}
                    </Link>{' '}
                    · Counter {booking.counterCode} ({booking.counterName})
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Window: {new Date(booking.slotStartTime).toLocaleString()} –{' '}
                    {new Date(booking.slotEndTime).toLocaleTimeString()}
                  </p>
                  {booking.isAtRisk && booking.atRiskReason ? (
                    <p className="flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {booking.atRiskReason}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  {booking.status === 'CONFIRMED' ? (
                    <button
                      type="button"
                      disabled={checkInMutation.isPending}
                      onClick={() => checkInMutation.mutate(booking.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Check in patient
                    </button>
                  ) : null}
                  {booking.status === 'CHECKED_IN' ? (
                    <button
                      type="button"
                      disabled={completeMutation.isPending}
                      onClick={() => completeMutation.mutate(booking.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Complete pickup
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
