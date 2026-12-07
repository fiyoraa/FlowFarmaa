import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { titleForPath } from '../../lib/page-titles';

/** Keeps the browser tab in step with the route. */
export function RouteTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = titleForPath(pathname);
  }, [pathname]);

  return null;
}
