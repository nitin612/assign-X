import type { NotificationItem } from '../types';

/** Known app pages only, no backslashes or protocol tricks (a "/\\host" path would leave the site). */
const SAFE_ROUTE = /^\/(work|messages|payments|support|notifications|dashboard|settings|calendar|create|submitted)(\/[A-Za-z0-9_-]+)*\/?(\?[A-Za-z0-9_=&%-]*)?$/;

/** In-app path for a notification. Only follows local paths; older rows use "#/work/:id". */
export function notificationTarget(n: NotificationItem): string | null {
  const route = n.actionRoute?.replace(/^#/, '');
  if (route && SAFE_ROUTE.test(route)) return route;
  if (n.projectId) return `/work/${encodeURIComponent(n.projectId)}`;
  return null;
}
