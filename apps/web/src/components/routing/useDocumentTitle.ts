import { useEffect } from 'react';
import { APP_NAME } from '../../lib/page-titles';

/**
 * Pages that know the record they show call this once it has loaded, so the
 * tab reads "Prescription RX-2026-0101. FlowFarmaa" rather than the route name.
 */
export function useDocumentTitle(title: string | null | undefined): void {
  useEffect(() => {
    if (title) {
      document.title = `${title}. ${APP_NAME}`;
    }
  }, [title]);
}
