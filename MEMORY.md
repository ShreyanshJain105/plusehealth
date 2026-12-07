# PulseHealth Care Platform — Persistent Project & Handoff Memory

> Purpose: Quick-context engineering memory for resuming future sessions in `S:\doctor` immediately without re-discovering architecture, database quirks, Windows build overrides, or verification status.

---

## 1. Workspace & Ground Rules

- **Root Path:** `S:\doctor`
- **Git & Remote Repository:** Initialized `main` branch in `S:\doctor` linked to `https://github.com/ShreyanshJain105/plusehealth.git` with root `.gitignore` protecting secrets (`server/.env`, `client/.env`), `node_modules/`, and `dist/`.
- **Decoupled Monorepo Layout:**
  - `./shared` — Canonical TypeScript contracts (`shared/contracts.ts`) and frozen REST spec (`shared/API_CONTRACT.md`).
  - `./server` — Express 4 + TypeScript (`NodeNext` ESM) + Mongoose 8 + ioredis + PDFKit + Zod + Vitest/Supertest.
  - `./client` — React 19 + Vite 7 + TypeScript + Tailwind CSS v4 + Radix/shadcn-ui + TanStack Query v5 + Zustand v5 + Axios + Framer Motion + Sonner.
- **Shell Environment:** Windows PowerShell 5.1 (`;` command chaining, no `&&`/`||`).

---

## 2. What Was Built & Completed (Phases 1–5)

### Phase 1: Foundation & Contracts
- Configured root `package.json` (`concurrently` unified scripts), `server/` and `client/` TypeScript, ESLint, Vite, Tailwind v4, and shadcn/ui component primitives (`client/src/components/ui/*`).
- Created shared DTO contracts (`UserDTO`, `DoctorProfileDTO`, `PatientProfileDTO`, `AppointmentDTO`, `PrescriptionDTO`, `MedicalRecordDTO`, `AuditLogDTO`, `AdminMetricsDTO`) in `shared/contracts.ts`, `server/src/types/contracts.ts`, and `client/src/types/contracts.ts`.
- Implemented MongoDB retry/connection manager (`server/src/config/db.ts`) and Redis + in-memory fallback wrapper (`server/src/config/redis.ts`).
- Implemented all 8 Mongoose schemas (`User`, `RefreshToken`, `DoctorProfile`, `PatientProfile`, `Appointment`, `Prescription`, `MedicalRecord`, `AuditLog`).

### Phase 2: Core Backend Services
- **`auth.service.ts`:** `bcryptjs` (12 rounds), HttpOnly cookie JWT access (`15m`) + rotating refresh (`7d`) tokens with SHA-256 hashing, `familyId` tracking, and automatic family revocation on token reuse; password reset flow (`forgot-password` + `reset-password`).
- **`scheduling.service.ts`:** `Intl.DateTimeFormat` two-pass DST-safe UTC conversion (`zonedDateTimeToUtc`), weekday shift/break/buffer slot generator, `fast-filling` threshold detection, 14-day `findNextAvailableSlotForDoctor`, and `sweepExpiredHolds`.
- **`appointment.service.ts`:** Zero race-condition `holdAppointmentSlot`, `bookAppointment` (atomic `held -> pending` promotion or direct insert), `transitionAppointmentStatus` (`approve`, `complete`, `cancel`), and `rescheduleAppointment` (ordered dual-slot locking + transaction/compensation rollback).
- **`ehr.service.ts` & `pdf.service.ts`:** Server-side dosage normalization (`FREQUENCY_CONFIG`), mandatory patient allergy acknowledgement guard (`ALLERGY_ACKNOWLEDGEMENT_REQUIRED`), SHA-256 `verificationHash`, automatic `MedicalRecord` timeline insertion + `completed` status sync, and streamable vector PDFKit generator (`GET /api/prescriptions/:id/pdf`).
- **`audit.service.ts`:** Persistent non-blocking `AuditLog` writer for security & clinical events.

### Phase 3 & 4: Parallel Implementation Tracks (Completed via Concurrent Workers)
- **Worker A (`server-engineer`):**
  - Implemented middleware (`auth.middleware.ts`, `sanitize.middleware.ts`, `validate.middleware.ts`, `rateLimit.middleware.ts`, `error.middleware.ts`), Zod schemas (`validators/schemas.ts`), all 7 controllers (`health`, `auth`, `doctor`, `patient`, `appointment`, `prescription`, `admin`), routes, `app.ts`, `index.ts` (including `.unref()` 60s hold sweeper), `src/scripts/seed.ts`, and `tests/api.integration.test.ts`.
- **Worker B (`client-engineer`):**
  - Implemented Axios single-flight 401 refresh interceptor (`lib/api.ts`), date/countdown helpers (`lib/date.ts`), Zustand stores (`authStore.ts`, `uiStore.ts`), TanStack Query v5 hooks with optimistic updates (`hooks/usePulseHealthQueries.ts`), `ErrorBoundary`, `Navbar`, `SlotSchedulePicker`, `BookingModal`, `RescheduleDialog`, `PrescriptionBuilderDialog`, `PrescriptionViewerDialog`, `PatientEhrInspectorDialog`, and all 5 pages (`LandingDiscoveryPage`, `AuthPage`, `PatientPortalPage`, `DoctorStationPage`, `AdminCenterPage`).

### Phase 5: Hardening, Overrides & End-to-End Validation
- Updated Helmet CSP in `server/src/app.ts` (`frameguard: false` + `frameAncestors: ["'self'", ...allowedOrigins]`) so inline PDF iframe previews work cleanly.
- Added Vite `manualChunks` in `client/vite.config.ts` (`react-vendor`, `query-http`, `ui-motion`).
- Replaced native Rollup with `@rollup/wasm-node@4.70.0` in both `server` and `client` to resolve Windows Application Control blocking.
- Created full `README.md` and `MEMORY.md` documentation.

---

## 3. Critical Environment & Architectural Decisions (Do Not Regress!)

1. **MongoDB 8.3 Partial Unique Index Rule:**
   - Local `mongod.exe` (v8.3 on `127.0.0.1:27017`) rejects `$ne` inside `partialFilterExpression` (`$not $eq` unsupported in partial indexes).
   - **Solution in `Appointment.ts`:** `uniq_active_doctor_slot` uses `partialFilterExpression: { status: { $in: ['held', 'pending', 'confirmed', 'completed'] } }`. Never revert this to `$ne: 'cancelled'`.
2. **Standalone MongoDB vs. Replica Set Transactions:**
   - Local MongoDB runs standalone (`db.hello()` has no `setName`), so `session.startTransaction()` would fail with `IllegalOperation`.
   - **Solution in `db.ts`:** `detectTransactionSupport()` sets `supportsTransactions`. On replica sets, `runInTransaction` executes inside `session.withTransaction(...)`; on standalone `mongod`, it passes `session = null` and relies on `cacheManager` locks + `uniq_active_doctor_slot` + atomic `findOneAndUpdate` + explicit compensation rollback in `rescheduleAppointment`.
3. **Redis Optional Fallback:**
   - Redis (`127.0.0.1:6379`) is not installed/running locally, and `server/.env` sets `REDIS_URL=`.
   - `cacheManager` automatically uses `InMemoryRedisFallback` (`mode: 'memory'`) and cleanly switches to `ioredis` (`mode: 'redis'`) if `REDIS_URL` is configured and reachable.
4. **Windows Application Control & `@rollup/wasm-node`:**
   - `@rollup/rollup-win32-x64-msvc/rollup.win32-x64-msvc.node` is blocked by host Application Control policy (`ERR_DLOPEN_FAILED`).
   - Both `server/package.json` and `client/package.json` pin `"rollup": "npm:@rollup/wasm-node@4.70.0"` in `devDependencies` + `overrides`. Do **not** remove this override on this machine or `vite` and `vitest` will fail to load.
   - Note: `@tailwindcss/oxide` and `lightningcss` native bindings load fine on this host; `esbuild` works fine despite npm 12's `allowScripts` warning.
5. **Admin Verification Payload Compatibility:**
   - `verifyDoctorSchema` in `server/src/validators/schemas.ts` accepts either `notes` or `verificationNotes` and normalizes them into `notes`, matching `AdminCenterPage.tsx` seamlessly.
6. **Client Chunking & Warnings:**
   - `client/eslint.config.mjs` reports only 3 benign `react-refresh/only-export-components` warnings in shadcn primitives (`badge.tsx`, `button.tsx`, `toggle.tsx`) (`0` errors; `avatarPresets.ts` extracted from `UserAvatar.tsx`).
   - Route-level `React.lazy` + `<Suspense>` splitting in `client/src/App.tsx` splits all 6 pages into dedicated chunks (`index` entry chunk is ~403 kB, zero `>500 kB` warnings).

---

## 4. Verified Runtime & Test Baseline

| Check | Scope | Result |
| --- | --- | --- |
| `npm run typecheck` | `server` (`tsc --noEmit`) + `client` (`tsc -b --noEmit`) | **Passed** (0 errors) |
| `npm run lint` | `server` (`eslint src tests`) + `client` (`eslint src`) | **Passed** (0 errors, 3 warnings) |
| `npm run build` | `server` (`tsc`) + `client` (`tsc -b && vite build`, 2252 modules) | **Passed** (`0` oversized chunk warnings) |
| `npm run seed` | `mongodb://127.0.0.1:27017/pulsehealth` | **Passed** (1 admin, 10 doctors [9 verified, 1 pending, INR], 10 patients, 7 appts, 2 PulsePay txns, 1 Rx) |
| `npm run test` | `server/tests/api.integration.test.ts` (`pulsehealth_test` DB) | **9/9 Passed** (`11.71s` suite / `14.01s` total) |
| Live E2E + Edge DOM | `npm run dev` + favicon/manifest assets + `/healthz` + Edge DOM | **Verified** |

### Subsequent Product, INR & PulsePay Gateway Upgrades (2026-12-07)
- Added `/profile` (`ProfilePage.tsx`) + header Profile Icon button (`Navbar.tsx`) for all roles (`patient`, `doctor`, `admin`): personal details editor, curated icon preset picker (`UserAvatar.tsx`), password change + strength meter (`PATCH /api/auth/change-password`), in-profile token reset, active device sessions (`GET /api/auth/sessions`, `POST /api/auth/logout-all`), and role-specific clinical/practice tabs.
- Upgraded `DialogContent` (`variant="canvas"`) and `BookingModal.tsx` into a split-pane responsive booking canvas plus whole-web responsive polish (`Footer.tsx`, scrollable mobile tabs, `SlotSchedulePicker` scroll arrows).
- Added Doctor Showcase (`DoctorDetailDialog.tsx`), `.ics` calendar export (`lib/calendar.ts`), Active Daily Medication Timing Guide (`PatientPortalPage.tsx`), and post-consultation star reviews (`POST /api/appointments/:id/review`, `DoctorReviewDialog.tsx`).
- Converted all pricing across models, seed, UI, and tests to **INR (`₹`)** via `en-IN` formatting (`utils.ts`, `LandingDiscoveryPage.tsx` `₹300–₹3,000+`).
- Expanded `seed.ts` to **10 clinicians** (9 verified across Cardiology, Neurology, Dermatology, Internal Medicine, Orthopedics, Gastroenterology, Gynecology, Psychiatry, Ophthalmology + 1 pending Pediatrics).
- Built **PulsePay** self-hosted Stripe-style payment gateway with zero third-party payment SDKs: `PaymentIntent` model, `payment.service.ts`, `payment.controller.ts`, `payment.routes.ts` (`upi_qr`, `upi_id`, Luhn `card`, `netbanking`, `wallet`, HMAC webhook logs, vector PDF invoice `/api/payments/:intentId/receipt/pdf`, booking linkage, auto-refunds on cancel), plus `qrEncoder.ts`, `PulsePayQrCode.tsx`, `PulsePayCheckout.tsx`, `PaymentReceiptDialog.tsx`, Patient Billing tab, and Admin PulsePay Ledger tab.
- Added complete production favicon & PWA manifest suite in `client/public/` (`favicon.svg`, `favicon.ico` [16/32/48], `favicon-96x96.png`, `apple-touch-icon.png`, `web-app-manifest-192x192.png`, `web-app-manifest-512x512.png`, `site.webmanifest`, `robots.txt`), SEO/Open Graph `<head>` metadata in `client/index.html`, route-level `React.lazy` + `<Suspense>` code splitting + offline status indicator in `client/src/App.tsx`, and live `/healthz` operational status indicator in `Footer.tsx`.
- Built **Time-Scoped Video Consultation Engine** (`video.service.ts`, `VideoCallCard.tsx`): Paid video bookings generate shared Meet links (`https://meet.jit.si/PulseHealth-...` default; doctors can switch to Zoom / Google Meet via `PATCH /api/appointments/:id/meeting-link`) strictly for `[scheduledStartUtc, scheduledEndUtc]`; backend sweeper (`30s`), hydration guards, completion/cancel/reschedule transitions, Rx issuance, and live 1s client timers automatically remove (`$unset`) links when the booking time completes.
- Built **Doctor Analytics & 12% Platform Fee Settlement System** (`doctorAnalytics.service.ts`, `GET /api/doctors/me/analytics`, `DoctorEarningsPanel.tsx`): Shows Today / Last 7 Days / This Month / All-Time booking counts, completed counts, gross INR collected, `12%` PulseHealth platform fee deducted, `88%` net payout, 7-day trend bar visualization, filterable settlement ledger, receipt PDFs, and CSV payout export, plus Admin PulsePay commission visibility (`AdminCenterPage.tsx`).
- **Render Split-Service Production Readiness:** Configured for independent Backend Web Service (`Root Directory: server`) + Frontend Static Site (`Root Directory: client`) deployments on Render: root `.gitignore`, cross-origin `COOKIE_SAME_SITE=none` + `COOKIE_SECURE=true` auto-resolution, `normalizeApiBaseUrl` / `getHealthzUrl` / `resolveBackendPath` across `client/src/lib/api.ts`, `Footer.tsx`, and `DoctorEarningsPanel.tsx`, Helmet CSP allowing Google Fonts & `blob:` PDF frames, and optional `AUTO_SEED_ON_EMPTY=true` first-boot seeding.

---

## 5. Quick-Resume Guide for Next Session

1. **Check running services:**
   - MongoDB service (`MongoDB` on `127.0.0.1:27017`) should be listening.
   - Check if ports `5000` / `5173` are already bound; if not, run `npm run dev` inside `S:\doctor`.
2. **Reset sample data anytime:**
   - `npm run seed` (resets `pulsehealth` collections and invalidates caches cleanly).
3. **Demo credentials:**
   - Patient: `patient1@pulsehealth.io` / `Patient@1234` (Maya Lin, allergies: `Penicillin`, `Sulfa Drugs`)
   - Doctor (Verified): `dr.elena@pulsehealth.io` / `Doctor@1234` (Cardiology)
   - Doctor (Pending): `dr.sofia@pulsehealth.io` / `Doctor@1234` (Pediatrics, for Admin verification testing)
   - Admin: `admin@pulsehealth.io` / `Admin@1234`
4. **Potential Next Enhancements (Optional Future Backlog):**
   - WebSocket / Server-Sent Events (SSE) push updates for real-time slot locking across open tabs without polling.
   - Automated Playwright E2E UI test suite using local `msedge.exe` channel.
   - Production Docker Compose (`docker-compose.yml`) with MongoDB replica set (`rs0`) + Redis + Nginx.
