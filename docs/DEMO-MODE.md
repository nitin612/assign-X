# Demo mode

Demo mode lets the whole signed-in app run without a backend, on sample data kept in the browser.
It is temporary: remove it once the real backend URL is ready.

## How it turns on

- `vite.config.ts` sets the build-time constant `__ASSIGNX_DEMO__` to `true` when `VITE_BACKEND_MODE=demo`
  (also for `npm run dev` unless `VITE_BACKEND_MODE=rest`). `src/lib/env.ts` exposes it as `env.demoMode`.
- `src/services/apiClient.ts` (`fetchWithTimeout`) and `src/services/realtime.ts` (`getSocket`) each have one
  block guarded by `if (__ASSIGNX_DEMO__)` that dynamically imports `src/demo`. In a normal REST build the
  constant is `false`, so the block and the whole `src/demo` folder are left out of the bundle.
  `npm run check:rest-build` fails if demo text ends up in a REST build.
- Vercel: the project has `VITE_BACKEND_MODE=demo` and no `VITE_API_BASE_URL`.

## What it does

- `src/demo/router.ts` answers the same routes, with the same JSON shapes, as the backend
  (sign-in, account, projects, payment, files, chat, notifications, tickets, credits). Services and mappers run unchanged.
- `src/demo/store.ts` keeps everything in `localStorage` under `assignx.demo.v1`, seeded from `src/demo/seed.ts` on first load.
- `src/demo/socket.ts` stands in for the chat socket, so Coordinator replies appear live.
- `src/demo/checkout.ts` stands in for Razorpay checkout. No real payment script loads and no money moves.
- `src/demo/banner.ts` shows a small "Demo mode" notice with Reset (fresh sample data) and Hide.
- A new task gets a quote after about 20 seconds. After payment it moves to final checks after about
  1 minute and is delivered after about 2 minutes.

## Signing in

- Email code: `demo@assignx.in` and any 6-digit code. Any other email with any 6-digit code goes through sign-up first.
- Password: `demo@assignx.in` with any password. Two-step verification is not used in demo mode.

## How to remove it

1. Delete the `src/demo/` folder (its tests go with it).
2. In `src/services/apiClient.ts`, delete the `if (__ASSIGNX_DEMO__) { ... }` block at the top of `fetchWithTimeout`,
   and drop `&& !__ASSIGNX_DEMO__` from the two `if (!API_BASE_URL ...)` checks.
3. In `src/services/realtime.ts`, delete the `if (__ASSIGNX_DEMO__) { ... }` block and `let demoSocketLoading` in `getSocket`.
4. Delete this file.
5. On Vercel, set `VITE_API_BASE_URL` to the backend (for example `https://api.example.com/api/v1`) and remove `VITE_BACKEND_MODE`
   (or set it to `rest`). Redeploy.
6. Run `npm run verify` and `npm run check:rest-build`.

`__ASSIGNX_DEMO__` in `vite.config.ts` and `env.demoMode` can stay; without `src/demo` they do nothing.
