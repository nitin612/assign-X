/*
 * Demo mode entry point (docs/DEMO-MODE.md). Loaded only by builds with VITE_BACKEND_MODE=demo, through
 * dynamic imports in src/services/apiClient.ts and src/services/realtime.ts. Delete this folder and
 * those two guarded blocks to remove demo mode.
 */
import { mountDemoBanner } from './banner';
import { installDemoCheckout } from './checkout';
import { advance, handleDemoRequest } from './router';
import { loadState, saveState } from './store';

let installed = false;

function install(): void {
  if (installed || typeof window === 'undefined' || typeof document === 'undefined') return;
  installed = true;
  installDemoCheckout();
  const mount = () => mountDemoBanner();
  if (document.body) mount();
  else window.addEventListener('DOMContentLoaded', mount, { once: true });
  // Move projects on (quote ready, delivered) while the page sits open, so chat shows it live.
  window.setInterval(() => {
    const state = loadState();
    if (advance(state)) saveState(state);
  }, 4_000);
}

install();

const API_PREFIX = /^\/api\/v\d+/;

function readBody(body: BodyInit | null | undefined): unknown {
  if (body == null) return undefined;
  if (body instanceof FormData) return body;
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return body;
    }
  }
  return undefined;
}

function readHeaders(headers: HeadersInit | undefined): Record<string, string> {
  if (!headers) return {};
  if (headers instanceof Headers) return Object.fromEntries(headers.entries());
  if (Array.isArray(headers)) return Object.fromEntries(headers);
  return { ...headers };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Drop-in for `fetch` used by apiClient in demo builds. Answers from local sample data. */
export async function demoFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const parsed = new URL(url, 'http://demo.local');
  const path = parsed.pathname.replace(API_PREFIX, '') || '/';
  // A short pause so loading states look the way they will with a real server.
  await wait(120 + Math.round(Math.random() * 180));
  if (init.signal?.aborted) throw init.signal.reason ?? new DOMException('Aborted', 'AbortError');
  const res = handleDemoRequest({
    method: init.method ?? 'GET',
    path,
    query: parsed.searchParams,
    body: readBody(init.body),
    headers: readHeaders(init.headers),
  });
  if (res.blob) return new Response(res.blob, { status: res.status });
  if (res.body === undefined) return new Response(null, { status: res.status === 200 ? 204 : res.status });
  return new Response(JSON.stringify(res.body), { status: res.status, headers: { 'Content-Type': 'application/json' } });
}
