import type { NotificationItem } from '../types';

/** Pages the app still routes. No backslashes or protocol tricks (a "/\\host" path would leave the site). */
const SAFE_ROUTE = /^\/(work|tasks|support|notifications|dashboard|settings|credits|create|submitted)(\/[A-Za-z0-9_-]+)*\/?(\?[A-Za-z0-9_=&%-]*)?$/;

/** Retired pages the backend still links to (notifications.service.ts:103-129). */
const RETIRED_ROUTE = /^\/(messages|payments|calendar)(\/|\?|$)/;

/** NT-001 deep links use `/projects/:id`; the app's project page is `/work/:id`. */
const PROJECT_DEEP_LINK = /^\/projects\/([A-Za-z0-9_-]+)(?:\/[A-Za-z0-9_-]+)?\/?$/;

/** In-app path for a notification. Only follows local paths; older rows use "#/work/:id". */
export function notificationTarget(n: NotificationItem): string | null {
  const target = baseTarget(n);
  // Message updates open the task's chat tab rather than its overview.
  if (n.category === 'messages' && target && /^\/work\/[^/?]+$/.test(target)) return `${target}?tab=chat`;
  return target;
}

function baseTarget(n: NotificationItem): string | null {
  const route = n.actionRoute?.replace(/^#/, '');
  const projectPage = n.projectId ? `/work/${encodeURIComponent(n.projectId)}` : null;
  if (route) {
    const deepLink = route.match(PROJECT_DEEP_LINK);
    if (deepLink) return `/work/${deepLink[1]}`;
    if (RETIRED_ROUTE.test(route)) return projectPage ?? '/dashboard';
    // A bare "/work" used to open the old list; the project page is more useful when we know it.
    if ((route === '/work' || route === '/work/') && projectPage) return projectPage;
    if (SAFE_ROUTE.test(route)) return route;
  }
  return projectPage;
}
