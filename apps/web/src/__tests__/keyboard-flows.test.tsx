import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveStoredSession } from '../api/client';
import {
  authApi,
  coldChainApi,
  inventoryApi,
  notificationsApi,
  pickupApi,
  prescriptionsApi,
} from '../api/endpoints';
import type { PickupBooking, PickupSlot, UserProfile } from '../api/types';
import { ToastProvider } from '../components/ui/Toast';
import { AuthProvider } from '../contexts/AuthContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { LoginPage } from '../pages/auth/LoginPage';
import { PatientDashboardPage } from '../pages/patient/PatientDashboardPage';
import { PharmacistQueuePage } from '../pages/pharmacist/PharmacistQueuePage';
import { PrescriptionDetailPage } from '../pages/pharmacist/PrescriptionDetailPage';

/*
 * Three flows walked the way a keyboard user walks them: sign in, verify a
 * prescription, and book a pickup slot. Every step is an activation on a
 * focusable control, plus the keys that change a value in place. Nothing here
 * reaches into component state directly.
 *
 * jsdom does not run implicit form submission for Enter inside a text input,
 * so the sign-in step activates the submit button the way a keyboard user
 * would after tabbing to it. The radiogroup step does check the arrow keys,
 * which are the control's own behaviour and are testable here.
 */

function wrap(initialPath: string, node: React.ReactNode, routes?: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[initialPath]}>
              {routes ? <Routes>{routes}</Routes> : node}
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

function storedUser(overrides: Partial<UserProfile>): UserProfile {
  return {
    id: 'user-1',
    email: 'patient.budi@flowfarmaa.test',
    fullName: 'Budi Santoso',
    role: 'PATIENT',
    pharmacyId: 'depot-a',
    patientId: 'pt-1',
    medicalRecordNumber: 'MRN-2026-0001',
    licenseNumber: null,
    ...overrides,
  };
}

const SLOT_ONE: PickupSlot = {
  id: 'slot-1',
  counterId: 'counter-1',
  counterCode: 'CTR-A1',
  counterName: 'Outpatient counter 1',
  pharmacyId: 'depot-a',
  slotDate: '2026-12-09',
  startTime: '2026-12-09T02:00:00.000Z',
  endTime: '2026-12-09T02:30:00.000Z',
  capacity: 10,
  booked: 4,
  remainingCapacity: 6,
  isActive: true,
};

const SLOT_TWO: PickupSlot = {
  ...SLOT_ONE,
  id: 'slot-2',
  startTime: '2026-12-09T03:00:00.000Z',
  endTime: '2026-12-09T03:30:00.000Z',
  booked: 6,
  remainingCapacity: 4,
};

const BOOKING: PickupBooking = {
  id: 'booking-1',
  bookingCode: 'PU-2026-0101',
  prescriptionId: 'rx-1',
  prescriptionNumber: 'RX-2026-0101',
  slotId: 'slot-1',
  counterCode: 'CTR-A1',
  counterName: 'Outpatient counter 1',
  slotStartTime: SLOT_ONE.startTime,
  slotEndTime: SLOT_ONE.endTime,
  patientId: 'pt-1',
  status: 'CONFIRMED',
  isAtRisk: false,
  atRiskReason: null,
  checkedInAt: null,
  completedAt: null,
  cancelledAt: null,
  cancelReason: null,
  createdAt: '2026-12-08T03:00:00.000Z',
};

/*
 * AuthProvider boots by calling authApi.getMe() when a stored session exists.
 * Left to the real implementation it reaches the network, and the promise
 * settles after the test's own window, setting state outside act and racing the
 * assertions when the full suite runs under load. The sign-in test below covers
 * the real login call; here the bootstrap is stubbed to return the stored user.
 */
function stubAuthBootstrap() {
  vi.spyOn(authApi, 'getMe').mockImplementation(async () => {
    const stored = window.localStorage.getItem('flowfarmaa_auth_v1');
    return stored ? (JSON.parse(stored).user as never) : (undefined as never);
  });
}

describe('keyboard flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    stubAuthBootstrap();
    vi.spyOn(notificationsApi, 'list').mockResolvedValue({
      items: [],
      unreadCount: 0,
      meta: { page: 1, limit: 1, total: 0, totalPages: 1 },
    });
  });

  it('signs in by choosing a demo account and submitting with the keyboard', async () => {
    const loginSpy = vi.spyOn(authApi, 'login').mockResolvedValue({
      user: storedUser({ role: 'PHARMACIST', patientId: null, medicalRecordNumber: null }),
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresIn: 900,
    });

    wrap(
      '/login',
      null,
      <Route path="/login" element={<LoginPage />} />,
    );

    // A keyboard user tabs to the demo account list and activates a preset.
    const preset = screen.getByRole('button', { name: /Maya Putri/i });
    preset.focus();
    expect(preset).toHaveFocus();
    fireEvent.click(preset);

    // The preset fills the form; the submit button is the next stop.
    const submit = screen.getByRole('button', { name: 'Sign in' });
    submit.focus();
    expect(submit).toHaveFocus();
    fireEvent.click(submit);

    await waitFor(() =>
      expect(loginSpy).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'pharmacist1.depota@flowfarmaa.test' }),
      ),
    );
  });

  it('verifies a prescription from the address bar route with the verify control', async () => {
    saveStoredSession({
      user: storedUser({
        role: 'PHARMACIST',
        patientId: null,
        medicalRecordNumber: null,
        email: 'pharmacist1.depota@flowfarmaa.test',
        fullName: 'Maya Putri',
        licenseNumber: 'SIPA-101',
      }),
      accessToken: 'token-1',
      refreshToken: 'refresh-1',
    });

    vi.spyOn(prescriptionsApi, 'getById').mockResolvedValue({
      id: 'rx-1',
      prescriptionNumber: 'RX-2026-0101',
      pharmacyId: 'depot-a',
      patientId: 'pt-1',
      patientName: 'Budi Santoso',
      patientMrn: 'MRN-2026-0001',
      doctorId: 'doc-1',
      status: 'SUBMITTED',
      isCompounded: false,
      submittedAt: '2026-12-08T01:00:00.000Z',
      expiresAt: '2026-12-10T01:00:00.000Z',
      items: [
        {
          id: 'item-1',
          drugId: 'drug-1',
          drugName: 'Paracetamol-F',
          drugStrength: '500 mg',
          isControlled: false,
          dose: '500 mg',
          frequency: '3x daily',
          quantity: 12,
          instructions: 'Take after meals',
        },
      ],
    });
    vi.spyOn(prescriptionsApi, 'getSafetyCheck').mockResolvedValue({
      prescriptionId: 'rx-1',
      allergyConflicts: [],
      interactions: [],
      requiresOverride: false,
      hasControlledDrugs: false,
      stockChecks: [
        {
          drugId: 'drug-1',
          drugName: 'Paracetamol-F',
          requestedQuantity: 12,
          eligibleAvailableQuantity: 50,
          hasSufficientStock: true,
        },
      ],
    });
    vi.spyOn(inventoryApi, 'listBatches').mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 },
    });
    const verifySpy = vi
      .spyOn(prescriptionsApi, 'verify')
      .mockResolvedValue({} as never);

    wrap(
      '/pharmacist/prescriptions/rx-1',
      null,
      <Route path="/pharmacist/prescriptions/:id" element={<PrescriptionDetailPage />} />,
    );

    // A clean prescription verifies without an override reason.
    const verify = await screen.findByRole('button', { name: 'Verify and reserve stock' });
    verify.focus();
    expect(verify).toHaveFocus();
    fireEvent.click(verify);

    await waitFor(() => expect(verifySpy).toHaveBeenCalledWith('rx-1', {}));
  });

  it('books a pickup slot, moving between slots with the arrow keys', async () => {
    saveStoredSession({
      user: storedUser({}),
      accessToken: 'token-1',
      refreshToken: 'refresh-1',
    });

    vi.spyOn(prescriptionsApi, 'list').mockResolvedValue({
      items: [
        {
          id: 'rx-1',
          prescriptionNumber: 'RX-2026-0101',
          pharmacyId: 'depot-a',
          patientId: 'pt-1',
          patientName: 'Budi Santoso',
          patientMrn: 'MRN-2026-0001',
          doctorId: 'doc-1',
          status: 'READY',
          isCompounded: false,
          submittedAt: '2026-12-08T01:00:00.000Z',
          expiresAt: '2026-12-10T01:00:00.000Z',
          items: [],
        },
      ],
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });
    vi.spyOn(pickupApi, 'listBookings').mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 },
    });
    vi.spyOn(pickupApi, 'listSlots').mockResolvedValue([SLOT_ONE, SLOT_TWO]);
    const bookSpy = vi.spyOn(pickupApi, 'createBooking').mockResolvedValue(BOOKING);

    wrap('/patient', <PatientDashboardPage />);

    // Open the slot dialog.
    const openDialog = await screen.findByRole('button', { name: 'Choose pickup time' });
    openDialog.focus();
    fireEvent.click(openDialog);

    // The first slot is the group's tab stop; Arrow down moves and selects.
    const first = await screen.findByRole('radio', { name: /09:00/ });
    await waitFor(() => expect(first).toHaveAttribute('tabindex', '0'));
    first.focus();
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'ArrowDown' });

    // Selection followed focus: the second slot reports itself checked.
    const second = await screen.findByRole('radio', { name: /10:00/ });
    await waitFor(() => expect(second).toHaveAttribute('aria-checked', 'true'));

    fireEvent.click(screen.getByRole('button', { name: /^Book / }));

    await waitFor(() =>
      expect(bookSpy).toHaveBeenCalledWith({ prescriptionId: 'rx-1', slotId: 'slot-2' }),
    );
  });
});

describe('queue row keyboard behaviour', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    stubAuthBootstrap();
  });

  it('a queue row is a tab stop that selects on Enter and Space', async () => {
    saveStoredSession({
      user: storedUser({
        role: 'PHARMACIST',
        patientId: null,
        medicalRecordNumber: null,
        email: 'pharmacist1.depota@flowfarmaa.test',
        fullName: 'Maya Putri',
        licenseNumber: 'SIPA-101',
      }),
      accessToken: 'token-1',
      refreshToken: 'refresh-1',
    });

    vi.spyOn(notificationsApi, 'list').mockResolvedValue({
      items: [],
      unreadCount: 0,
      meta: { page: 1, limit: 1, total: 0, totalPages: 1 },
    });
    vi.spyOn(inventoryApi, 'getOverview').mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 },
    });
    vi.spyOn(coldChainApi, 'listRefrigerators').mockResolvedValue([]);
    vi.spyOn(prescriptionsApi, 'list').mockResolvedValue({
      items: [
        {
          id: 'rx-1',
          prescriptionNumber: 'RX-2026-0101',
          pharmacyId: 'depot-a',
          patientId: 'pt-1',
          patientName: 'Budi Santoso',
          patientMrn: 'MRN-2026-0001',
          doctorId: 'doc-1',
          status: 'SUBMITTED',
          isCompounded: false,
          submittedAt: new Date().toISOString(),
          expiresAt: '2026-12-20T01:00:00.000Z',
          items: [
            {
              id: 'item-1',
              drugId: 'drug-1',
              drugName: 'Paracetamol-F',
              drugStrength: '500 mg',
              isControlled: false,
              dose: '500 mg',
              frequency: '3x daily',
              quantity: 12,
              instructions: 'Take after meals',
            },
          ],
        },
      ],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });

    wrap('/pharmacist', <PharmacistQueuePage />);

    const row = await screen.findByRole('button', { name: /RX-2026-0101, Budi Santoso/ });
    expect(row).toHaveAttribute('tabindex', '0');

    fireEvent.keyDown(row, { key: 'Enter' });
    await waitFor(() => expect(row).toHaveAttribute('aria-pressed', 'true'));

    // Space selects the same row without error or navigation.
    fireEvent.keyDown(row, { key: ' ' });
    expect(row).toHaveAttribute('aria-pressed', 'true');
  });
});
