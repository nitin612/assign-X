# AssignX client: round 2 status

Date: 2026-12-17. Brief: `ASSIGNX-ROUND2-PROMPT.md` (re-audit of b119004). Backend read: assignX-backend 546768d (not edited).
All changes are uncommitted in the working tree. `npm run verify` passes (typecheck, lint, copy guard, 22 tests, build).
`node scripts/run-tests.mjs` passes (9/9). The Docker smoke test was not run (Docker not available), and changed screens were not checked in a browser.

Statuses: **Fixed**, **Blocked by backend (ticket)**, **Needs a decision**. "Fixed (earlier)" means fixed before this round and unchanged.
Paths are under `src/` unless shown otherwise. Line numbers are for the current working tree.

## Earlier gaps (AX-01..AX-63)

| ID | Status | Notes, file:line |
|---|---|---|
| AX-01 | Blocked by backend (SUB-002/003/004) | Flow stays public, account step last. No server drafts yet. `App.tsx:102` |
| AX-02 | Fixed | Hero prompt read once, then cleared from route state: `pages/create-work/CreateWorkFlow.tsx:204`, `context/NavigationContext.tsx:110` |
| AX-03 | Fixed | Invented metrics removed with the `Cards` mockup (`components/ui/cards.tsx` deleted). Plain panels: `pages/LandingPage.tsx:53, 377` |
| AX-04 | Fixed (earlier) | |
| AX-05 | Fixed (earlier) | Legal text still needs legal review (see AXN-15) |
| AX-06 | Fixed (earlier, client) | Backend still returns 403 (FND-002) |
| AX-07 | Blocked by backend (SUP-002) | Public form now sends the SUP-002 body to `POST /public/contact`: `services/ticketService.ts:22`, `pages/ContactPage.tsx:11` |
| AX-08 | Fixed (earlier) | |
| AX-09 | Blocked by backend (SUB-001) | Question sets still local config |
| AX-10 | Fixed (earlier) | |
| AX-11 | Blocked by backend (DM-001 / SUB-004) | Regression fixed: `urgency` no longer sent (`pages/create-work/CreateWorkFlow.tsx:443`); it is kept in the brief text until the backend stores it |
| AX-12 | Blocked by backend (AUTH-002) | Segment, business name and source are now sent (`services/authService.ts:110`); register still needs a password |
| AX-13 | Blocked by backend (AUTH-002) | Dead 2FA branch removed from login and create flow (`pages/LoginPage.tsx:123`, `services/authService.ts:79`) |
| AX-14 | Blocked by backend (SUB-004) | Terms acceptance not stored server-side; versions ready in `lib/legal.ts:6` |
| AX-15 | Blocked by backend (SUB-002) | |
| AX-16 | Blocked by backend (SUB-004) | |
| AX-17 | Blocked by backend (FND-004 / SUB-003) | |
| AX-18 | Blocked by backend (PRJ-002) | Now on PRJ-002 query and shape, bad rows skipped: `services/workService.ts:146`, `pages/DashboardPage.tsx:38, 141, 257` |
| AX-19 | Blocked by backend (PAY-001 / PAY-004) | Request and response on PAY-001; confirming state kept in the page and survives refresh: `components/modals/PayQuoteModal.tsx:115, 148`, `lib/paymentConfirmation.ts:46`, `pages/project-detail/ProjectDetailPage.tsx:499` |
| AX-20 | Blocked by backend (PRJ-005) | Sends `{confirm:true}` with an Idempotency-Key: `services/workService.ts:209`, `components/modals/ApproveDeliveryModal.tsx:38` |
| AX-21 | Blocked by backend (PRJ-006) | `{details, attachmentIds}` via `/revision-attachments`, then `/change-requests`: `services/workService.ts:223, 231`, `components/modals/RequestChangesModal.tsx:62, 76` |
| AX-22 | Blocked by backend (PRJ-009 / PAY-003) | Files panel and signed links: `pages/project-detail/ProjectFilesPanel.tsx:34`, `ProjectDetailPage.tsx:721, 773`; invoice JSON: `ProjectDetailPage.tsx:338` |
| AX-23 | Fixed (earlier) | |
| AX-24 | Blocked by backend (PRJ-004) | Partial response merged, brief kept: `pages/project-detail/ProjectDetailPage.tsx:269` |
| AX-25 | Blocked by backend (AUTH-003) | |
| AX-26 | Blocked by backend (FND-003) | |
| AX-27 | Fixed (earlier) | |
| AX-28 | Fixed (earlier) | |
| AX-29 | Fixed (client) | PRD category written into the brief and read back, so Research no longer shows as Something Else: `pages/create-work/CreateWorkFlow.tsx:101`, `services/mappers.ts:388`. Proper field still needs DM-001 |
| AX-30 | Fixed | Landing stage list removed with `Cards` |
| AX-31 | Fixed (earlier) | |
| AX-32 | Fixed (earlier) | |
| AX-33 | Blocked by backend (PRJ-010) | `services/workService.ts:259`, `pages/project-detail/ProjectDetailPage.tsx:183` |
| AX-34 | Blocked by backend (PRJ-007) | Reason slugs, `flags.used/max`, FLAGS_EXHAUSTED: `pages/project-detail/ProjectDetailPage.tsx:57, 307` |
| AX-35 | Blocked by backend (PRJ-008) | PRJ-008 body, experts only with `ref`: `pages/project-detail/ProjectDetailPage.tsx:364`. Proposed change to PRJ-003 in BACKEND-ASKS |
| AX-36 | Blocked by backend (CR-001) | CR-001 shape, paise: `services/userService.ts:87`, `pages/CreditsPage.tsx:64, 101` |
| AX-37 | Fixed | `/work` list now redirects to the dashboard: `App.tsx:133` |
| AX-38 | Blocked by backend (PRJ-011) | |
| AX-39 | Blocked by backend (ACC-001) | Segment and business name read-only: `pages/ProfileSettingsPage.tsx:131, 337` |
| AX-40 | Blocked by backend (ACC-002) | ACC-002 call and server-side `ACTIVE_PROJECTS` check: `services/userService.ts:82`, `pages/ProfileSettingsPage.tsx:193` |
| AX-41 | Blocked by backend (AUTH-004) | Login history on AUTH-004 fields: `services/userService.ts:76`, `services/mappers.ts:339`, `pages/ProfileSettingsPage.tsx:500` |
| AX-42 | Fixed (earlier) | |
| AX-43 | Fixed (earlier) | |
| AX-44 | Fixed (earlier) | |
| AX-45 | Fixed | Check now reads the real shape and fires (see AXN-03) |
| AX-46 | Fixed (earlier) | |
| AX-47 | Needs a decision | Handler now registered and pushes consented events to a tag manager data layer if one is loaded (`main.tsx:9`). Which analytics tool to load is a product decision |
| AX-48 | Fixed (earlier) | |
| AX-49 | Blocked by backend (QT-001 / PRJ-003) | Shows `deliveryCommitmentUtc` when present: `pages/project-detail/ProjectDetailPage.tsx:561` |
| AX-50 | Blocked by backend (DM-001) | |
| AX-51 | Fixed (earlier) | |
| AX-52 | Fixed (earlier) | |
| AX-53 | Fixed (earlier) | |
| AX-54 | Fixed (earlier) | |
| AX-55 | Fixed (earlier) | |
| AX-56 | Fixed | Ordered offline send queue, kept in sessionStorage per project, same `clientMessageId` on every retry, no retry on a 4xx, stops at the first network failure: `lib/chatOutbox.ts:73` (retry rule `:50`, flush `:131`). Hook sends through it and flushes on load, socket reconnect and the `online` event: `hooks/useProjectChat.ts:100`, `:161`, `:165`. "Waiting to send" with Try now / Cancel: `components/chat/ChatThread.tsx:171`. Threads over 200 messages are virtualised with `@tanstack/react-virtual`, upward paging and stick-to-bottom kept: `components/chat/VirtualMessageList.tsx:38`, `components/chat/ChatThread.tsx:376`. Only the newest incoming message is announced: `components/chat/ChatThread.tsx:354`. Tests: `__tests__/chatOutbox.test.ts`, `__tests__/virtualMessageList.test.tsx` |
| AX-57 | Fixed (earlier, client) | |
| AX-58 | Fixed (earlier) | |
| AX-59 | Fixed (earlier) | |
| AX-60 | Fixed | `src/api/adapters.ts`, `src/lib/razorpay.ts`, `pages/MyWorkPage.tsx`, `components/project/ProjectRow.tsx`, `components/ui/cards.tsx` deleted |
| AX-61 | Blocked by backend (DM-001) | |
| AX-62 | Blocked by backend (CH-004) | |
| AX-63 | Fixed | `/work` redirect (`App.tsx:133`), notification routes mapped (`lib/notificationTarget.ts:7`) |

## New gaps (AXN-01..AXN-17)

| ID | Status | Notes, file:line |
|---|---|---|
| AXN-01 | Fixed | `urgency` removed from the request type and body: `services/types.ts:365`, `pages/create-work/CreateWorkFlow.tsx:443`; test `__tests__/compliance.test.ts` "never sends urgency". Ask under SUB-004/DM-001 |
| AXN-02 | Blocked by backend (AUTH-002 / SUB-004) | Flow kept; clear "can't create new accounts just yet" copy, draft kept: `services/authService.ts:143`. AUTH-002 `signupToken` path ready: `services/authService.ts:110` |
| AXN-03 | Fixed | Reads `{available, registeredRole}` and `{available, reason}`, fails closed: `services/authService.ts:50`; non-CLIENT refused after verify-code and session revoked: `services/authService.ts:79`; restored sessions too: `services/authService.ts:154`; blur checks never throw: `pages/create-work/CreateWorkFlow.tsx:499` |
| AXN-04 | Fixed | One stable `/create` tree: `App.tsx:102`, `pages/create-work/CreateWorkFlow.tsx:1561`; account steps stay after sign-in with a retry: `CreateWorkFlow.tsx:199, 635`; prompt cleared after reading: `CreateWorkFlow.tsx:204` |
| AXN-05 | Fixed | Segment (uppercase enum), business name and source sent: `services/authService.ts:110`, `services/mappers.ts` (`toApiSegment`) |
| AXN-06 | Fixed | See AX-03 |
| AXN-07 | Fixed | Order id kept in sessionStorage, PAY-004 polled every 3 s for 120 s, falls back to refetching the project: `lib/paymentConfirmation.ts:46`; refetch keeps the page: `pages/project-detail/ProjectDetailPage.tsx:166, 206` |
| AXN-08 | Fixed | Paise throughout, credits only on INR quotes: `components/modals/PayQuoteModal.tsx:86`, `pages/CreditsPage.tsx:101`, `services/mappers.ts:216` (currency-aware money) |
| AXN-09 | Fixed | All planned calls on ticket shapes: `services/workService.ts:118-259`, `services/userService.ts:57-87`, `services/ticketService.ts:22`, types `services/types.ts:504, 526` |
| AXN-10 | Fixed | `/work` redirect `App.tsx:133`; retired and `/projects/...` links mapped `lib/notificationTarget.ts:7`; `/create?draft=` link dropped `lib/openProject.ts:7` |
| AXN-11 | Fixed | Tokens cleared only on success: `services/authService.ts:180` |
| AXN-12 | Fixed | Read-only until ACC-001; company endpoint no longer used: `pages/ProfileSettingsPage.tsx:131, 337` |
| AXN-13 | Fixed | Plain copy: `pages/project-detail/ProjectDetailPage.tsx:499, 644`; webhook text removed from `components/modals/PayQuoteModal.tsx` |
| AXN-14 | Fixed | Tests rewritten with backend and ticket fixtures, sources cited: `__tests__/compliance.test.ts:114` onward; dead modules deleted |
| AXN-15 | Needs a decision | Claim replaced with wording that matches Refund Policy section 3: `pages/LandingPage.tsx:44, 104`. Legal still has to approve the Terms and Refund Policy; a "money-back guarantee" can only come back if legal defines one |
| AXN-16 | Fixed | Signed-in form no longer uploads an orphan file; readable reference shown: `pages/ContactPage.tsx:23, 323` |
| AXN-17 | Fixed | Dev server adds localhost to `connect-src`; production CSP unchanged: `vite.config.ts:22` |

## Counts

- Earlier gaps (63): Fixed 32 (incl. fixed earlier), Blocked by backend 30, Needs a decision 1 (AX-47).
- New gaps (17): Fixed 15, Blocked by backend 1 (AXN-02), Needs a decision 1 (AXN-15).

## Decisions needed

1. Legal review of Terms and Refund Policy, and whether AssignX offers a defined guarantee (AXN-15).
2. Which analytics tool to load for PRD 21.3 events (AX-47).
3. Whether client accounts keep 2FA at all (AUTH-005). The app has none, per PRD 3.1.
4. Whether to ship before AUTH-002: new clients cannot sign up until register is passwordless.
