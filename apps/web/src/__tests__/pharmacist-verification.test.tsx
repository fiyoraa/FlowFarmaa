import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveStoredSession } from '../api/client';
import { authApi, inventoryApi, notificationsApi, prescriptionsApi } from '../api/endpoints';
import { PrescriptionDetailPage } from '../pages/pharmacist/PrescriptionDetailPage';
import { AuthProvider } from '../contexts/AuthContext';
import { ThemeProvider } from '../contexts/ThemeContext';

/*
 * AuthProvider boots by calling authApi.getMe() when a stored session exists.
 * Left to the real implementation it reaches the network, and the promise
 * settles after the test's own window, setting state outside act and racing the
 * assertions when the full suite runs under load. The sign-in test in App.test
 * covers the real bootstrap path, so here it is stubbed to return the stored
 * user at once.
 */
function stubAuthBootstrap() {
  vi.spyOn(authApi, 'getMe').mockImplementation(async () => {
    const stored = window.localStorage.getItem('flowfarmaa_auth_v1');
    return stored ? (JSON.parse(stored).user as never) : (undefined as never);
  });
}

describe('Pharmacist Verification Safety, FEFO Preview & Controlled Dual Approval', () => {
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

  function renderDetail(user: { id: string; email: string; fullName: string }) {
    saveStoredSession({
      user: {
        ...user,
        role: 'PHARMACIST',
        pharmacyId: 'depot-a',
        patientId: null,
        medicalRecordNumber: null,
        licenseNumber: 'SIPA-101',
      },
      accessToken: 'token-1',
      refreshToken: 'refresh-1',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/pharmacist/prescriptions/rx-1']}>
              <Routes>
                <Route path="/pharmacist/prescriptions/:id" element={<PrescriptionDetailPage />} />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    );
  }

  it('requires override reason on allergy conflict and renders projected FEFO batch allocation', async () => {
    vi.spyOn(prescriptionsApi, 'getById').mockResolvedValue({
      id: 'rx-1',
      prescriptionNumber: 'RX-2026-0001',
      pharmacyId: 'depot-a',
      patientId: 'pt-1',
      patientName: 'Budi Santoso',
      patientMrn: 'MRN-2026-0001',
      doctorId: 'doc-1',
      status: 'SUBMITTED',
      isCompounded: false,
      submittedAt: '2026-12-07T01:00:00.000Z',
      expiresAt: '2026-12-10T01:00:00.000Z',
      items: [
        {
          id: 'item-1',
          drugId: 'drug-1',
          drugName: 'Amoxicillina-F',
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
      allergyConflicts: [
        {
          drugId: 'drug-1',
          drugName: 'Amoxicillina-F',
          allergen: 'Penicillin',
          severity: 'SEVERE',
          reactionNote: 'Hives',
        },
      ],
      interactions: [],
      requiresOverride: true,
      hasControlledDrugs: false,
      stockChecks: [
        {
          drugId: 'drug-1',
          drugName: 'Amoxicillina-F',
          requestedQuantity: 12,
          eligibleAvailableQuantity: 25,
          hasSufficientStock: true,
        },
      ],
    });

    vi.spyOn(inventoryApi, 'listBatches').mockResolvedValue({
      items: [
        {
          id: 'b-later',
          pharmacyId: 'depot-a',
          drugId: 'drug-1',
          drugSku: 'FF-STD-001',
          drugName: 'Amoxicillina-F',
          storageLocationId: 'loc-1',
          storageLocationCode: 'SHELF-A1',
          refrigeratorId: null,
          batchNumber: 'LOT-LATE',
          manufacturedDate: null,
          expiryDate: '2028-06-01T00:00:00.000Z',
          quantityOnHand: 20,
          quantityReserved: 0,
          availableQuantity: 20,
          status: 'AVAILABLE',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
        {
          id: 'b-soon',
          pharmacyId: 'depot-a',
          drugId: 'drug-1',
          drugSku: 'FF-STD-001',
          drugName: 'Amoxicillina-F',
          storageLocationId: 'loc-1',
          storageLocationCode: 'SHELF-A1',
          refrigeratorId: null,
          batchNumber: 'LOT-SOON',
          manufacturedDate: null,
          expiryDate: '2027-06-01T00:00:00.000Z',
          quantityOnHand: 5,
          quantityReserved: 0,
          availableQuantity: 5,
          status: 'AVAILABLE',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
    });

    const verifySpy = vi.spyOn(prescriptionsApi, 'verify').mockResolvedValue({
      prescription: {
        id: 'rx-1',
        prescriptionNumber: 'RX-2026-0001',
        pharmacyId: 'depot-a',
        patientId: 'pt-1',
        doctorId: 'doc-1',
        status: 'VERIFIED',
        isCompounded: false,
        submittedAt: '2026-12-07T01:00:00.000Z',
        expiresAt: '2026-12-10T01:00:00.000Z',
        items: [],
      },
      warnings: [],
      overrideApplied: true,
    });

    renderDetail({ id: 'pharm-1', email: 'pharmacist1.depota@flowfarmaa.test', fullName: 'Maya' });

    await waitFor(() => {
      expect(screen.getByText(/1 allergy conflict/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Amoxicillina-F against Penicillin/i)).toBeInTheDocument();

    // FEFO split: 5 from LOT-SOON, then LOT-LATE covers the remaining 7.
    expect(screen.getByText(/LOT-SOON/i)).toBeInTheDocument();
    expect(screen.getByText(/LOT-LATE/i)).toBeInTheDocument();

    const verifyBtn = screen.getByRole('button', { name: /Verify and reserve stock/i });
    fireEvent.click(verifyBtn);
    expect(
      screen.getByText(/Record why this safety warning is being overridden/i),
    ).toBeInTheDocument();
    expect(verifySpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Why is this safe to dispense/i), {
      target: { value: 'Confirmed prior tolerance with Dr. Andi' },
    });
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledWith('rx-1', {
        overrideReason: 'Confirmed prior tolerance with Dr. Andi',
      });
    });
  });

  it('blocks same verifier pharmacist from approving controlled drug and enables second pharmacist', async () => {
    vi.spyOn(prescriptionsApi, 'getById').mockResolvedValue({
      id: 'rx-1',
      prescriptionNumber: 'RX-2026-CTRL',
      pharmacyId: 'depot-a',
      patientId: 'pt-1',
      doctorId: 'doc-1',
      status: 'READY',
      isCompounded: false,
      verifiedById: 'pharm-1',
      controlledApprovedById: null,
      submittedAt: '2026-12-07T01:00:00.000Z',
      expiresAt: '2026-12-10T01:00:00.000Z',
      items: [
        {
          id: 'item-1',
          drugId: 'drug-ctrl',
          drugName: 'Codeina-F',
          isControlled: true,
          dose: '30 mg',
          frequency: '2x daily',
          quantity: 6,
          instructions: 'Controlled analgesic',
        },
      ],
    });

    // Signed in as pharm-1 (the verifier) -> must not be allowed to self-approve
    const { unmount } = renderDetail({
      id: 'pharm-1',
      email: 'pharmacist1.depota@flowfarmaa.test',
      fullName: 'Maya',
    });

    await waitFor(() => {
      expect(screen.getByText(/You verified this prescription/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Dispense medication/i })).toBeDisabled();
    unmount();

    // Signed in as pharm-2 -> Approve button appears
    const approveSpy = vi.spyOn(prescriptionsApi, 'approveControlled').mockResolvedValue({
      id: 'rx-1',
      prescriptionNumber: 'RX-2026-CTRL',
      pharmacyId: 'depot-a',
      patientId: 'pt-1',
      doctorId: 'doc-1',
      status: 'READY',
      isCompounded: false,
      verifiedById: 'pharm-1',
      controlledApprovedById: 'pharm-2',
      submittedAt: '2026-12-07T01:00:00.000Z',
      expiresAt: '2026-12-10T01:00:00.000Z',
      items: [],
    });

    renderDetail({
      id: 'pharm-2',
      email: 'pharmacist2.depota@flowfarmaa.test',
      fullName: 'Bagas',
    });

    const approveBtn = await screen.findByRole('button', {
      name: /Approve controlled dispensing/i,
    });
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith('rx-1');
    });
  });
});
