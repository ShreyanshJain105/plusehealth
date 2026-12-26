# PulseHealth Care Platform (`plusehealth`)

**An Enterprise Telehealth, Atomic Slot Scheduling, Self-Hosted INR Payment Gateway & EHR Platform** built with **Node.js, Express, TypeScript, MongoDB, PDFKit, React 19, Tailwind CSS v4, Framer Motion, TanStack Query v5, and Zustand**.

PulseHealth is engineered to MNC production standards: zero double-booking concurrency guarantees, HttpOnly rotating JWT sessions (`0` `401` noise on public loads via `/api/auth/session`), self-hosted UPI/QR/Card INR checkout (**PulsePay**), time-scoped video consultation links with automatic expiration removal, clinician earnings & `12%` platform-fee settlement analytics, SHA-256 signed vector PDF prescriptions, role-scoped dynamic clinical notifications, and a hardware-accelerated 3D spatial interface.

---

## Table of Contents

1. [Product & Engineering Highlights](#product--engineering-highlights)
2. [System Architecture](#system-architecture)
3. [Zero Race-Condition Booking, Payment & Video Call Flow](#zero-race-condition-booking-payment--video-call-flow)
4. [Appointment Lifecycle State Machine](#appointment-lifecycle-state-machine)
5. [Project Structure](#project-structure)
6. [Data Models & MongoDB Indexes](#data-models--mongodb-indexes)
7. [Security, RBAC & HIPAA-Aligned Controls](#security-rbac--hipaa-aligned-controls)
8. [Complete REST API Reference](#complete-rest-api-reference)
9. [Frontend Workspaces & Performance Engineering](#frontend-workspaces--performance-engineering)
10. [Deploying to Render (Production Cloud Guide)](#deploying-to-render-production-cloud-guide)
11. [Local Environment Setup & Commands](#local-environment-setup--commands)
12. [Seeded Staging Data Reference](#seeded-staging-data-reference)
13. [Verification & Quality Pipeline](#verification--quality-pipeline)
14. [Attribution](#attribution)

---

## Product & Engineering Highlights

### 1. Zero Race-Condition Booking Engine
- **Distributed Slot Locks:** `SET key token NX PX 8000` with atomic Lua compare-and-delete release via Redis (`ioredis`), gracefully falling back to a bounded in-memory atomic TTL lock store (`InMemoryRedisFallback`, 2,000-entry bound + periodic cleanup) when `REDIS_URL` is unset or unreachable. Cache invalidation uses non-blocking Redis `SCAN` + `UNLINK`.
- **MongoDB Partial Unique Index (`uniq_active_doctor_slot`):** Enforces at the WiredTiger storage-engine level that at most one non-cancelled appointment (`held | pending | confirmed | completed`) can occupy `(doctorId, date, timeSlot)` concurrently.
- **Batched Multi-Day Availability Lookups:** `findNextAvailableSlotForDoctor` pre-filters open shifts and loads uncached dates in a single batched MongoDB `.find({ date: { $in: missingDates } })` query instead of sequential per-day loops.
- **Temporary Slot Hold Sweeper:** `POST /api/appointments/hold` reserves a slot for `SLOT_HOLD_TTL_MINUTES` (default `5` minutes) with a live countdown timer inside the responsive split-pane booking canvas.

### 2. Self-Hosted PulsePay INR Gateway (`/api/payments`)
- **Zero Third-Party Payment SDKs:** Built natively in Express + Mongoose with idempotent `PaymentIntent` records (`pp_pi_...`), INR (`₹`) currency formatting, and HMAC-SHA256 signed gateway webhook logs.
- **Supported Payment Methods:**
  - **UPI QR Scan (`upi_qr`):** Dynamic `upi://pay?...` intent payload rendered via a pure-TypeScript ISO/IEC 18004 SVG QR generator (`qrEncoder.ts`).
  - **UPI ID (`upi_id`):** Collect validation (`user@okicici`, `user@ybl`, etc.) with decline simulation rules (`fail@...`).
  - **Credit / Debit Cards (`card`):** Luhn checksum verification, brand detection (Visa, Mastercard, RuPay, Amex), expiry validation, and card decline test BINs (`0002` / `0341`).
  - **NetBanking (`netbanking`) & Wallets (`wallet`):** HDFC, ICICI, SBI, Axis, Kotak, Yes Bank, PhonePe Wallet, Amazon Pay, Paytm Wallet, PulsePay Credits.
- **Vector PDF Receipts & Auto-Refunds:** Generates downloadable A4 PulsePay GST/receipt invoices (`GET /api/payments/:intentId/receipt/pdf`), and cancelling any paid appointment automatically issues a refund transaction.

### 3. Time-Scoped Video Call Engine (`video.service.ts`)
- **Unlocked Strictly After Paid Video Booking:** Completing payment via PulsePay for a `visitType: 'video'` booking automatically provisions an identical consultation room URL (`https://meet.jit.si/PulseHealth-...` by default) to both Patient and Attending Doctor portals. Unpaid or in-person visits do **not** receive a link.
- **Custom Meet / Zoom / Teams Override:** Clinicians can switch any active paid video appointment to Zoom (`zoom.us/j/...`), Google Meet (`meet.google.com/...`), or custom HTTPS room URLs (`PATCH /api/appointments/:id/meeting-link`) or restore Instant Meet anytime before the slot ends.
- **Automatic Removal on Completion / Expiration:** Valid strictly up to `scheduledEndUtc`. When booking time ends (`now >= scheduledEndUtc`), or the visit is marked `completed` / `cancelled` / `rescheduled` / Rx issued, the backend `$unset`s the meeting URL/code (stamping `meetingRemovedAt`), omits `joinUrl` from API responses, and client timers immediately remove links from both portals.

### 4. Doctor Earnings, Booking Analytics & 12% Platform Fee Settlement (`GET /api/doctors/me/analytics`)
- **Multi-Window Analytics in Clinic Timezone:** Covered-index aggregation across **Today**, **Last 7 Days**, **This Month**, and **All Time** with 15-second cache invalidation, displaying total bookings, completed visits, completion rate `%`, gross patient collections (`₹`), PulseHealth **12% Platform Fee Deducted**, and **88% Doctor Net Earnings**.
- **Interactive 7-Day Trend & Payout Statement:** Visual 7-day volume/revenue chart, per-booking settlement ledger, inline PulsePay PDF receipt inspection, and one-click RFC-4180 CSV payout export.

### 5. Role-Scoped Portals, 3D UI & Clinical Intelligence
- **Dynamic Notification Center (`NotificationsCenterMenu`):** Full scrollable clinical inbox split into **Unread Notifications** and **Viewed Notifications** with live unread counter decrement, persistent per-user read state, click-to-navigate deep links, unread restore, and `Mark all read`.
- **Interactive Company Overview & Sandbox (`/`):** Dedicated MNC home showcase featuring a 3D biometric neural lattice backdrop (`AmbientClinicalBackdrop`), cursor-tracked specular 3D depth cards (`Spatial3DCard`), Smart Symptom-to-Specialty Matcher, Live Atomic Hold / Video Auto-Purge / Allergy Guard simulator tabs, PulsePay INR calculator, and FAQ accordion.
- **Dedicated Specialist Directory (`/doctors`):** Isolated to Guests and Patients (hidden from `doctor` and `admin` roles), with INR fee slider, ratings/specialty filters, `localStorage` Saved shortlist toggle, and a **Side-by-Side Specialist Comparison** matrix (`DoctorCompareDialog`, up to 3 doctors with `Lowest Fee` and `Top Rated` highlights).
- **Tamper-Evident EHR & Adherence Checklist (`/patient`):** Live Next Consultation Spotlight, interactive daily dose adherence tracker (`Today's Interactive Medication Checklist`), computed BMI/Vitals summary, and SHA-256 vector Rx PDF downloads with automated allergy blocking.

---

## System Architecture

```mermaid
flowchart TD
    Browser["React 19 SPA (Vite)\nTailwind v4 + Framer Motion + TanStack Query v5 + Zustand\nLazy Route Chunks (~98 kB entry JS) + 3D Canvas Backdrop + PWA Assets"]
    Edge["Production Static Caching (1y immutable assets) / Vite Dev Proxy\n(/api, /healthz, and SPA Fallback)"]

    subgraph Server["Express API Server (:5000 / Render Web Service)"]
        Middleware["Helmet CSP + CORS + Gzip Compression + RateLimit + NoSQL Sanitizer + Zod"]
        Services["Core Domain Services\nauth · scheduling · appointment · video · payment · doctorAnalytics · ehr · pdf · audit"]
    end

    Cache["cacheManager (./server/src/config/redis.ts)\nioredis (SCAN/UNLINK) or Bounded In-Memory TTL Cache & Locks"]
    Mongo["MongoDB (Atlas / Local 8.3)\n9 Mongoose Models + Partial Unique Slot Index + Compound Analytics Indexes"]

    Browser --> Edge --> Middleware --> Services
    Services --> Cache
    Services --> Mongo
```

---

## Zero Race-Condition Booking, Payment & Video Call Flow

```mermaid
sequenceDiagram
    actor P1 as Patient Session A
    actor P2 as Patient Session B
    participant API as Express API & Locks
    participant Pay as PulsePay Gateway
    participant Video as Video Room & Sweeper
    participant DB as MongoDB

    P1->>API: POST /api/appointments/hold (doctorId, date, timeSlot)
    API->>DB: Insert status="held" (TTL +5m) under distributed slot lock
    API-->>P1: 201 Hold Locked + Countdown Timer

    par Competing Slot Race
        P1->>Pay: POST /api/payments/intents + /confirm (UPI QR/UPI ID/Card/NetBank/Wallet)
        P2->>API: POST /api/appointments (same doctorId, date, timeSlot)
    end
    API-->>P2: 409 Conflict (SLOT_ALREADY_BOOKED / SLOT_HELD_BY_OTHER)

    Pay-->>P1: 200 PaymentIntent status="succeeded" (Receipt PDF + HMAC Webhook)
    P1->>API: POST /api/appointments (holdAppointmentId + paymentIntentId)
    API->>Video: Generate time-scoped room (activeFrom..expiresAt=scheduledEndUtc)
    API->>DB: Promote held -> pending + persist meetingLink + link PaymentIntent
    API-->>P1: 201 Booking Confirmed + Shared Video Call Link

    Note over Video,DB: When booking time ends (now >= scheduledEndUtc), completed, or cancelled:
    Video->>DB: $unset meetingLink / meetingRoomCode + set meetingRemovedAt
```

---

## Appointment Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> held: POST /api/appointments/hold
    held --> pending: POST /api/appointments (with optional paymentIntentId)
    [*] --> pending: POST /api/appointments (direct atomic booking)
    held --> cancelled: Hold expired (TTL sweeper) or user switched slot
    pending --> confirmed: PATCH /api/appointments/:id/approve (Doctor/Admin)
    pending --> cancelled: PATCH /api/appointments/:id/cancel (auto-refunds paid intent & removes video link)
    confirmed --> completed: PATCH /api/appointments/:id/complete or POST /api/prescriptions (removes video link)
    confirmed --> cancelled: PATCH /api/appointments/:id/cancel (auto-refunds paid intent & removes video link)
    pending --> cancelled: PATCH /api/appointments/:id/reschedule (moves to new slot & rotates video link)
    confirmed --> cancelled: PATCH /api/appointments/:id/reschedule (moves to new slot & rotates video link)
```

---

## Project Structure

```text
plusehealth/
├── .gitignore                                    # Ignores node_modules, dist, .env secrets, logs
├── package.json                                  # Root workspace convenience scripts (dev, build, test, seed)
├── README.md                                     # MNC architecture, API & split Render deployment guide
├── MEMORY.md                                     # Persistent engineering session memory
├── shared/
│   ├── contracts.ts                              # Canonical TypeScript DTO contracts
│   └── API_CONTRACT.md                           # Frozen REST API specification
├── server/
│   ├── package.json                              # Express 4 + Mongoose 8 + PDFKit + Vitest (@rollup/wasm-node override)
│   ├── tsconfig.json                             # Strict ESM TypeScript (NodeNext)
│   ├── eslint.config.mjs                         # ESLint 9 config
│   ├── vitest.config.ts                          # Serialized integration suite config
│   ├── .env.example                              # Safe backend env template
│   ├── src/
│   │   ├── app.ts                                # Express factory + Helmet CSP + gzip compression + 1y asset cache
│   │   ├── index.ts                              # Boot, auto-seed on empty DB, 30s hold & video link sweepers
│   │   ├── config/                               # env.ts, db.ts, redis.ts (SCAN eviction & bounded fallback)
│   │   ├── models/                               # User, RefreshToken, DoctorProfile, PatientProfile, Appointment, PaymentIntent, Prescription, MedicalRecord, AuditLog
│   │   ├── services/                             # auth, scheduling, appointment, video, payment, doctorAnalytics, ehr, pdf, audit
│   │   ├── middleware/                           # auth, sanitize, validate, rateLimit, error
│   │   ├── validators/schemas.ts                 # Zod schemas
│   │   ├── controllers/                          # health, auth, doctor, patient, appointment, payment, prescription, admin
│   │   ├── routes/                               # Express domain routers
│   │   ├── utils/                                # http.ts, serializers.ts
│   │   ├── types/contracts.ts
│   │   └── scripts/seed.ts                       # CLI seed runner + reusable populatePulseHealthData()
│   └── tests/api.integration.test.ts             # Vitest + Supertest E2E & concurrency integration suite
└── client/
    ├── package.json                              # React 19 + Vite 7 + Tailwind v4 + Framer Motion + Radix/shadcn
    ├── vite.config.ts                            # Dev proxy + vendor manualChunks (react-vendor, radix-ui, query-http, ui-motion)
    ├── index.html                                # Favicon suite, manifest, Outfit + Plus Jakarta Sans fonts, theme-color
    ├── .env.example
    ├── public/                                   # favicon.svg, favicon.ico, PNG manifest icons, site.webmanifest, robots.txt
    └── src/
        ├── App.tsx                               # React.lazy route code-splitting, offline detector, ProtectedRoute, bottom-right Toaster
        ├── index.css                             # Tailwind v4 dark/light design tokens, glass surfaces, 3D utilities, content-visibility
        ├── hooks/usePulseHealthQueries.ts        # TanStack Query v5 queries, prefetch helpers & optimistic mutations
        ├── lib/                                  # api.ts, avatarPresets.ts, calendar.ts, date.ts, prefetch.ts, qrEncoder.ts, utils.ts
        ├── stores/                               # authStore.ts, uiStore.ts
        ├── components/                           # AmbientClinicalBackdrop, Spatial3DCard, InteractiveShowcaseTools, MncProductSections, CommandJumpDialog, NotificationsCenterMenu, DoctorCompareDialog, BookingModal, PulsePayCheckout, VideoCallCard, DoctorEarningsPanel, Navbar, Footer, UI primitives
        └── pages/                                # LandingDiscoveryPage, FindDoctorsPage, CompanyInfoPage, AuthPage, ProfilePage, PatientPortalPage, DoctorStationPage, AdminCenterPage
```

---

## Data Models & MongoDB Indexes

| Model | Primary Fields | Critical Indexes & Constraints |
| --- | --- | --- |
| **User** | `email`, `passwordHash` (`select: false`), `firstName`, `lastName`, `role`, `timezone`, `avatarUrl`, `passwordResetTokenHash` | `email` (unique), `role`, `isActive` |
| **RefreshToken** | `userId`, `familyId`, `tokenHash`, `replacedByTokenHash`, `revokedAt`, `expiresAt`, `userAgent`, `ipAddress` | `tokenHash` (unique), `expiresAt` (`expireAfterSeconds: 0`), `{ userId: 1, familyId: 1 }` |
| **DoctorProfile** | `userId`, `specialty`, `licenseNumber`, `qualifications`, `consultationFee`, `currency`, `timezone`, `slotDurationMinutes`, `verificationStatus`, `workingShifts[]` | `userId` (unique), `licenseNumber` (unique), `{ verificationStatus: 1, specialty: 1, rating: -1 }` |
| **PatientProfile** | `userId`, `dateOfBirth`, `gender`, `bloodGroup`, `allergies[]`, `chronicConditions[]`, `currentMedications[]`, `insuranceProvider`, `latestVitals` | `userId` (unique) |
| **Appointment** | `appointmentCode`, `patientId`, `doctorId`, `date`, `timeSlot`, `scheduledStartUtc`, `scheduledEndUtc`, `visitType`, `status`, `paymentStatus`, `meetingProvider`, `meetingLink`, `meetingExpiresAt`, `meetingRemovedAt`, `review` | **`uniq_active_doctor_slot`:** unique `{ doctorId: 1, date: 1, timeSlot: 1 }` where `status: { $in: ['held', 'pending', 'confirmed', 'completed'] }`; `{ patientId: 1, scheduledStartUtc: -1 }`; `{ doctorId: 1, date: 1, status: 1 }`; `{ doctorId: 1, status: 1, scheduledStartUtc: -1 }`; `{ status: 1, scheduledEndUtc: 1 }`; `{ status: 1, holdExpiresAt: 1 }`; `meetingExpiresAt` |
| **PaymentIntent** | `intentId`, `clientSecret`, `idempotencyKey`, `patientId`, `doctorId`, `appointmentId`, `amount`, `currency`, `status`, `paymentMethodType`, `transactionReference`, `receiptNumber`, `webhookEvents[]` | `intentId` (unique), `clientSecret` (unique), `idempotencyKey` (sparse unique), `{ patientId: 1 }`, `{ doctorId: 1 }` |
| **Prescription** | `prescriptionNumber`, `verificationHash`, `appointmentId`, `patientId`, `doctorId`, `diagnosis`, `icd10Code`, `medications[]`, `allergyAcknowledged` | `prescriptionNumber` (unique), `appointmentId` (unique), `{ patientId: 1, issuedAt: -1 }`, `{ doctorId: 1, issuedAt: -1 }` |
| **MedicalRecord** | `patientId`, `doctorId`, `appointmentId`, `prescriptionId`, `recordType`, `title`, `summary`, `attachments[]`, `recordedAt` | `{ patientId: 1, recordedAt: -1 }` |
| **AuditLog** | `actorId`, `actorRole`, `actorEmail`, `action`, `resourceType`, `resourceId`, `outcome`, `ipAddress`, `metadata`, `createdAt` | `{ createdAt: -1 }`, `{ outcome: 1, createdAt: -1 }`, `{ resourceType: 1, resourceId: 1, createdAt: -1 }` |

---

## Security, RBAC & HIPAA-Aligned Controls

- **Cookie-Based JWT Rotation & Clean Session Bootstrap:** Access (`15m`) and refresh (`7d`) tokens are stored in `httpOnly` cookies (`sameSite` auto-negotiated for cross-origin Render deployments). `GET /api/auth/session` performs quiet session bootstrapping for visitors without triggering `401` console noise, while protected endpoints enforce `requireAuth` (`401`).
- **Token Reuse Family Revocation:** Reusing any rotated `refreshToken` triggers `TOKEN_REUSE_DETECTED` (`401`) and revokes every device session in that `familyId`.
- **RBAC & Strict Privacy Boundaries:**
  - `patient`: Accesses specialist booking directory (`/doctors`), personal bookings, payments, EHR records, and prescriptions. Never exposed internal doctor platform-fee deductions.
  - `doctor`: Role-isolated navigation without patient discovery (`Find Doctors` hidden in Navbar, Home, Footer, Quick Jump, and guarded on `/doctors`); accesses `GET /api/doctors/me/analytics`, consultation queue, patient EHR inspection, Rx issuance, and custom Zoom/Google Meet overrides.
  - `admin`: Reviews clinician credentials, monitors `$facet` system telemetry, inspects PulsePay gateway fee collections, and searches audit logs.
- **No Exposed Credentials on Auth UI:** Login and registration forms at `/auth` contain zero pre-filled or quick-fill credential shortcuts.
- **Input Sanitization & CSP:** Recursive NoSQL key/control-character sanitization (`sanitizeInput`) paired with Helmet CSP supporting Google Fonts, SVG/PNG icons, and `blob:` vector PDF previews.

---

## Complete REST API Reference

All API responses return normalized envelopes:
- **Success:** `{ "success": true, "message?": "...", "data": ..., "meta?": ... }`
- **Error:** `{ "success": false, "error": { "code": "...", "message": "...", "details?": ... } }`

### Health & Authentication
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/healthz` | Public | Uptime, MongoDB connection/transaction topology, and cache mode (`redis` or `memory`) with `Cache-Control: no-store` |
| `GET` | `/api/auth/session` | Optional | Quietly restores active user session or rotates valid refresh cookie (`200 { data: null }` when signed out) |
| `POST` | `/api/auth/signup` | Public | Register `patient` or `doctor` with profile creation and auth cookies |
| `POST` | `/api/auth/login` | Public | Verify password and set rotating HttpOnly JWT cookies |
| `POST` | `/api/auth/refresh` | Cookie | Rotate refresh token pair with reuse detection |
| `POST` | `/api/auth/logout` | Optional | Revoke current refresh token family and clear cookies |
| `POST` | `/api/auth/forgot-password` | Public | Issue 15-min hashed reset token |
| `POST` | `/api/auth/reset-password` | Public | Reset password and revoke all active sessions |
| `GET` | `/api/auth/me` | Required | Fetch current `{ user, doctorProfile?, patientProfile? }` |
| `PATCH` | `/api/auth/profile` | Required | Update account details, timezone, and curated avatar preset |
| `PATCH` | `/api/auth/change-password` | Required | Change password and revoke all other active sessions |
| `GET` / `POST` | `/api/auth/sessions`, `/api/auth/logout-all` | Required | Inspect active sessions or revoke all other devices |

### Doctors, Analytics & EHR
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/doctors` | Public | Cached directory search by specialty, INR fee range, rating, and batched next slot (`Cache-Control: public, max-age=15, stale-while-revalidate=30`) |
| `GET` | `/api/doctors/:id`, `/api/doctors/:id/slots` | Public / Opt | Clinician profile and live timezone-converted slot availability |
| `GET` | `/api/doctors/me/analytics` | `doctor` | Cached Today / 7d / Month / All-Time bookings, Gross INR, 12% Platform Fee, 88% Net Payout, trend, ledger |
| `PUT` / `PATCH` | `/api/doctors/me/schedule`, `/api/doctors/me/profile` | `doctor` | Update shifts, slot duration, buffers, blocked dates, fee, and clinic bio |
| `GET` / `PUT` | `/api/patients/me`, `/api/patients/:patientId/records` | Role-Scoped | Manage allergies/vitals/demographics and inspect longitudinal EHR + prescriptions |

### Appointments & Time-Scoped Video Links
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/appointments/hold` | `patient` | Acquire temporary exclusive slot hold |
| `POST` | `/api/appointments` | `patient` | Atomically finalize booking; generates time-bound video link if `paid` & `video` |
| `GET` | `/api/appointments`, `/:id` | Required | Role-scoped appointments (expired video links auto-swept before serialization) |
| `PATCH` | `/api/appointments/:id/approve` | `doctor \| admin` | Confirm pending appointment |
| `PATCH` | `/api/appointments/:id/complete` | `doctor \| admin` | Mark consultation completed & auto-remove video call link |
| `PATCH` | `/api/appointments/:id/cancel` | Required | Cancel slot, issue automatic PulsePay refund if paid, & auto-remove video link |
| `PATCH` | `/api/appointments/:id/reschedule` | Required | Atomically move appointment slot & re-scope video link to new booking window |
| `PATCH` | `/api/appointments/:id/meeting-link` | `doctor \| admin` | Switch paid video appointment to Zoom / Google Meet / Teams HTTPS link or restore Auto Meet |
| `POST` | `/api/appointments/:id/review` | `patient` | Submit 1–5 star consultation feedback & recalculate clinician rating |

### Prescriptions, PulsePay & Admin
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` / `GET` | `/api/prescriptions`, `/:id`, `/:id/pdf` | Role-Scoped | Issue allergy-checked Rx, auto-complete appointment, remove video link, stream vector PDF |
| `POST` / `GET` | `/api/payments/intents`, `/:intentId/confirm`, `/`, `/:intentId/receipt/pdf` | Role-Scoped | PulsePay INR gateway (`upi_qr`, `upi_id`, Luhn `card`, `netbanking`, `wallet`) & PDF receipts |
| `GET` / `PATCH` | `/api/admin/metrics`, `/doctors`, `/doctors/:id/verify`, `/audit-logs` | `admin` | `$facet` platform telemetry, clinician verification queue, and audit trail exploration |

---

## Frontend Workspaces & Performance Engineering

- **Route & Vendor Bundle Optimization ([vite.config.ts](file:///S:/doctor/client/vite.config.ts), [App.tsx](file:///S:/doctor/client/src/App.tsx)):** Splits `react-vendor`, `radix-ui`, `query-http`, and `ui-motion` into dedicated browser-cached chunks alongside `React.lazy` page bundles (keeping main app entry JS under `100 kB` raw / `~30 kB` gzip).
- **Zero-Reflow 3D & Hover Prefetching:** [Spatial3DCard.tsx](file:///S:/doctor/client/src/components/Spatial3DCard.tsx) caches element bounding geometry on `pointerenter`, [AmbientClinicalBackdrop.tsx](file:///S:/doctor/client/src/components/AmbientClinicalBackdrop.tsx) uses squared-distance culling + tab-visibility gating, and [prefetch.ts](file:///S:/doctor/client/src/lib/prefetch.ts) warms lazy chunks and `/doctors` directory queries on link hover/focus.
- **PWA, Command Palette & Corporate Footer:** Full favicon suite, `site.webmanifest`, `robots.txt`, role-scoped `Ctrl+K` Quick Jump palette ([CommandJumpDialog.tsx](file:///S:/doctor/client/src/components/CommandJumpDialog.tsx)), live `/healthz` operational dot, and corporate routes:
  - `/` — **Flagship Company Home & Interactive Care Sandbox**
  - `/doctors` — **Verified Specialist Directory, Shortlist & Side-by-Side Comparison**
  - `/patient` — **Patient Health Portal** (Spotlight, Medication Adherence Checklist, Video Calls, EHR, Payments)
  - `/doctor` — **Doctor Consultation Station** (Queue Progress, Analytics & 12% Fee Ledger, Shift Scheduler, Rx Builder)
  - `/admin` — **Admin Command Center** (Verification, HIPAA Audit Explorer, PulsePay Commission Ledger)
  - `/profile` — **Unified Profile & Session Security**
  - `/auth` — **Clean Authentication** (Sign In, Create Patient/Doctor Account, Password Reset)
  - `/about`, `/security`, `/privacy`, `/terms`, `/contact` — **Corporate, Trust & Compliance Hub**

---

## Deploying to Render (Production Cloud Guide)

PulseHealth deploys cleanly as **two dedicated Render services** from the same GitHub repository (`ShreyanshJain105/plusehealth`):
1. **Backend Web Service** (`Root Directory: server`)
2. **Frontend Static Site** (`Root Directory: client`)

### Step 1: Provision a MongoDB Atlas Database
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Network Access**, allow Render outbound connections (`0.0.0.0/0` for dynamic free-tier IPs).
3. Copy your SRV connection string (`mongodb+srv://.../pulsehealth?retryWrites=true&w=majority`).

### Step 2: Deploy Backend Web Service (`./server`)
1. On [Render Dashboard](https://dashboard.render.com/), create **New Web Service** connected to `ShreyanshJain105/plusehealth` (`main` branch):
   - **Root Directory:** `server`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/healthz`
2. Configure **Environment Variables**:

| Variable | Value | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables production logging, compression & immutable asset caching defaults |
| `MONGODB_URI` | `mongodb+srv://...` | MongoDB Atlas connection string |
| `CLIENT_URL` | `https://<your-frontend>.onrender.com` | Exact Frontend Static Site URL (CORS & CSP `frame-ancestors`) |
| `COOKIE_SECURE` | `true` | Sends HttpOnly JWT cookies exclusively over HTTPS |
| `COOKIE_SAME_SITE` | `none` | Required for cross-origin HttpOnly cookies across separate Render subdomains |
| `SERVE_CLIENT` | `false` | Disables bundled SPA static serving since Frontend runs separately |
| `AUTO_SEED_ON_EMPTY` | `true` | Automatically seeds initial specialties, doctors & reference clinical data when DB is empty |
| `JWT_ACCESS_SECRET` | *(32+ char random string)* | Signs 15-min access JWTs |
| `JWT_REFRESH_SECRET` | *(32+ char random string)* | Signs 7-day rotating refresh JWTs |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | Refresh token TTL |
| `SLOT_HOLD_TTL_MINUTES` | `5` | Temporary slot hold expiration window |
| `REDIS_URL` | *(Optional)* | Leave blank for bounded in-memory TTL & locks |

### Step 3: Deploy Frontend Static Site (`./client`)
1. On Render Dashboard, create **New Static Site** connected to `ShreyanshJain105/plusehealth` (`main` branch):
   - **Root Directory:** `client`
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
2. Set Environment Variable `VITE_API_URL` = `https://<your-backend>.onrender.com/api`.
3. Under **Redirects / Rewrites**, add a **Rewrite** rule so all React Router routes (`/doctors`, `/patient`, `/doctor`, `/admin`, `/profile`, `/auth`, `/about`, `/privacy`, `/terms`, `/security`, `/contact`) load cleanly on refresh:
   - **Source:** `/*` -> **Destination:** `/index.html` -> **Action:** `Rewrite`.

---

## Local Environment Setup & Commands

### Prerequisites
- **Node.js:** v20+ (verified on Node `v24.21.0`)
- **MongoDB:** Running locally on `127.0.0.1:27017` (verified on MongoDB `8.3`)
- **Redis (Optional):** Set `REDIS_URL` in `server/.env` if available; leave blank for built-in in-memory cache & locks.

### Root Commands
```powershell
npm run install:all
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
npm run seed
npm run dev
```

For production builds and checks:
```powershell
npm run typecheck
npm run lint
npm run build
npm run test
npm start
```

---

## Seeded Staging Data Reference

Running `npm run seed` populates **1 Admin, 10 Doctors (9 verified INR specialists, 1 pending verification), 10 Patients, Sample Appointments, 5 PulsePay Transactions, Verified Digital Prescriptions, and Audit Logs** for local testing (`server/src/scripts/seed.ts`):

| Role | Email | Default Local Password | Profile Details |
| --- | --- | --- | --- |
| **Admin** | `admin@pulsehealth.io` | `Admin@1234` | Claire Mercer — Admin Command Center |
| **Doctor (Verified)** | `dr.elena@pulsehealth.io` | `Doctor@1234` | Dr. Elena Vance — Cardiology (`₹1,499`, Mumbai) |
| **Doctor (Verified)** | `dr.arjun@pulsehealth.io` | `Doctor@1234` | Dr. Arjun Mehta — Neurology (`₹1,799`, Mumbai) |
| **Doctor (Verified)** | `dr.maya@pulsehealth.io` | `Doctor@1234` | Dr. Maya Patel — Dermatology (`₹999`, Ahmedabad) |
| **Doctor (Verified)** | `dr.marcus@pulsehealth.io` | `Doctor@1234` | Dr. Marcus Thorne — Internal Medicine (`₹799`, New Delhi) |
| **Doctor (Verified)** | `dr.kavya@pulsehealth.io` | `Doctor@1234` | Dr. Kavya Iyer — Orthopedics (`₹1,299`, Bengaluru) |
| **Doctor (Verified)** | `dr.rohan@pulsehealth.io` | `Doctor@1234` | Dr. Rohan Kulkarni — Gastroenterology (`₹1,399`, Pune) |
| **Doctor (Verified)** | `dr.ananya@pulsehealth.io` | `Doctor@1234` | Dr. Ananya Deshmukh — Gynecology (`₹1,199`, Hyderabad) |
| **Doctor (Verified)** | `dr.kabir@pulsehealth.io` | `Doctor@1234` | Dr. Kabir Malhotra — Psychiatry (`₹1,599`, New Delhi) |
| **Doctor (Verified)** | `dr.nisha@pulsehealth.io` | `Doctor@1234` | Dr. Nisha Menon — Ophthalmology (`₹899`, Chennai) |
| **Doctor (Pending)** | `dr.sofia@pulsehealth.io` | `Doctor@1234` | Dr. Sofia Alvarez — Pediatrics (`₹1,099`, Bengaluru, pending admin approval) |
| **Patients 1–10** | `patient1@pulsehealth.io` .. `patient10@pulsehealth.io` | `Patient@1234` | Multi-timezone patient accounts across clinical histories |

---

## Verification & Quality Pipeline

- **Windows Application Control Compatibility:** Both [server/package.json](file:///S:/doctor/server/package.json) and [client/package.json](file:///S:/doctor/client/package.json) pin `"rollup": "npm:@rollup/wasm-node@4.70.0"` inside `overrides` so builds run cleanly across Windows policy environments as well as macOS and Linux Render containers.
- **Automated Integration Suite ([api.integration.test.ts](file:///S:/doctor/server/tests/api.integration.test.ts)):** Verifies `/healthz`, cookie JWT rotation & reuse revocation, NoSQL sanitization, RBAC boundaries, 10-way concurrent slot-booking race lock (`1 × 201`, `9 × 409`), allergy prescription guard & vector PDF streaming, PulsePay INR methods/refunds/receipt PDFs, and time-scoped Meet/Zoom link generation & auto-removal.

---

## Attribution

**Developed and tested by Shreyansh Jain, Associate QA**
