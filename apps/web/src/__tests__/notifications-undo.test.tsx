import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveStoredSession } from '../api/client';
import { notificationsApi } from '../api/endpoints';
import type { NotificationItem } from '../api/types';
import { ToastProvider } from '../components/ui/Toast';
import { AuthProvider } from '../contexts/AuthContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { NotificationsPage } from '../pages/shared/NotificationsPage';

const UNREAD_ITEM: NotificationItem = {
  id: 'notif-1',
  userId: 'user-maya',
  pharmacyId: 'depot-a',
  targetRole: 'PHARMACIST',
  type: 'LOW_STOCK',
  title: 'Adalimumab-F is below its reorder level',
  message: '4 left, reorder at 8.',
  relatedEntityType: 'Drug',
  relatedEntityId: 'drug-bio',
  isRead: false,
  readAt: null,
  createdAt: '2026-12-08T03:00:00.000Z',
};

/**
 * Marking a notification read is reversible, so the toast offers Undo. This
 * walks the whole loop: read, toast, undo, and the call that restores unread.
 */
describe('Notifications undo', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();

    vi.spyOn(notificationsApi, 'list').mockResolvedValue({
      items: [UNREAD_ITEM],
      unreadCount: 1,
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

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

  it('marks a notification read, then restores unread through Undo', async () => {
    saveStoredSession({
      user: {
        id: 'user-maya',
        email: 'pharmacist1.depota@flowfarmaa.test',
        fullName: 'Maya',
        role: 'PHARMACIST',
        pharmacyId: 'depot-a',
        patientId: null,
        medicalRecordNumber: null,
        licenseNumber: 'SIPA-101',
      },
      accessToken: 'token-1',
      refreshToken: 'refresh-1',
    });

    const markReadSpy = vi
      .spyOn(notificationsApi, 'markAsRead')
      .mockResolvedValue({ ...UNREAD_ITEM, isRead: true, readAt: '2026-12-08T04:00:00.000Z' });
    const markUnreadSpy = vi
      .spyOn(notificationsApi, 'markAsUnread')
      .mockResolvedValue({ ...UNREAD_ITEM, isRead: false, readAt: null });

    wrap(<NotificationsPage />);

    const markButton = await screen.findByRole('button', { name: 'Mark as read' });
    fireEvent.click(markButton);

    await waitFor(() => expect(markReadSpy).toHaveBeenCalledWith('notif-1'));

    const undo = await screen.findByRole('button', { name: 'Undo' });
    fireEvent.click(undo);

    await waitFor(() => expect(markUnreadSpy).toHaveBeenCalledWith('notif-1'));
  });
});
