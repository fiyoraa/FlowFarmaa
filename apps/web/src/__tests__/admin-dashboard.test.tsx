import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveStoredSession } from '../api/client';
import {
  handleSandboxRequest,
  resetSandboxState,
  triggerSandboxFridgeExcursion,
} from '../api/demo-sandbox';
import { analyticsApi, coldChainApi, notificationsApi } from '../api/endpoints';
import { AuthProvider } from '../contexts/AuthContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';

describe('Phase 7 Admin Analytics Dashboard & Static GitHub Pages Sandbox', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();

    vi.spyOn(notificationsApi, 'list').mockResolvedValue({
      items: [],
      unreadCount: 0,
      meta: { page: 1, limit: 1, total: 0, totalPages: 1 },
    });
  });

  it('renders the attention strip, waiting-time summary, and cold-chain risk tables in AdminDashboardPage', async () => {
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

    vi.spyOn(coldChainApi, 'listRefrigerators').mockResolvedValue([
      {
        id: 'fridge-a1',
        pharmacyId: 'depot-a',
        storageLocationId: 'loc-a1',
        code: 'FRIDGE-A1',
        name: 'Depot A Main Fridge',
        minTempCelsius: 2,
        maxTempCelsius: 8,
        maxExcursionMinutes: 30,
        isActive: true,
        activeBatchCount: 3,
        quarantinedBatchCount: 0,
        activeExcursionId: null,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ]);

    vi.spyOn(analyticsApi, 'getDashboard').mockResolvedValue({
      pharmacyId: 'depot-a',
      pharmacyName: 'Main Outpatient Pharmacy',
      days: 14,
      waitingTime: {
        nonCompoundedTargetMinutes: 30,
        compoundedTargetMinutes: 60,
        overallAvgMinutes: 22.5,
        overallP90Minutes: 29.0,
        daily: [
          {
            date: '2026-12-07',
            nonCompoundedAvg: 22.5,
            nonCompoundedP90: 29,
            compoundedAvg: null,
            compoundedP90: null,
            dispensedCount: 4,
          },
        ],
      },
      prescriptionsByStatus: [
        { status: 'SUBMITTED', count: 2 },
        { status: 'DISPENSED', count: 4 },
      ],
      topDispensedDrugs: [
        {
          drugId: 'drug-met',
          sku: 'FF-STD-013',
          genericName: 'Metformina-F',
          totalUnitsDispensed: 40,
          dispenseMovementCount: 3,
        },
      ],
      stockAlerts: [
        {
          drugId: 'drug-bio',
          sku: 'FF-COLD-003',
          genericName: 'Adalimumab-F (Biologic)',
          reorderLevel: 8,
          availableQuantity: 4,
          severity: 'LOW_STOCK',
        },
      ],
      nearExpiry: {
        totalEstimatedValueAtRisk: 5880000,
        batches: [
          {
            batchId: 'batch-bio',
            batchNumber: 'BIO-2026-A1',
            drugId: 'drug-bio',
            drugName: 'Adalimumab-F (Biologic)',
            expiryDate: '2027-01-20',
            daysUntilExpiry: 44,
            quantityOnHand: 6,
            unitPrice: 980000,
            estimatedValueAtRisk: 5880000,
            status: 'AVAILABLE',
          },
        ],
      },
      pickupMetrics: {
        totalCapacity: 20,
        totalBooked: 6,
        utilizationPercent: 30,
        completedCount: 5,
        noShowCount: 1,
        cancelledCount: 0,
        activeCount: 1,
        noShowRatePercent: 16.7,
      },
      controlledDrugSummary: {
        totalControlledPrescriptionsDispensed: 2,
        movementsByType: [{ movementType: 'DISPENSE', totalQuantity: 10, entryCount: 2 }],
      },
      coldChainTimeline: {
        refrigeratorId: 'fridge-a1',
        refrigeratorCode: 'FRIDGE-A1',
        refrigeratorName: 'Depot A Main Fridge',
        minSafeCelsius: 2,
        maxSafeCelsius: 8,
        points: [
          {
            bucketTime: '2026-12-07T04:00:00.000Z',
            avgCelsius: 4.5,
            minCelsius: 4.2,
            maxCelsius: 4.8,
            readingCount: 4,
            hasOutOfRange: false,
          },
        ],
        excursions: [],
      },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter>
              <AdminDashboardPage />
            </MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByText('Waiting time stayed within 30 min on 1 of 1 days.'),
      ).toBeInTheDocument();
    });

    // The attention strip leads the page with what needs action, not KPI tiles.
    expect(screen.getByRole('heading', { name: 'Needs attention' })).toBeInTheDocument();
    expect(screen.getByText('Stock to handle')).toBeInTheDocument();
    expect(
      screen.getByText('1 drug below reorder, 1 batch expiring within 60 days.'),
    ).toBeInTheDocument();

    // The cold-chain chart names the fridge it monitors, so a reader never has
    // to guess which one the values belong to.
    expect(screen.getByRole('heading', { name: 'Temperature history' })).toBeInTheDocument();
    expect(screen.getByText(/FRIDGE-A1, last 14 days/i)).toBeInTheDocument();
  });

  it('supports static GitHub Pages sandbox login, analytics aggregation, and FRIDGE-A1 excursion simulation', async () => {
    resetSandboxState();

    const auth = await handleSandboxRequest<{ user: { role: string } }>('/auth/login', 'POST', {
      email: 'admin.depota@flowfarmaa.test',
      password: 'DemoPass123!',
    });
    expect(auth.user.role).toBe('PHARMACY_ADMIN');

    const result = triggerSandboxFridgeExcursion();
    expect(result.excursionId).toBeTruthy();
    expect(result.reallocatedCount).toBe(1);
    expect(result.needsAttentionCount).toBe(1);

    const dashboard = await handleSandboxRequest<{
      coldChainTimeline: { excursions: Array<{ status: string }> };
    }>('/analytics/dashboard', 'GET', undefined, { days: 14 });
    expect(dashboard.coldChainTimeline.excursions).toHaveLength(1);
    expect(dashboard.coldChainTimeline.excursions[0]?.status).toBe('ACTIVE');
  });
});
