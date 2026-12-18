/** Build-time runtime configuration. Production REST builds require VITE_API_BASE_URL. */
const isDemo = typeof __ASSIGNX_DEMO__ !== 'undefined' ? __ASSIGNX_DEMO__ : false;
const rawBase = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const devFallback = import.meta.env.DEV && !isDemo ? 'http://localhost:3000/api/v1' : '';
const resolvedBase = rawBase || devFallback;

let configError: string | null = null;
let socketOrigin = '';

if (!resolvedBase) {
  // Demo builds run on local sample data and need no backend address.
  if (!isDemo) configError = 'VITE_API_BASE_URL is required in a production REST build.';
} else {
  try {
    const parsed = new URL(resolvedBase);
    if (!import.meta.env.DEV && parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      configError = 'VITE_API_BASE_URL must use HTTPS in production.';
    } else {
      socketOrigin = parsed.origin;
    }
  } catch {
    configError = 'VITE_API_BASE_URL is not a valid URL.';
  }
}

export const env = {
  demoMode: isDemo,
  backendMode: (isDemo ? 'demo' : 'rest') as 'demo' | 'rest',
  apiBaseUrl: resolvedBase,
  socketOrigin,
  configError,
} as const;
