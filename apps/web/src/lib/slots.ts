import type { PickupSlot } from '../api/types';
import { dayKey, formatClock, formatDayHeading } from './format';

/**
 * Groups pickup slots by the day they fall on, and names a slot in one line.
 *
 * Kept out of the component file so the component module exports only the
 * component, which keeps React Fast Refresh working.
 */

export interface SlotGroup {
  day: string;
  heading: string;
  slots: PickupSlot[];
}

export function groupSlotsByDay(slots: PickupSlot[]): SlotGroup[] {
  const groups = new Map<string, PickupSlot[]>();
  for (const slot of slots) {
    const key = dayKey(slot.startTime);
    const bucket = groups.get(key) ?? [];
    bucket.push(slot);
    groups.set(key, bucket);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, daySlots]) => ({
      day: key,
      heading: formatDayHeading(daySlots[0]!.startTime),
      slots: [...daySlots].sort((a, b) => a.startTime.localeCompare(b.startTime)),
    }));
}

/** The exact time and counter in one line, for a confirmation or a booking row. */
export function describeSlot(
  slot: Pick<PickupSlot, 'startTime' | 'endTime' | 'counterCode' | 'counterName'>,
): string {
  return `${formatClock(slot.startTime)} to ${formatClock(slot.endTime)}, ${slot.counterCode} (${slot.counterName})`;
}
