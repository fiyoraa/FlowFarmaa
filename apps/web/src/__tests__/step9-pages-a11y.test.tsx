import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, it, vi } from 'vitest';
import { saveStoredSession } from '../api/client';
import { drugsApi, notificationsApi, pickupApi } from '../api/endpoints';
import type { Drug, PickupBooking, PickupCounter, PickupSlot, UserProfile } from '../api/types';
import { ToastProvider } from '../components/ui/Toast';
import { AuthProvider } from '../contexts/AuthContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { AdminDrugsPage } from '../pages/admin/AdminDrugsPage';
import { AdminPickupPage } from '../pages/admin/AdminPickupPage';
import { PharmacistPickupsPage } from '../pages/pharmacist/PharmacistPickupsPage';
import { NotificationsPage } from '../pages/shared/NotificationsPage';
import { expectNoA11yViolations } from './a11y-helpers';

/*
 * Axe over the whole of each step 9 page in its populated state, not only the
 * primitives. Rendered inside the real shell so the landmark, heading and
 * label checks run against the markup a person actually meets.
 */

const ADMIN: UserProfile = {
  id: 'admin-1',
  email: 'admin.depota@flowfarmaa.test',
  fullName: 'Rina Kusuma',
  role: 'PHARMACY_ADMIN',
  pharmacyId: 'depot-a',
  patientId: null,
  medicalRecordNumber: null,
  licenseNumber: null,
};

function wrap(node: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter>{node}</MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const COUNTER: PickupCounter = {
  id: 'counter-1',
  pharmacyId: 'depot-a',
  code: 'CTR-A1',
  name: 'Outpatient counter 1',
  isActive: true,
};

const SLOT: PickupSlot = {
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

const BOOKING: PickupBooking = {
  id: 'booking-1',
  bookingCode: 'PU-2026-0101',
  prescriptionId: 'rx-1',
  prescriptionNumber: 'RX-2026-0101',
  slotId: 'slot-1',
  counterCode: 'CTR-A1',
  counterName: 'Outpatient counter 1',
  slotStartTime: SLOT.startTime,
  slotEndTime: SLOT.endTime,
  patientId: 'pt-1',
  status: 'CONFIRMED',
  isAtRisk: true,
  atRiskReason: 'The prescription is waiting on cold-chain stock.',
  checkedInAt: null,
  completedAt: null,
  cancelledAt: null,
  cancelReason: null,
  createdAt: '2026-12-08T03:00:00.000Z',
};

const DRUG: Drug = {
  id: 'drug-1',
  sku: 'FF-STD-001',
  genericName: 'Insulin Glargina-F',
  form: 'INJECTION',
  strength: '100 units/mL',
  unit: 'vial',
  drugClass: 'Long-acting insulin',
  isControlled: false,
  maxControlledQuantity: null,
  requiresColdChain: true,
  reorderLevel: 8,
  unitPrice: '125000',
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('step 9 pages accessibility', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    saveStoredSession({ user: ADMIN, accessToken: 'token-1', refreshToken: 'refresh-1' });

    vi.spyOn(notificationsApi, 'list').mockResolvedValue({
      items: [],
      unreadCount: 0,
      meta: { page: 1, limit: 1, total: 0, totalPages: 1 },
    });
  });

  it('notifications page with an unread item', async () => {
    vi.spyOn(notificationsApi, 'list').mockResolvedValue({
      items: [
        {
          id: 'notif-1',
          userId: 'admin-1',
          pharmacyId: 'depot-a',
          targetRole: 'PHARMACY_ADMIN',
          type: 'LOW_STOCK',
          title: 'Adalimumab-F is below its reorder level',
          message: '4 left, reorder at 8.',
          relatedEntityType: 'Drug',
          relatedEntityId: 'drug-1',
          isRead: false,
          readAt: null,
          createdAt: '2026-12-08T03:00:00.000Z',
        },
      ],
      unreadCount: 1,
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });

    const { container } = wrap(<NotificationsPage />);
    await screen.findByRole('button', { name: 'Mark as read' });
    await expectNoA11yViolations(container, 'notifications page');
  });

  it('counter pickups with an at-risk booking', async () => {
    vi.spyOn(pickupApi, 'listBookings').mockResolvedValue({
      items: [BOOKING],
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });

    const { container } = wrap(<PharmacistPickupsPage />);
    await screen.findByText('PU-2026-0101');
    await expectNoA11yViolations(container, 'counter pickups');
  });

  it('counters and slots with data', async () => {
    vi.spyOn(pickupApi, 'listCounters').mockResolvedValue([COUNTER]);
    vi.spyOn(pickupApi, 'listSlots').mockResolvedValue([SLOT]);

    const { container } = wrap(<AdminPickupPage />);
    await screen.findByText('Outpatient counter 1');
    await expectNoA11yViolations(container, 'counters and slots');
  });

  it('drug formulary with a medication row', async () => {
    vi.spyOn(drugsApi, 'list').mockResolvedValue({
      items: [DRUG],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });

    const { container } = wrap(<AdminDrugsPage />);
    await screen.findByText('Insulin Glargina-F');
    await expectNoA11yViolations(container, 'drug formulary');
  });
});
