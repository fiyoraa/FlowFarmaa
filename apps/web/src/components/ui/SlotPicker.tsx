import { Check, MapPin } from 'lucide-react';
import type { PickupSlot } from '../../api/types';
import { formatWindow } from '../../lib/format';
import { plural } from '../../lib/labels';
import { groupSlotsByDay } from '../../lib/slots';

/**
 * Pickup slots grouped by day.
 *
 * Each row is a full-width, 44 px-or-taller target that states the time window,
 * the counter, and how many places are left. Selection is a pressed radio, not a
 * colour change, so it survives grayscale and a screen reader. Designed at
 * 390 px first: one column, no horizontal scroll.
 */

export interface SlotPickerProps {
  slots: PickupSlot[];
  selectedId: string | null;
  onSelect: (slot: PickupSlot) => void;
  /** Describes the list for assistive technology. */
  label?: string;
}

function remainingLabel(slot: PickupSlot): string {
  if (slot.remainingCapacity === 0) return 'Full';
  return `${plural(slot.remainingCapacity, 'place')} left`;
}

export function SlotPicker({ slots, selectedId, onSelect, label = 'Pickup slots' }: SlotPickerProps) {
  const groups = groupSlotsByDay(slots);

  return (
    <div role="radiogroup" aria-label={label} className="space-y-4">
      {groups.map((group) => (
        <section key={group.day} aria-label={group.heading}>
          <h3 className="text-subsection-title text-primary">{group.heading}</h3>
          <ul className="mt-2 space-y-2">
            {group.slots.map((slot) => {
              const selected = slot.id === selectedId;
              return (
                <li key={slot.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onSelect(slot)}
                    disabled={slot.remainingCapacity === 0}
                    className={[
                      'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-control border px-3 py-2 text-left',
                      'transition-colors duration-150 ease-out',
                      selected
                        ? 'border-accent bg-accent-subtle'
                        : 'border-border bg-surface-panel hover:bg-surface-subtle',
                      slot.remainingCapacity === 0 ? 'cursor-not-allowed opacity-50' : '',
                    ].join(' ')}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={[
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                          selected ? 'border-accent bg-accent text-accent-contrast' : 'border-border-strong',
                        ].join(' ')}
                      >
                        {selected ? <Check className="h-3 w-3" /> : null}
                      </span>
                      <span className="min-w-0">
                        <span className="block tabular-nums text-body font-medium text-primary">
                          {formatWindow(slot.startTime, slot.endTime)}
                        </span>
                        <span className="flex items-center gap-1 text-caption text-secondary">
                          <MapPin aria-hidden="true" className="h-3 w-3 shrink-0" />
                          {slot.counterCode}, {slot.counterName}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-caption text-tertiary">
                      {remainingLabel(slot)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
