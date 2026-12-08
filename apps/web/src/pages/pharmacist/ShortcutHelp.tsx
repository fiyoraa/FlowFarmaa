import { useId } from 'react';
import { Dialog } from '../../components/ui/Dialog';

const SHORTCUTS: Array<{ keys: string; action: string }> = [
  { keys: 'J, Arrow down', action: 'Next prescription' },
  { keys: 'K, Arrow up', action: 'Previous prescription' },
  { keys: 'Enter', action: 'Open the selected prescription' },
  { keys: 'V', action: 'Open verification for the selected prescription' },
  { keys: '?', action: 'Show or hide this list' },
  { keys: 'Ctrl K', action: 'Search or jump to a page' },
];

/** The shortcut help overlay from DESIGN.md section 6.3. */
export function ShortcutHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  const headingId = useId();
  return (
    <Dialog open={open} title="Keyboard shortcuts" onClose={onClose} cancelLabel="Close">
      <dl aria-labelledby={headingId} className="divide-y divide-border">
        {SHORTCUTS.map((shortcut) => (
          <div key={shortcut.keys} className="flex items-center justify-between gap-3 py-2">
            <dt className="text-body text-primary">{shortcut.action}</dt>
            <dd>
              <kbd className="rounded-control border border-border bg-surface-subtle px-2 py-1 font-mono text-caption text-secondary">
                {shortcut.keys}
              </kbd>
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
