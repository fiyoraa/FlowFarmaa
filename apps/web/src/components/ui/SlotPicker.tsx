import { Check, MapPin } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';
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
 *
 * The radiogroup behaves like a native one for the keyboard: one tab stop,
 * arrow keys move and select, Home and End jump to the ends. Without this the
 * group would be focusable but impossible to change without a pointer.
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
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());

  // Grouped order is the order a reader meets the slots, so it is also the
  // order the arrow keys walk.
  const ordered = groups.flatMap((group) => group.slots);
  const selectable = ordered.filter((slot) => slot.remainingCapacity > 0);

  const focusSlot = (slot: PickupSlot) => {
    onSelect(slot);
    buttonRefs.current.get(slot.id)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, slot: PickupSlot) => {
    if (selectable.length === 0) return;
    const index = selectable.findIndex((candidate) => candidate.id === slot.id);
    let next = -1;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        next = index === -1 ? 0 : (index + 1) % selectable.length;
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
        next = index === -1 ? selectable.length - 1 : (index - 1 + selectable.length) % selectable.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = selectable.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const target = selectable[next];
    if (target) focusSlot(target);
  };

  // A single tab stop: the selected slot, or the first bookable one.
  const tabStopId =
    selectedId && selectable.some((slot) => slot.id === selectedId)
      ? selectedId
      : (selectable[0]?.id ?? null);

  return (
    <div role="radiogroup" aria-label={label} className="space-y-4">
      {groups.map((group) => (
        <section key={group.day} aria-label={group.heading}>
          <h3 className="text-subsection-title text-primary">{group.heading}</h3>
          <ul className="mt-2 space-y-2">
            {group.slots.map((slot) => {
              const selected = slot.id === selectedId;
              const full = slot.remainingCapacity === 0;
              return (
                <li key={slot.id}>
                  <button
                    ref={(element) => {
                      if (element) buttonRefs.current.set(slot.id, element);
                      else buttonRefs.current.delete(slot.id);
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={full ? -1 : slot.id === tabStopId ? 0 : -1}
                    onClick={() => onSelect(slot)}
                    onKeyDown={(event) => onKeyDown(event, slot)}
                    disabled={full}
                    className={[
                      'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-control border px-3 py-2 text-left',
                      'transition-colors duration-fast ease-out-token',
                      selected
                        ? 'border-action bg-action-subtle'
                        : 'border-border bg-surface-panel hover:bg-surface-subtle',
                      full ? 'cursor-not-allowed opacity-50' : '',
                    ].join(' ')}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={[
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                          selected ? 'border-action bg-action text-action-contrast' : 'border-border-strong',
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
