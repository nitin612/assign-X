# Backend Asks (`assignX-backend`)

Generated from the AssignX PRD compliance update in `nitin612/assign-X`.
Never edit `assignX-backend` from this repo; this document specifies the exact contract differences and blocked endpoints needed from the backend team.

---

## 1. Vocabulary & Schema Differences

### 1.1 Categories (`DM-001`, `SUB-001`)
The client app uses the 8 PRD category slugs (`src/config/prdCategories.ts`) and currently translates to/from the backend's 9 `WorkCategory` enums at the API layer (`toApiCategory` / `fromApiCategory`):

| PRD Slug | PRD Label | Expert Label | Current Backend Enum Translation |
|---|---|---|---|
| `writing` | Writing & Content | Writing Expert | `CONTENT_WRITING` |
| `design` | Design | Design Expert | `UI_UX_DESIGN` / `GRAPHIC_DESIGN` |
| `creative` | Creative & Media | Media Expert | `VIDEO_EDITING` |
| `it` | IT & Software | Development Expert | `WEBSITE_DEVELOPMENT` / `MOBILE_APP_DEVELOPMENT` |
| `ai` | AI Agents & Automations | Automation Expert | `AI_AUTOMATION` |
| `marketing` | Marketing | Marketing Expert | `DIGITAL_MARKETING` |
| `research` | Research & Business | Research Expert | `OTHER` *(no `research` category on backend yet)* |
| `other` | Something Else | Expert | `OTHER` |

**Ask:** Add `research` and migrate to the 8 PRD category slugs returned by `GET /config/categories` along with per-category question set definitions.

### 1.2 Project Statuses (`DM-001`, PRD 17.4)
The client app uses the 7 PRD statuses (`awaiting_quote`, `awaiting_payment`, `in_progress`, `in_review`, `delivered`, `completed`, `cancelled`) and folds backend statuses as:
- `UNDER_REVIEW` -> `awaiting_quote`
- `REVISION_REQUESTED` -> `in_progress`
- `DRAFT` -> local/anonymous pre-submission draft

**Ask:** Standardise project responses on the 7 PRD statuses, add `deliveryDurationHours`, `deadlineUtc` (full UTC ISO timestamp), `progressPercent`, `progressLabel`, `progressUpdatedAt`, `flagCount`, `revisionCount`, `unreadCount`, and sequential `AX-000123` codes.

---

## 2. Authentication & Security Asks

1. **Remove `role` from `POST /auth/register` (`AUTH-002`):**
   - The client never sends `role` in `POST /auth/register`. Infer `CLIENT` server-side for the AssignX surface and reject/ignore client-supplied roles.
2. **Passwordless Email OTP (`AUTH-002`, `AUTH-005`):**
   - Remove `password` requirement from `POST /auth/register`.
   - Client request shape sent by `authService.register`:
     ```json
     {
       "email": "client@example.com",
       "fullName": "Alex Rivera",
       "phoneE164": "+919876543210",
       "dateOfBirth": "1995-04-12",
       "segment": "business",
       "businessName": "Acme Studio",
       "acquisitionSource": "LinkedIn"
     }
     ```
   - Response: `{ "user": ApiUser, "accessToken": "...", "refreshToken": "..." }` (or cookie session once `AUTH-003` lands).
   - Remove 2FA challenge requirement for AssignX passwordless OTP login.
3. **HTTP-only Cookie Sessions (`AUTH-003`, NFR-011):**
   - Client keeps access/refresh tokens strictly in memory (removed `sessionStorage`) and sends `credentials: 'include'` on all `fetch` and Socket.IO requests.
   - **Ask:** Set `HttpOnly; Secure; SameSite=Lax` cookies on `/auth/verify-code`, `/auth/register`, and `/auth/refresh`, and read them in REST guards + Socket.IO `/chat` handshake.
4. **OTP Lockout (`AUTH-001`):**
   - Lock verification after 5 wrong code attempts until a new code is requested.
5. **Cross-Surface Identity Check (`POST /auth/check-identity`):**
   - Client calls `POST /auth/check-identity` with `{ "email"?: string, "phoneE164"?: string }`.
   - **Ask:** Return `{ "exists": boolean, "conflict": boolean, "sameSurface": boolean }` without exposing internal role names (`DOER`, `SUPERVISOR`, `ADMIN`).
6. **Log Out Everywhere & Login History (`AUTH-004`):**
   - `POST /auth/logout-all` -> `{ "ok": true }`
   - `GET /users/me/login-history` -> `[{ "id": string, "device"?: string, "location"?: string, "ipAddress"?: string, "createdAt": string }]`
7. **Account Deletion (`ACC-002`):**
   - `DELETE /users/me` -> `{ "deleted": true }`; reject with `409`/`422` if any project is in `awaiting_quote`, `awaiting_payment`, `in_progress`, `in_review`, or `delivered`.

---

## 3. Submission & Anonymous Drafts (`SUB-001`..`SUB-004`, `FND-004`)

| Endpoint | Purpose | Request Shape | Response Shape |
|---|---|---|---|
| `GET /config/categories` | Category list + question sets (`SUB-001`) | Public | `[{ slug, label, expertLabel, descriptor, questions: [...] }]` |
| `POST /drafts` | Create anonymous draft (`SUB-002`) | `{ category?, description?, categoryAnswers?, urgency?, deadlineUtc? }` | `{ id, anonToken, ... }` *(sets `HttpOnly` anon draft cookie)* |
| `PATCH /drafts/:id` | Update anonymous draft (`SUB-002`) | `{ category?, description?, categoryAnswers?, additionalNotes?, urgency?, deadlineUtc?, currentStep? }` | `{ id, ... }` |
| `POST /drafts/:id/attachments` | Upload draft file (`SUB-003`, `FND-004`) | `multipart/form-data` (`file`), max 8 files, 25 MB each, 100 MB total, allowlist + virus scan | `{ id, fileName, fileType, fileSize }` |
| `POST /drafts/:id/submit` | Bind draft & create project (`SUB-004`) | Header `Idempotency-Key`, body `{ termsAcceptedVersion, termsAcceptedAt }` | `{ project: ApiProject }` |

**Ask on file uploads (`FND-004`):** Store files privately, validate magic bytes against allowlist, virus-scan, and serve only via signed URLs expiring within 15 minutes.

---

## 4. Client Project Lifecycle, Payments & Deliverables

| Endpoint | Ticket | Request | Response |
|---|---|---|---|
| `GET /projects` | `PRJ-002` | Query: `status`, `search`, `page`, `limit` | `{ projects: ApiProject[], total: number, page: number, limit: number }` |
| `GET /projects/:id` | `PRJ-003`, `FND-002`, `FND-003` | — | `ApiProject` (**404** if not owned, never 403; omit `expectedDoerCostInr`, `marginInr`, `supervisorId`, `qqdId`, `doerId`, `workingLink`, staff emails/phones) |
| `POST /projects/:id/cancel` | `PRJ-004` | — | `ApiProject` (`422` if already paid) |
| `POST /projects/:id/payment-intent` | `PAY-001`, `PAY-002` | Header `Idempotency-Key`, body `{ applyCredits?: boolean, gstin?: string }` | `{ orderId, amountMinor, currency, keyId, creditsAppliedInr? }` (`409` if already paid) |
| `GET /projects/:id/invoice` | `PAY-003` | — | Binary `application/pdf` GST/Export invoice |
| `POST /projects/:id/approve` | `PRJ-005` | — | `ApiProject` (status `completed`, unlocks deliverables) |
| `POST /projects/:id/revision` | `PRJ-006`, `PRJ-009` | `{ body: string (min 20), attachmentIds?: string[] }` | `ApiProject` (3 free revisions; beyond 3 creates paid re-quote flow) |
| `POST /projects/:id/flag` | `PRJ-007` | `{ reason: string, detail: string (min 20) }` | `{ flagCount: number }` (`422` beyond 3 flags) |
| `POST /projects/:id/rate` | `PRJ-008` | `{ coordinatorStars?: number, expertRatings?: [{ expertLabel, stars }] }` | `{ ok: true }` |
| `GET /projects/:id/viewer` | `PRJ-010` | — | `{ html: string }` (sanitised content only for `writing`/`research`, stripped of author/revision/workspace URL) |
| `GET /projects/:id/files/:fileId` | `PRJ-009` | — | `{ signedUrl: string, expiresAt: string }` (deliverables gated on approval) |
| Socket `project:updated` | `PRJ-011` | Room `project:${id}` | Partial/full client-safe `ApiProject` |

**Ask on `PAY-005`:** Remove `/users/me/payment-methods` endpoints; Razorpay Checkout handles payment instruments and no saved cards exist in AssignX.

---

## 5. Support & Credits

| Endpoint | Ticket | Request | Response |
|---|---|---|---|
| `POST /contact` | `SUP-002` | Public `{ name, email, subject, message, projectId?, attachmentIds? }` | `{ reference: "SUP-000123" }` |
| `GET /credits` | `CR-001`, `CR-002` | Authenticated | `{ balanceInr: number, referralCode: string, referralUrl: string, history: [...] }` |

---

## 6. Additional PRD v1 Contract Asks

| Endpoint | Purpose | Request Shape | Response Shape |
|---|---|---|---|
| `POST /work/requests` | Persist urgency tier directly | `{ ..., urgency?: "standard" \| "express" \| "urgent" }` | `ApiProject` with `urgency` |
| `POST /auth/2fa/step-up` | Server-checked authenticator step-up for sensitive actions | `{ code: string }` | `{ verified: true }` (`401`/`403` on mismatch) |
