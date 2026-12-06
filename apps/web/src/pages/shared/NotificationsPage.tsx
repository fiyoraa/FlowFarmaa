import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { notificationsApi } from '../../api/endpoints';
import type { NotificationType } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateFeedback';
import { Badge } from '../../components/ui/StatusBadge';

const TYPE_BADGES: Record<
  NotificationType,
  { label: string; variant: 'rose' | 'amber' | 'teal' | 'sky' | 'slate' }
> = {
  COLD_CHAIN_EXCURSION: { label: 'Cold-chain excursion', variant: 'rose' },
  PRESCRIPTION_NEEDS_ATTENTION: { label: 'Prescription attention', variant: 'rose' },
  PICKUP_AT_RISK: { label: 'Pickup at risk', variant: 'amber' },
  PRESCRIPTION_READY: { label: 'Ready for pickup', variant: 'teal' },
  LOW_STOCK: { label: 'Low stock', variant: 'amber' },
  NEAR_EXPIRY: { label: 'Near expiry', variant: 'amber' },
  BATCH_EXPIRED: { label: 'Batch expired', variant: 'rose' },
  SYSTEM: { label: 'System notice', variant: 'slate' },
};

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'list', unreadOnly],
    queryFn: () =>
      notificationsApi.list({
        isRead: unreadOnly ? false : undefined,
        limit: 50,
      }),
    refetchInterval: 15_000,
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markAsRead(id),
    onSuccess: invalidateAll,
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsApi.markAllAsRead(),
    onSuccess: invalidateAll,
  });

  const items = notificationsQuery.data?.items ?? [];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  return (
    <AppShell
      title="Notifications"
      subtitle="In-app operational, cold-chain, and prescription status alerts"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <button
              type="button"
              onClick={() => setUnreadOnly(false)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                !unreadOnly
                  ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All notifications
            </button>
            <button
              type="button"
              onClick={() => setUnreadOnly(true)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                unreadOnly
                  ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 ? (
            <button
              type="button"
              disabled={markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 dark:border-[#243636] dark:bg-[#131D1D] dark:text-slate-200 dark:hover:bg-[#1A2828]"
            >
              <CheckCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              {markAllMutation.isPending ? 'Updating...' : 'Mark all as read'}
            </button>
          ) : null}
        </div>

        <ErrorAlert error={markReadMutation.error || markAllMutation.error} />

        {notificationsQuery.isLoading ? (
          <LoadingState label="Loading notifications..." />
        ) : notificationsQuery.isError ? (
          <ErrorAlert
            error={notificationsQuery.error}
            onRetry={() => void notificationsQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title={unreadOnly ? 'All caught up' : 'No notifications yet'}
            description={
              unreadOnly
                ? 'You have no unread notifications right now.'
                : 'Prescription updates and cold-chain alerts will appear here.'
            }
          />
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const badgeCfg = TYPE_BADGES[item.type] ?? {
                label: item.type,
                variant: 'slate' as const,
              };
              return (
                <article
                  key={item.id}
                  className={`flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4 transition-colors ${
                    item.isRead
                      ? 'border-slate-200 bg-white dark:border-[#1E2E2E] dark:bg-[#131D1D]'
                      : 'border-teal-300 bg-teal-50/40 dark:border-teal-800 dark:bg-teal-950/20'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.isRead ? (
                        <BellRing className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                      ) : null}
                      <Badge label={badgeCfg.label} variant={badgeCfg.variant} />
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {new Date(item.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h2>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{item.message}</p>
                  </div>

                  {!item.isRead ? (
                    <button
                      type="button"
                      disabled={markReadMutation.isPending}
                      onClick={() => markReadMutation.mutate(item.id)}
                      className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-200"
                    >
                      Mark read
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">Read</span>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
