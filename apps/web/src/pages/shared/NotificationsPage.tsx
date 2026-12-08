import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { notificationsApi } from '../../api/endpoints';
import type { NotificationItem, NotificationType } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { FilterChip, FilterChipRow } from '../../components/ui/FilterChip';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/Toast';
import { NOTIFICATION_TYPE, type BadgeFamily } from '../../lib/labels';
import { formatRecordDate, formatClock } from '../../lib/format';

/** Badge family per notification type. Labels come from the one label map. */
const TYPE_FAMILY: Record<NotificationType, BadgeFamily> = {
  COLD_CHAIN_EXCURSION: 'danger',
  PRESCRIPTION_NEEDS_ATTENTION: 'danger',
  BATCH_EXPIRED: 'danger',
  PICKUP_AT_RISK: 'warn',
  LOW_STOCK: 'warn',
  NEAR_EXPIRY: 'warn',
  PRESCRIPTION_READY: 'ok',
  SYSTEM: 'neutral',
};

function NotificationRow({
  item,
  busy,
  onMarkRead,
  onMarkUnread,
}: {
  item: NotificationItem;
  busy: boolean;
  onMarkRead: () => void;
  onMarkUnread: () => void;
}) {
  return (
    <li
      className={[
        'flex flex-wrap items-start justify-between gap-3 border-b border-border px-3 py-3 last:border-b-0',
        item.isRead ? 'bg-surface-panel' : 'bg-surface-subtle',
      ].join(' ')}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {!item.isRead ? (
            <BellRing aria-label="Unread" className="h-3.5 w-3.5 shrink-0 text-action" />
          ) : null}
          <StatusBadge family={TYPE_FAMILY[item.type]}>
            {NOTIFICATION_TYPE[item.type]}
          </StatusBadge>
          <span className="tabular-nums text-caption text-tertiary">
            {formatRecordDate(item.createdAt)}, {formatClock(item.createdAt)}
          </span>
        </div>
        <p className="text-body font-medium text-primary">{item.title}</p>
        <p className="text-body text-secondary">{item.message}</p>
      </div>

      {item.isRead ? (
        <Button level="tertiary" onClick={onMarkUnread} disabled={busy}>
          Mark as unread
        </Button>
      ) : (
        <Button level="secondary" onClick={onMarkRead} disabled={busy}>
          Mark as read
        </Button>
      )}
    </li>
  );
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'list', unreadOnly],
    queryFn: () =>
      notificationsApi.list({ isRead: unreadOnly ? false : undefined, limit: 50 }),
    refetchInterval: 15_000,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markAsRead(id),
    onSuccess: (updated) => {
      show({
        message: 'Notification marked as read',
        tone: 'ok',
        // Marking read is reversible, so the toast offers a way back.
        onUndo: () => {
          unmarkRead.mutate(updated.id);
        },
      });
      invalidate();
    },
  });

  const unmarkRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markAsUnread(id),
    onSuccess: () => {
      show({ message: 'Notification moved back to unread', tone: 'ok' });
      invalidate();
    },
  });

  const markAll = useMutation({
    mutationFn: () => notificationsApi.markAllAsRead(),
    onSuccess: (result) => {
      show({
        message:
          result.updatedCount === 1
            ? '1 notification marked as read'
            : `${result.updatedCount} notifications marked as read`,
        tone: 'ok',
      });
      invalidate();
    },
  });

  const items = notificationsQuery.data?.items ?? [];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  return (
    <AppShell title="Notifications" subtitle="Prescription, cold chain, and stock alerts for your role">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterChipRow label="Filter notifications">
            <FilterChip label="All" selected={!unreadOnly} onClick={() => setUnreadOnly(false)} />
            <FilterChip
              label="Unread"
              count={unreadCount}
              selected={unreadOnly}
              onClick={() => setUnreadOnly(true)}
            />
          </FilterChipRow>

          {unreadCount > 0 ? (
            <Button
              level="secondary"
              icon={<CheckCheck aria-hidden="true" className="h-4 w-4" />}
              loading={markAll.isPending}
              loadingLabel="Marking all as read"
              onClick={() => markAll.mutate()}
            >
              Mark all as read
            </Button>
          ) : null}
        </div>

        <ErrorAlert error={markRead.error || unmarkRead.error || markAll.error} />

        {notificationsQuery.isLoading ? (
          <LoadingState label="Loading notifications" />
        ) : notificationsQuery.isError ? (
          <ErrorAlert
            error={notificationsQuery.error}
            onRetry={() => void notificationsQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
            description={
              unreadOnly
                ? 'Everything you have been sent has been read. New alerts appear here.'
                : 'Alerts about prescriptions, cold chain, and stock appear here.'
            }
            illustration="clipboard"
            action={
              unreadOnly ? (
                <Button level="secondary" onClick={() => setUnreadOnly(false)}>
                  Show all notifications
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="overflow-hidden rounded-panel border border-border bg-surface-panel">
            {items.map((item) => (
              <NotificationRow
                key={item.id}
                item={item}
                busy={markRead.isPending || unmarkRead.isPending}
                onMarkRead={() => markRead.mutate(item.id)}
                onMarkUnread={() => unmarkRead.mutate(item.id)}
              />
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
