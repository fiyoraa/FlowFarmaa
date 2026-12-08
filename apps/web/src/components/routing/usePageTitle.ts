import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { APP_NAME, titleForPath } from '../../lib/page-titles';

/**
 * Sets the browser tab title for the current route.
 *
 * `RouteTitle` in `App.tsx` calls this once, above the router, so every route
 * gets its name from the single map in `src/lib/page-titles.ts`. A page that
 * knows more than the route does (the prescription number, for example) calls
 * the hook again with the fuller title and wins while it is mounted.
 */
export function usePageTitle(title?: string | null): void {
  useEffect(() => {
    if (!title) return;
    document.title = `${title}. ${APP_NAME}`;
  }, [title]);
}

/** Applies the route map's title. Used once, in the app shell. */
export function useRoutePageTitle(): void {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = titleForPath(pathname);
  }, [pathname]);
}
