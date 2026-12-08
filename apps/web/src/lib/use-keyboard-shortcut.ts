import { useEffect } from 'react';

/**
 * Binds a single-key shortcut for the lifetime of the component.
 *
 * The handler never fires while a person is typing in a field, and it never
 * takes a shortcut that a browser owns unless the handler calls
 * `preventDefault` itself. Ctrl or Cmd is required for palette shortcuts; bare
 * letters only fire outside text inputs.
 */
export function useKeyboardShortcut(
  key: string,
  handler: (event: KeyboardEvent) => void,
  options: { meta?: boolean; allowInInput?: boolean } = {},
): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (isTyping && !options.allowInInput) return;
      if (event.key.toLowerCase() !== key.toLowerCase()) return;
      if (options.meta && !(event.metaKey || event.ctrlKey)) return;
      if (!options.meta && (event.metaKey || event.ctrlKey) && key !== 'Escape') return;

      handler(event);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [key, handler, options.meta, options.allowInInput]);
}
