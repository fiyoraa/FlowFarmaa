import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveStoredSession } from '../api/client';
import { coldChainApi, notificationsApi, pickupApi, prescriptionsApi } from '../api/endpoints';
import { AuthProvider } from '../contexts/AuthContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { AdminColdChainPage } from '../pages/admin/AdminColdChainPage';
import { PatientDashboardPage } from '../pages/patient/PatientDashboardPage';
import { NotificationsPage } from '../pages/shared/NotificationsPage';

describe('Cold-Chain Excursions, Patient NEEDS_ATTENTION/AT_RISK & Notifications', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  function wrap(node: React.ReactNode) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter>{node}</MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    );
  }

  it('displays NEEDS_ATTENTION prescription, AT_RISK booking, and unread alert in PatientDashboardPage', async () => {
    saveStoredSession({
      user: {
        id: 'user-budi',
        email: 'patient.budi@flowfarmaa.test',
        fullName: 'Budi Santoso',
        role: 'PATIENT',
        pharmacyId: null,
        patientId: 'pt-budi',
        medicalRecordNumber: 'MRN-2026-0001',
        licenseNumber: null,
      },
      accessToken: 'tok',
      refreshToken: 'ref',
    });

    vi.spyOn(prescriptionsApi, 'list').mockResolvedValue({
      items: [
        {
          id: 'rx-cold',
          prescriptionNumber: 'RX-2026-COLD',
          pharmacyId: 'depot-a',
          patientId: 'pt-budi',
          doctorId: 'doc-1',
          status: 'NEEDS_ATTENTION',
          isCompounded: false,
          submittedAt: '2026-12-07T01:00:00.000Z',
          expiresAt: '2026-12-10T01:00:00.000Z',
          items: [
            {
              id: 'i-1',
              drugId: 'd-bio',
              drugName: 'Adalimumab-F',
              dose: '40 mg',
              frequency: 'Every 2 weeks',
              quantity: 2,
              instructions: 'Keep refrigerated',
            },
          ],
        },
      ],
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });

    vi.spyOn(pickupApi, 'listBookings').mockResolvedValue({
      items: [
        {
          id: 'bk-1',
          bookingCode: 'BK-2026-0001',
          prescriptionId: 'rx-cold',
          prescriptionNumber: 'RX-2026-COLD',
          slotId: 'slot-1',
          counterCode: 'CTR-A1',
          counterName: 'Counter 1',
          slotStartTime: '2026-12-08T03:00:00.000Z',
          slotEndTime: '2026-12-08T04:00:00.000Z',
          patientId: 'pt-budi',
          status: 'CONFIRMED',
          isAtRisk: true,
          atRiskReason: 'Cold-chain excursion in FRIDGE-A1 affected prescription stock',
          checkedInAt: null,
          completedAt: null,
          cancelledAt: null,
          cancelReason: null,
          createdAt: '2026-12-07T02:00:00.000Z',
        },
      ],
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });

    vi.spyOn(notificationsApi, 'list').mockResolvedValue({
      items: [
        {
          id: 'n-1',
          userId: 'user-budi',
          pharmacyId: 'depot-a',
          targetRole: 'PATIENT',
          type: 'PICKUP_AT_RISK',
          title: 'Pickup booking BK-2026-0001 is at risk',
          message: 'Your scheduled pharmacy pickup is pending cold-chain re-verification.',
          relatedEntityType: 'PickupBooking',
          relatedEntityId: 'bk-1',
          isRead: false,
          readAt: null,
          createdAt: '2026-12-07T03:00:00.000Z',
        },
      ],
      unreadCount: 1,
      meta: { page: 1, limit: 3, total: 1, totalPages: 1 },
    });

    wrap(<PatientDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('RX-2026-COLD')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/The pharmacy is resolving a stock issue for this prescription/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/^At risk$/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Cold-chain excursion in FRIDGE-A1 affected prescription stock/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/You have 1 unread message/i)).toBeInTheDocument();
  });

  it('allows marking notifications read and resolving excursion batches in AdminColdChainPage', async () => {
    saveStoredSession({
      user: {
        id: 'admin-a',
        email: 'admin.depota@flowfarmaa.test',
        fullName: 'Rina Kusuma',
        role: 'PHARMACY_ADMIN',
        pharmacyId: 'depot-a',
        patientId: null,
        medicalRecordNumber: null,
        licenseNumber: 'SIPA-001',
      },
      accessToken: 'tok',
      refreshToken: 'ref',
    });

    vi.spyOn(notificationsApi, 'list').mockResolvedValue({
      items: [
        {
          id: 'notif-1',
          userId: 'admin-a',
          pharmacyId: 'depot-a',
          targetRole: 'PHARMACY_ADMIN',
          type: 'COLD_CHAIN_EXCURSION',
          title: 'Cold-chain excursion detected in FRIDGE-A1',
          message: 'Peak 12.6C exceeded threshold.',
          relatedEntityType: 'ExcursionEvent',
          relatedEntityId: 'exc-1',
          isRead: false,
          readAt: null,
          createdAt: '2026-12-07T03:00:00.000Z',
        },
      ],
      unreadCount: 1,
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });

    const markReadSpy = vi.spyOn(notificationsApi, 'markAsRead').mockResolvedValue({
      id: 'notif-1',
      userId: 'admin-a',
      pharmacyId: 'depot-a',
      targetRole: 'PHARMACY_ADMIN',
      type: 'COLD_CHAIN_EXCURSION',
      title: 'Cold-chain excursion detected in FRIDGE-A1',
      message: 'Peak 12.6C exceeded threshold.',
      relatedEntityType: 'ExcursionEvent',
      relatedEntityId: 'exc-1',
      isRead: true,
      readAt: '2026-12-07T03:05:00.000Z',
      createdAt: '2026-12-07T03:00:00.000Z',
    });

    const { unmount } = wrap(<NotificationsPage />);
    const markBtn = await screen.findByRole('button', { name: /Mark as read/i });
    fireEvent.click(markBtn);
    await waitFor(() => {
      expect(markReadSpy).toHaveBeenCalledWith('notif-1');
    });
    unmount();

    vi.spyOn(coldChainApi, 'listRefrigerators').mockResolvedValue([
      {
        id: 'fridge-a1',
        pharmacyId: 'depot-a',
        storageLocationId: 'loc-a1',
        code: 'FRIDGE-A1',
        name: 'Depot A Main Insulin Fridge',
        minTempCelsius: 2,
        maxTempCelsius: 8,
        maxExcursionMinutes: 30,
        isActive: true,
        activeBatchCount: 0,
        quarantinedBatchCount: 1,
        activeExcursionId: 'exc-1',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ]);

    vi.spyOn(coldChainApi, 'listReadings').mockResolvedValue([
      {
        id: 'log-1',
        refrigeratorId: 'fridge-a1',
        pharmacyId: 'depot-a',
        temperatureCelsius: 12.6,
        minSafeCelsius: 2,
        maxSafeCelsius: 8,
        isOutOfRange: true,
        recordedAt: '2026-12-07T03:00:00.000Z',
        ingestedAt: '2026-12-07T03:00:00.000Z',
      },
    ]);

    vi.spyOn(coldChainApi, 'listExcursions').mockResolvedValue({
      items: [
        {
          id: 'exc-1',
          refrigeratorId: 'fridge-a1',
          refrigeratorCode: 'FRIDGE-A1',
          pharmacyId: 'depot-a',
          status: 'ACTIVE',
          startedAt: '2026-12-07T02:24:00.000Z',
          detectedAt: '2026-12-07T03:00:00.000Z',
          resolvedAt: null,
          peakTemperatureCelsius: 12.6,
          minTemperatureCelsius: 9.2,
          thresholdMinCelsius: 2,
          thresholdMaxCelsius: 8,
          quarantinedBatchIds: ['batch-a1-uuid'],
          reallocatedReservationCount: 1,
          needsAttentionPrescriptionIds: ['rx-cold'],
          resolutions: [],
        },
      ],
      meta: { page: 1, limit: 25, total: 1, totalPages: 1 },
    });

    const resolveSpy = vi.spyOn(coldChainApi, 'resolveExcursionBatch').mockResolvedValue({
      id: 'exc-1',
      refrigeratorId: 'fridge-a1',
      refrigeratorCode: 'FRIDGE-A1',
      pharmacyId: 'depot-a',
      status: 'RESOLVED',
      startedAt: '2026-12-07T02:24:00.000Z',
      detectedAt: '2026-12-07T03:00:00.000Z',
      resolvedAt: '2026-12-07T03:10:00.000Z',
      peakTemperatureCelsius: 12.6,
      minTemperatureCelsius: 9.2,
      thresholdMinCelsius: 2,
      thresholdMaxCelsius: 8,
      quarantinedBatchIds: ['batch-a1-uuid'],
      reallocatedReservationCount: 1,
      needsAttentionPrescriptionIds: ['rx-cold'],
      resolutions: [
        {
          batchId: 'batch-a1-uuid',
          action: 'DISCARD',
          reason: 'Exceeded 8C threshold',
          resolvedByUserId: 'admin-a',
          resolvedAt: '2026-12-07T03:10:00.000Z',
        },
      ],
    });

    wrap(<AdminColdChainPage />);

    await waitFor(() => {
      expect(screen.getByText('12.6°C')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Discard batch/i }));

    const reason = await screen.findByLabelText(/Reason, recorded in the ledger/i);
    fireEvent.change(reason, { target: { value: 'Exceeded 8C threshold' } });
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /Discard batch/i }),
    );

    await waitFor(() => {
      expect(resolveSpy).toHaveBeenCalledWith('exc-1', 'batch-a1-uuid', {
        action: 'DISCARD',
        reason: 'Exceeded 8C threshold',
      });
    });
  });
});
