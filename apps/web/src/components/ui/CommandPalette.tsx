import { ArrowRight, Command, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface CommandItem {
  id: string;
  /** What the row says: "Analytics", "Simulate fridge failure". */
  label: string;
  /** Where the row leads or what it does, shown in secondary text. */
  hint?: string;
  /** The group the row belongs to: "Pages", "Prescriptions", "Demo". */
  group: string;
  onRun: () => void;
  icon?: ReactNode;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
  /** Search text, owned by the shell so the query survives a re-render. */
  query: string;
  onQueryChange: (value: string) => void;
}

/**
 * The command palette from DESIGN.md section 6.3.
 *
 * Ctrl or Cmd + K opens it. Typing filters across every group, arrow keys move
 * the highlight, Enter runs the row, Escape closes. Focus is trapped while
 * open and returns to the trigger on close. Results are grouped and the first
 * row is highlighted so Enter always does something predictable.
 */
export function CommandPalette({ open, onClose, items, query, onQueryChange }: CommandPaletteProps) {
  const titleId = useId();
  const listboxId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(term) ||
        (item.hint ? item.hint.toLowerCase().includes(term) : false) ||
        item.group.toLowerCase().includes(term),
    );
  }, [items, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, CommandItem[]>();
    for (const item of filtered) {
      const bucket = map.get(item.group) ?? [];
      bucket.push(item);
      map.set(item.group, bucket);
    }
    return [...map.entries()];
  }, [filtered]);

  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    setActiveIndex(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
      if (event.key === 'Tab' && panelRef.current) {
        // Keep focus inside the palette while it is open.
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      cancelAnimationFrame(frame);
      returnFocusRef.current?.focus();
    };
  }, [open, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const runAt = (index: number) => {
    const item = filtered[index];
    if (!item) return;
    onClose();
    item.onRun();
  };

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => Math.min(filtered.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runAt(activeIndex);
    }
  };

  let runningIndex = -1;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center p-4 pt-[12vh]">
      <div
        className="absolute inset-0 backdrop-blur-sm"
        style={{ backgroundColor: 'var(--scrim)' }}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="overlay-surface overlay-enter relative z-10 flex w-full max-w-xl flex-col overflow-hidden"
      >
        <h2 id={titleId} className="sr-only">
          Search and jump
        </h2>
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-tertiary" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={filtered.length > 0}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={filtered.length > 0 ? `command-item-${activeIndex}` : undefined}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search or jump to"
            className="h-12 min-w-0 flex-1 bg-transparent text-body text-primary placeholder:text-tertiary focus-visible:outline-none"
          />
          <kbd className="hidden shrink-0 items-center gap-1 rounded-control border border-border px-1.5 py-0.5 text-caption text-tertiary sm:inline-flex">
            <Command aria-hidden="true" className="h-3 w-3" />K
          </kbd>
        </div>

        <ul id={listboxId} role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-body text-tertiary">
              Nothing matches that search.
            </li>
          ) : (
            grouped.map(([group, groupItems]) => (
              <li key={group}>
                <p className="px-3 pb-1 pt-2 text-caption text-tertiary">{group}</p>
                <ul>
                  {groupItems.map((item) => {
                    runningIndex += 1;
                    const index = runningIndex;
                    const active = index === activeIndex;
                    return (
                      <li key={item.id} id={`command-item-${index}`} role="option" aria-selected={active}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => runAt(index)}
                          className={[
                            'flex w-full items-center gap-3 px-3 py-2 text-left',
                            active ? 'bg-action-subtle' : 'hover:bg-surface-subtle',
                          ].join(' ')}
                        >
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center text-secondary">
                            {item.icon}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-body text-primary">
                            {item.label}
                          </span>
                          {item.hint ? (
                            <span className="shrink-0 truncate text-caption text-tertiary">
                              {item.hint}
                            </span>
                          ) : (
                            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-tertiary" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))
          )}
        </ul>

        <p className="border-t border-border px-3 py-2 text-caption text-tertiary">
          Arrow keys to move. Enter to open. Escape to close.
        </p>
      </div>
    </div>,
    document.body,
  );
}
