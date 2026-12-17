# Backend asks (assignX-backend)

Checked against `assignX-backend` 546768d and `documentation/backend-audit/backend-tickets.md`.
The app codes against the **ticket shapes**. This file only lists what the app still needs, plus proposed
changes where a ticket cannot support the PRD. Never edit the backend from this repo.

Until a route exists, the app gets Nest's 404 "Cannot GET ..." and shows "not available yet" copy.
Where today's backend has an older route, the app falls back to it (noted below).

## Blocking now

| Ticket | What the app needs | Where the app uses it |
|---|---|---|
| AUTH-002 | Passwordless sign-up. Today `RegisterDto` requires `password` (min 8), so new accounts cannot be created. The app shows "We can't create new accounts just yet" and keeps the draft. When verify-code returns `signupToken`, the app calls `POST /auth/signup` with `Authorization: Signup <token>`. | `src/services/authService.ts` (`register`) |
| AUTH-002 | verify-code signs in any role. The app refuses non-CLIENT users and revokes the session, but the server should not issue it. | `authService.verifyCode` |
| SUB-004 / DM-001 | `urgency` (STANDARD / EXPRESS / URGENT). `CreateWorkRequestDto` has no `urgency`, so the app no longer sends it; it is written into `detailedDescription` only. | `CreateWorkFlow.tsx` |
| DM-001 / SUB-001 | Research category. Today it is stored as `OTHER`. The app writes `Category: Research & Business` into the brief and reads it back. | `mappers.ts` (`categoryFromBrief`) |
| PRJ-002 | `GET /projects` (list + attention counts). Fallback: projects opened on this device. | `workService.listProjects`, `DashboardPage.tsx` |
| PRJ-003 | `GET /projects/:idOrCode`. Fallback: `GET /work/requests/:id`. | `workService.getProject` |
| PRJ-004..010 | cancel, approve, revision / change-requests / revision-attachments, flag, rate, files, viewer. | `workService.ts`, `ProjectDetailPage.tsx`, modals |
| PAY-001 / PAY-003 / PAY-004 | payment-intent, invoice JSON, client-confirmation and payment-status poll. | `PayQuoteModal.tsx`, `lib/paymentConfirmation.ts` |
| CR-001 | `GET /credits` (all amounts INR paise). | `CreditsPage.tsx`, `userService.getCredits` |
| SUP-002 | `POST /public/contact`. Signed-in users use today's `POST /tickets`, which has no attachment and no readable reference (SUP-001). | `ContactPage.tsx`, `ticketService.ts` |
| ACC-001 | `PATCH /users/me`. Segment and business name are read-only until it exists; `PUT /users/me/company` saves `companyName`, which is not the client's business name. | `ProfileSettingsPage.tsx` |
| ACC-002 | `POST /users/me/delete {confirmation:"DELETE"}`, 422 `ACTIVE_PROJECTS` checked server-side over all projects. | `userService.deleteAccount` |
| AUTH-004 | `POST /auth/logout-all`, `GET /users/me/login-history?limit=20`, sessions with `ip`, `lastUsedAt`. | `ProfileSettingsPage.tsx` |
| FND-008 | Sessions return made-up `device: 'Chrome on Windows 11'` and `location: 'Mumbai, India'` when empty; `/users/me` returns invented `clientTier` / `accountManager`. The app ignores them. Please remove. | `mappers.ts` (`mapSession`) |
| FND-012 | Error bodies need `code` (e.g. `REVISIONS_EXHAUSTED`, `FLAGS_EXHAUSTED`, `ALREADY_PAID`, `ACTIVE_PROJECTS`). The app reads `code` already. | `apiClient.ts` |
| NT-001 | Notifications still link to `/work`, `/messages`, `/payments`. The app maps them; `deepLink /projects/:id` is also read. | `lib/notificationTarget.ts` |

## Proposed changes to tickets

- **Proposed change to ticket PRJ-003:** add `ref` to each `experts[]` item (`{ label, ref }`). PRJ-008 rating needs `ref`, and today it only comes from the PRJ-005 approve response, so a client who rates later cannot rate experts.
- **Proposed change to ticket AUTH-002:** the `POST /auth/signup` body has no `segment`, `businessName` or `acquisitionSource`, which PRD 8.6 collects at sign-up. Add them (the app has them ready), or accept them on ACC-001 right after sign-up.
- **Proposed change to ticket AUTH-004:** confirm the login-history JSON as `[{ id, at, ip, userAgent, method, success }]` (the ticket gives only the table columns). The app reads that shape.
- **Proposed change to ticket NT-006:** notification preferences move to `{ email, whatsapp, push }`; today's PUT takes `notifyEmail`, `notifyPush`, `whatsappOptIn`. The app sends today's fields until NT-006 lands.

## Removed from this file

- "check-identity should return `{exists, conflict, sameSurface}`": dropped. The app reads today's `{available, registeredRole}` and the AUTH-002 `{available, reason}`.
- "Remove `role` from register": the app never sends it.
- App-invented shapes for projects, payments, credits and contact: replaced by the ticket shapes above.
- 2FA step-up: the client app has no 2FA (PRD 3.1). Whether AUTH-005 keeps 2FA for clients is a product decision.
