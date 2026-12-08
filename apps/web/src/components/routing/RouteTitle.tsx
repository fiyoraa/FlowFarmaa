import { useRoutePageTitle } from './usePageTitle';

/** Keeps the browser tab in step with the route. Mounted once, in App. */
export function RouteTitle() {
  useRoutePageTitle();
  return null;
}
