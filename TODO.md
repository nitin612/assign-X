# AssignX PRD Compliance Tracking

## Completed Client-Side
- Public hero-to-submission funnel (`/create`, `/work/new`) with anonymous local draft persistence and resume banner
- PRD 8+1 categories (`src/config/prdCategories.ts`) with dynamic per-category question sets, urgency tiers, and attachment rules (max 8 files, 25 MB each, 100 MB total)
- Passwordless email OTP sign-in and PRD registration fields (WhatsApp E.164, 18+ DOB gate, segment, acquisition source, cross-surface identity check)
- Silent chat screening UX (reduced opacity + neutral italic caption on own held messages; zero contact-sharing banners)
- Marketing site alignment: removed fabricated testimonials/ratings/logo clouds and academic work; added `/how-it-works`, `/services`, `/contact`, `/privacy-policy`, `/terms-of-service`, `/refund-policy`, `/404`, and cookie consent notice
- Two-pane project workspace, pre-payment cancel sheet, delivery approval on `delivered` only, 3-revision counter, flag escalation sheet, and Settings reshape
- Accessibility & reduced-motion support (`MotionConfig`, `prefers-reduced-motion`, focus-trapped `Dialog`, `aria-describedby` / `aria-invalid`, 44px touch targets)

## Waiting on Backend (`docs/BACKEND-ASKS.md`)
- `SUB-001`..`SUB-004` (`GET /config/categories`, anonymous `/drafts`, `/drafts/:id/submit`)
- `AUTH-001`..`AUTH-005` (passwordless `/auth/register`, no `role` field, HTTP-only cookies, login history)
- `PRJ-002`..`PRJ-011` (`GET /projects`, 404 on unowned `GET /projects/:id`, cancel, approve, revision, flag, rate, viewer, deliverables, `project:updated`)
- `PAY-001`..`PAY-005` (Razorpay payment intent, webhooks, GST invoice PDF, remove `/users/me/payment-methods`)
- `SUP-002`, `CR-001`, `CR-002`, `ACC-002` (public contact form, credits & referrals, account deletion)
