import { useQuery } from '@tanstack/react-query';
import { coldChainApi, inventoryApi, prescriptionsApi } from '../api/endpoints';
import type { DepotPulseItem } from '../components/ui/DepotPulse';

/**
 * The counts that feed the depot pulse in DESIGN.md section 4.4.
 *
 * Three questions, each answered by the screen that resolves it: how many
 * prescriptions are over target or need attention, how many refrigerators have
 * an open excursion, and how much stock is low or expiring. Zero items means a
 * calm bar; the count and severity decide the intensity.
 *
 * The pulse is a summary, never the source of truth: a stale count links to the
 * live screen.
 */
export interface DepotStatus {
  items: DepotPulseItem[];
  isLoading: boolean;
}

export function useDepotStatus(enabled: boolean): DepotStatus {
  const prescriptions = useQuery({
    queryKey: ['depot-pulse', 'prescriptions'],
    queryFn: () => prescriptionsApi.list({ limit: 100 }),
    enabled,
    refetchInterval: 20_000,
  });

  const refrigerators = useQuery({
    queryKey: ['depot-pulse', 'refrigerators'],
    queryFn: coldChainApi.listRefrigerators,
    enabled,
    refetchInterval: 20_000,
  });

  const overview = useQuery({
    queryKey: ['depot-pulse', 'stock'],
    queryFn: () => inventoryApi.getOverview({ lowStockOnly: true, limit: 50 }),
    enabled,
    refetchInterval: 30_000,
  });

  const items: DepotPulseItem[] = [];

  const rxItems = prescriptions.data?.items ?? [];
  const attention = rxItems.filter((rx) => rx.status === 'NEEDS_ATTENTION').length;
  const overTarget = rxItems.filter((rx) => {
    if (rx.status === 'DISPENSED' || rx.status === 'CANCELLED' || rx.status === 'REJECTED') {
      return false;
    }
    const elapsedMinutes = Math.round((Date.now() - new Date(rx.submittedAt).getTime()) / 60_000);
    const target = rx.serviceTime?.targetMinutes ?? (rx.isCompounded ? 60 : 30);
    return elapsedMinutes > target;
  }).length;

  if (attention > 0) {
    items.push({ count: attention, label: 'need attention', to: '/pharmacist', severity: 'danger' });
  }
  if (overTarget > 0) {
    items.push({ count: overTarget, label: 'over target', to: '/pharmacist', severity: 'warn' });
  }

  const openExcursions = (refrigerators.data ?? []).filter((fridge) => fridge.activeExcursionId).length;
  if (openExcursions > 0) {
    items.push({
      count: openExcursions,
      label: openExcursions === 1 ? 'excursion' : 'excursions',
      to: '/admin/cold-chain',
      severity: 'danger',
    });
  }

  const lowStock = (overview.data?.items ?? []).filter((item) => item.isLowStock).length;
  if (lowStock > 0) {
    items.push({ count: lowStock, label: 'low stock', to: '/admin/batches', severity: 'warn' });
  }

  return {
    items,
    isLoading:
      prescriptions.isLoading || refrigerators.isLoading || overview.isLoading,
  };
}
