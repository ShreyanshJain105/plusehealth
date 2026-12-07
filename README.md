# PulseHealth Care Platform (`plusehealth`)

**An Enterprise Telehealth, Atomic Slot Scheduling, Self-Hosted INR Payment Gateway & EHR Platform** built with **Node.js, Express, TypeScript, MongoDB, PDFKit, React 19, Tailwind CSS v4, TanStack Query v5, and Zustand**.

PulseHealth is engineered to MNC production standards: zero double-booking concurrency guarantees, HttpOnly rotating JWT sessions, self-hosted UPI/QR/Card INR checkout (**PulsePay**), time-scoped video consultation links with automatic expiration removal, clinician earnings & `12%` platform-fee settlement analytics, and SHA-256 signed vector PDF prescriptions.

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
9. [Frontend Workspaces & Production Optimization](#frontend-workspaces--production-optimization)
10. [Deploying to Render (Production Cloud Guide)](#deploying-to-render-production-cloud-guide)
11. [Local Environment Setup & Commands](#local-environment-setup--commands)
12. [Seeded Data & Demo Credentials](#seeded-data--demo-credentials)
13. [Verification & Quality Pipeline](#verification--quality-pipeline)

---

## Product & Engineering Highlights

### 1. Zero Race-Condition Booking Engine
- **Distributed Slot Locks:** `SET key token NX PX 8000` with atomic Lua compare-and-delete release via Redis (`ioredis`), seamlessly falling back to a process-local atomic TTL lock store (`InMemoryRedisFallback`) when `REDIS_URL` is unset or unreachable.
- **MongoDB Partial Unique Index (`uniq_active_doctor_slot`):** Enforces at the WiredTiger storage-engine level that at most one non-cancelled appointment (`held | pending | confirmed | completed`) can occupy `(doctorId, date, timeSlot)` concurrently.
- **Adaptive Transaction Wrapper (`runInTransaction`):** Automatically detects replica-set / `mongos` topology at startup. Uses full multi-document ACID transactions (`session.withTransaction`) on replica sets/Atlas, and atomic single-document transitions with explicit compensation rollback on standalone MongoDB.
- **Temporary Slot Hold Sweeper:** `POST /api/appointments/hold` reserves a slot for `SLOT_HOLD_TTL_MINUTES` (default `5` minutes) with a live countdown timer inside the responsive split-pane booking canvas. Expired holds are swept automatically before slot reads and on a `30s` background interval.

### 2. Self-Hosted PulsePay INR Gateway (`/api/payments`)
- **Zero Third-Party Payment SDKs:** Built natively in Express + Mongoose with idempotent `PaymentIntent` records (`pp_pi_...`), INR (`₹`) currency formatting, and HMAC-SHA256 signed gateway webhook logs.
- **Supported Payment Methods:**
  - **UPI QR Scan (`upi_qr`):** Dynamic `upi://pay?...` intent payload rendered via a pure-TypeScript ISO/IEC 18004 SVG QR generator (`qrEncoder.ts`).
  - **UPI ID (`upi_id`):** Collect validation (`user@okicici`, `user@ybl`, etc.) with decline simulation rules (`fail@...`).
  - **Credit / Debit Cards (`card`):** Luhn checksum verification, brand detection (Visa, Mastercard, RuPay, Amex), expiry validation, and card decline test BINs (`0002` / `0341`).
  - **NetBanking (`netbanking`) & Wallets (`wallet`):** HDFC, ICICI, SBI, Axis, Kotak, Yes Bank, PhonePe Wallet, Amazon Pay, Paytm Wallet, PulsePay Credits.
- **Vector PDF Receipts & Auto-Refunds:** Generates downloadable A4 PulsePay GST/receipt invoices (`GET /api/payments/:intentId/receipt/pdf`), and cancelling any paid appointment automatically issues a refund transaction.

### 3. Time-Scoped Video Call Engine (`video.service.ts`)
- **Unlocked Strictly After Paid Video Booking:** Paying via PulsePay and completing a `visitType: 'video'` booking automatically generates a shared consultation room link (`https://meet.jit.si/PulseHealth-...` by default) synchronized identically for both Doctor and Patient. Unpaid or in-person bookings do **not** receive a link.
- **Custom Meet / Zoom / Teams Override:** Clinicians can switch any active paid video appointment to their clinic's Zoom (`zoom.us/j/...`), Google Meet (`meet.google.com/...`), or custom HTTPS room (`PATCH /api/appointments/:id/meeting-link`) or restore Instant Meet anytime before the slot ends.
- **Automatic Removal When Booking Completes:** Links are valid strictly up to `scheduledEndUtc`. As soon as booking time completes (`now >= scheduledEndUtc`), or the appointment is marked `completed` / `cancelled` / `rescheduled` / Rx issued, the backend `$unset`s the meeting URL/code in MongoDB (stamped with `meetingRemovedAt`), omits `joinUrl` from API responses, and live client timers immediately remove the link from both portals.

### 4. Doctor Earnings, Booking Analytics & 12% Platform Fee Settlement (`GET /api/doctors/me/analytics`)
- **Multi-Window Tracking in Clinic Timezone:** Instant aggregation across **Today**, **Last 7 Days**, **This Month**, and **All Time** showing total bookings, completed visits, completion rate `%`, gross patient collections (`₹`), PulseHealth **12% Platform Fee Deducted**, and **88% Doctor Net Earnings**.
- **Interactive 7-Day Trend & Payout Statement:** Visual 7-day volume/revenue chart, per-booking settlement ledger table, inline PulsePay PDF receipt inspection, and one-click RFC-4180 CSV payout export.

### 5. Clinical UX, EHR & Tamper-Evident Digital Rx
- **Timezone-Accurate Scheduling:** Slots stored canonically in the doctor's IANA timezone and converted live via `Intl.DateTimeFormat` into the user's selected browser timezone.
- **Interactive Prescription Builder:** Auto-calculates `dosesPerDay`, `doseTimes`, and `totalQuantity` from frequency codes (`QD`, `BID`, `TID`, `QID`, `QHS`, `PRN`, `1-0-1`, `1-1-1`, `1-0-0`, `0-0-1`), blocks issuance until documented patient allergies are acknowledged, inserts a longitudinal `MedicalRecord`, and streams A4 PDFKit Rx files signed with SHA-256 `verificationHash`.

---

## System Architecture

```mermaid
flowchart TD
    Browser["React 19 SPA (Vite)\nTailwind v4 + shadcn/ui + TanStack Query v5 + Zustand\nRoute-Split Lazy Chunks + PWA Icons/Manifest"]
    Edge["Production Same-Origin Express Static / Vite Dev Proxy\n(/api, /healthz, and SPA Fallback)"]

    subgraph Server["Express API Server (:5000 / Render Web Service)"]
        Middleware["Helmet CSP + CORS + RateLimit + NoSQL Sanitizer + Zod"]
        Services["Core Domain Services\nauth · scheduling · appointment · video · payment · doctorAnalytics · ehr · pdf · audit"]
    end

    Cache["cacheManager (./server/src/config/redis.ts)\nioredis (when REDIS_URL set) or Built-In In-Memory TTL + Locks"]
    Mongo["MongoDB (Atlas / Local 8.3)\n9 Mongoose Models + uniq_active_doctor_slot Partial Index"]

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
│   │   ├── app.ts                                # Express factory + Helmet CSP + production SPA static serving
│   │   ├── index.ts                              # Boot, auto-seed on empty DB, 30s hold & video link sweepers
│   │   ├── config/                               # env.ts, db.ts, redis.ts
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
    ├── package.json                              # React 19 + Vite 7 + Tailwind v4 + Radix/shadcn
    ├── vite.config.ts                            # Dev proxy + vendor manualChunks
    ├── index.html                                # Favicon suite, manifest, theme-color & Open Graph tags
    ├── .env.example
    ├── public/                                   # favicon.svg, favicon.ico, PNG manifest icons, site.webmanifest, robots.txt
    └── src/
        ├── App.tsx                               # React.lazy route code-splitting, offline detector, ProtectedRoute
        ├── index.css                             # Tailwind v4 dark/light design tokens
        ├── hooks/usePulseHealthQueries.ts        # TanStack Query v5 queries & optimistic mutations
        ├── lib/                                  # api.ts, avatarPresets.ts, calendar.ts, date.ts, qrEncoder.ts, utils.ts
        ├── stores/                               # authStore.ts, uiStore.ts
        ├── components/                           # BookingModal (canvas), PulsePayCheckout, PulsePayQrCode, VideoCallCard, DoctorEarningsPanel, SlotSchedulePicker, Navbar, Footer, UI primitives
        └── pages/                                # LandingDiscoveryPage, AuthPage, ProfilePage, PatientPortalPage, DoctorStationPage, AdminCenterPage
```

---

## Data Models & MongoDB Indexes

| Model | Primary Fields | Critical Indexes & Constraints |
| --- | --- | --- |
| **User** | `email`, `passwordHash` (`select: false`), `firstName`, `lastName`, `role`, `timezone`, `avatarUrl`, `passwordResetTokenHash` | `email` (unique), `role`, `isActive` |
| **RefreshToken** | `userId`, `familyId`, `tokenHash`, `replacedByTokenHash`, `revokedAt`, `expiresAt`, `userAgent`, `ipAddress` | `tokenHash` (unique), `expiresAt` (`expireAfterSeconds: 0`), `{ userId: 1, familyId: 1 }` |
| **DoctorProfile** | `userId`, `specialty`, `licenseNumber`, `qualifications`, `consultationFee`, `currency`, `timezone`, `slotDurationMinutes`, `verificationStatus`, `workingShifts[]` | `userId` (unique), `licenseNumber` (unique), `{ verificationStatus: 1, specialty: 1, rating: -1 }` |
| **PatientProfile** | `userId`, `dateOfBirth`, `gender`, `bloodGroup`, `allergies[]`, `chronicConditions[]`, `currentMedications[]`, `insuranceProvider`, `latestVitals` | `userId` (unique) |
| **Appointment** | `appointmentCode`, `patientId`, `doctorId`, `date`, `timeSlot`, `scheduledStartUtc`, `scheduledEndUtc`, `visitType`, `status`, `paymentStatus`, `meetingProvider`, `meetingLink`, `meetingExpiresAt`, `meetingRemovedAt`, `review` | **`uniq_active_doctor_slot`:** unique `{ doctorId: 1, date: 1, timeSlot: 1 }` where `status: { $in: ['held', 'pending', 'confirmed', 'completed'] }`; `{ patientId: 1, scheduledStartUtc: -1 }`; `{ doctorId: 1, date: 1, status: 1 }`; `meetingExpiresAt` |
| **PaymentIntent** | `intentId`, `clientSecret`, `idempotencyKey`, `patientId`, `doctorId`, `appointmentId`, `amount`, `currency`, `status`, `paymentMethodType`, `transactionReference`, `receiptNumber`, `webhookEvents[]` | `intentId` (unique), `clientSecret` (unique), `idempotencyKey` (sparse unique), `{ patientId: 1 }`, `{ doctorId: 1 }` |
| **Prescription** | `prescriptionNumber`, `verificationHash`, `appointmentId`, `patientId`, `doctorId`, `diagnosis`, `icd10Code`, `medications[]`, `allergyAcknowledged` | `prescriptionNumber` (unique), `appointmentId` (unique), `{ patientId: 1, issuedAt: -1 }`, `{ doctorId: 1, issuedAt: -1 }` |
| **MedicalRecord** | `patientId`, `doctorId`, `appointmentId`, `prescriptionId`, `recordType`, `title`, `summary`, `attachments[]`, `recordedAt` | `{ patientId: 1, recordedAt: -1 }` |
| **AuditLog** | `actorId`, `actorRole`, `actorEmail`, `action`, `resourceType`, `resourceId`, `outcome`, `ipAddress`, `metadata`, `createdAt` | `{ createdAt: -1 }`, `{ resourceType: 1, resourceId: 1, createdAt: -1 }` |

---

## Security, RBAC & HIPAA-Aligned Controls

- **Cookie-Based JWT Rotation:** Access (`15m`) and refresh (`7d`) tokens are issued strictly as `httpOnly`, `sameSite: 'lax'`, `path: '/'` cookies (`secure` automatically enabled when `NODE_ENV=production` or `COOKIE_SECURE=true` behind Render's TLS proxy).
- **Token Reuse Family Revocation:** Reusing any rotated `refreshToken` triggers `TOKEN_REUSE_DETECTED` (`401`) and immediately revokes every device session in that `familyId`.
- **RBAC & Strict Privacy Boundaries:**
  - `patient`: Accesses only their own bookings, payments, EHR records, and prescriptions. Never exposed internal doctor platform-fee deductions.
  - `doctor`: Accesses analytics (`GET /api/doctors/me/analytics`), queue, EHR records for patients they treat, prescriptions, and custom Zoom/Google Meet room overrides only on their own paid appointments.
  - `admin`: Reviews clinician credentials, monitors telemetry, inspects PulsePay gateway fee collections, and searches immutable `AuditLog` entries.
- **Input Sanitization & CSP:** Recursive NoSQL key/control-character sanitization (`sanitizeInput`) paired with Helmet CSP allowing Google Fonts, SVG/PNG icons, and `blob:` vector PDF `<iframe />` previews.

---

## Complete REST API Reference

All API responses return normalized envelopes:
- **Success:** `{ "success": true, "message?": "...", "data": ..., "meta?": ... }`
- **Error:** `{ "success": false, "error": { "code": "...", "message": "...", "details?": ... } }`

### Health & Authentication
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/healthz` | Public | Uptime, MongoDB connection/transaction topology, and cache mode (`redis` or `memory`) |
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
| `GET` | `/api/doctors` | Public | Directory search by specialty, fee range (INR), rating, and live next slot |
| `GET` | `/api/doctors/:id`, `/api/doctors/:id/slots` | Public / Opt | Clinician profile and live timezone-converted slot availability |
| `GET` | `/api/doctors/me/analytics` | `doctor` | Today / 7d / Month / All-Time bookings, Gross INR, 12% Platform Fee, Net Payout, trend, ledger |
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
| `GET` / `PATCH` | `/api/admin/metrics`, `/doctors`, `/doctors/:id/verify`, `/audit-logs` | `admin` | Platform KPIs, clinician verification workflow, and audit trail exploration |

---

## Frontend Workspaces & Production Optimization

- **Route-Level Code Splitting ([App.tsx](file:///S:/doctor/client/src/App.tsx)):** All six routes (`LandingDiscoveryPage`, `AuthPage`, `PatientPortalPage`, `DoctorStationPage`, `AdminCenterPage`, `ProfilePage`) load via `React.lazy` + `<Suspense>` skeleton fallbacks so every page bundle stays lightweight (`16–59 kB`).
- **PWA & Asset Readiness (`client/public/`):** Includes SVG favicon, multi-size `.ico` (`16/32/48`), PNG manifest icons (`96`, `180`, `192`, `512`), `site.webmanifest`, `robots.txt`, and live `/healthz` operational status indicator in [Footer.tsx](file:///S:/doctor/client/src/components/Footer.tsx).
- **Six Role Workspaces:**
  - `/` — **Specialist Discovery & Booking Canvas**: INR filtering, `DoctorDetailDialog`, interactive `BookingModal` canvas with slot countdown & inline PulsePay INR checkout.
  - `/patient` — **Patient Health Portal**: Active Meet/Zoom consultation launcher with live auto-expiry timer, `.ics` export, Daily Medication Timing Guide, EHR timeline, Health Profile, Payments/Receipts, and PDF Rx viewer.
  - `/doctor` — **Doctor Consultation Station**: Executive Today / Last 7 Days / This Month / All-Time KPIs, `12%` platform fee settlement tracking, 7-day trend visualization, CSV payout export, live Queue search, custom Zoom/Meet link editor, Patient EHR inspector, and Digital Rx builder.
  - `/admin` — **Admin Command Center**: Telemetry KPIs, doctor license verification queue, PulsePay INR gateway & commission ledger, and audit log viewer.
  - `/profile` — **Unified Profile & Session Security**: Curated avatar icon picker, password strength updater, reset workflow, active device session revocation, and role settings.
  - `/auth` — **Authentication & Demo Switcher**: Cookie login, signup, recovery flow, and instant one-click demo access.

---

## Deploying to Render (Production Cloud Guide)

PulseHealth deploys cleanly as **two dedicated Render services** from the same GitHub repository (`ShreyanshJain105/plusehealth`):
1. **Backend Web Service** (`Root Directory: server`) — Node.js Express API, MongoDB connection, 30s background hold/video-link sweepers, PulsePay INR gateway, and vector PDFKit streaming.
2. **Frontend Static Site** (`Root Directory: client`) — React 19 + Vite production bundle connected to your Backend Web Service URL via `VITE_API_URL`.

### Step 1: Provision a Free MongoDB Atlas Database
1. Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) (M0 Sandbox).
2. Under **Network Access**, allow Render outbound connections (`0.0.0.0/0` for dynamic free-tier IPs).
3. Copy your SRV connection string, for example:
   `mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/pulsehealth?retryWrites=true&w=majority`

---

### Step 2: Deploy Backend Web Service (`./server`)
1. Open [Render Dashboard](https://dashboard.render.com/) -> **New +** -> **Web Service**.
2. Connect repository **`ShreyanshJain105/plusehealth`** (`main` branch) and configure:
   - **Name:** `plusehealth-api` (or your preferred backend name)
   - **Root Directory:** `server`
   - **Runtime:** `Node`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/healthz`
3. Add the following **Environment Variables** on the Backend Web Service:

| Variable | Value | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables production Express logging & defaults |
| `MONGODB_URI` | `mongodb+srv://...` | Your MongoDB Atlas connection string |
| `CLIENT_URL` | `https://<your-frontend>.onrender.com` | Exact Frontend Static Site URL (for CORS & CSP `frame-ancestors`) |
| `COOKIE_SECURE` | `true` | Sends HttpOnly JWT cookies exclusively over HTTPS |
| `COOKIE_SAME_SITE` | `none` | Required for cross-origin HttpOnly cookies between separate Frontend & Backend Render domains |
| `SERVE_CLIENT` | `false` | Disables bundled SPA static serving since Frontend runs separately |
| `AUTO_SEED_ON_EMPTY` | `true` | Automatically seeds 10 INR specialists, patients & demo visits once when DB is empty |
| `JWT_ACCESS_SECRET` | *(Generate random 32+ char string)* | Signs 15-min access JWTs |
| `JWT_REFRESH_SECRET` | *(Generate random 32+ char string)* | Signs 7-day rotating refresh JWTs |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | Refresh token TTL |
| `SLOT_HOLD_TTL_MINUTES` | `5` | Temporary slot hold expiration window |
| `REDIS_URL` | *(Optional)* | Optional Redis URL (leave blank to use built-in in-memory TTL & locks) |

4. Deploy the backend and note its live URL (for example `https://plusehealth-api.onrender.com`). Confirm `https://plusehealth-api.onrender.com/healthz` returns `{"success":true,"data":{"status":"ok",...}}`.

---

### Step 3: Deploy Frontend Static Site (`./client`)
1. Open [Render Dashboard](https://dashboard.render.com/) -> **New +** -> **Static Site**.
2. Connect repository **`ShreyanshJain105/plusehealth`** (`main` branch) and configure:
   - **Name:** `plusehealth` (or your preferred frontend name)
   - **Root Directory:** `client`
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
3. Add **Environment Variable** on the Frontend Static Site:

| Variable | Value | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `https://plusehealth-api.onrender.com/api` | Points Axios API requests, `/healthz` footer monitor & PDF links to your Backend service |

4. Under **Redirects / Rewrites** in the Static Site settings, add a **Rewrite** rule so React Router routes (`/patient`, `/doctor`, `/admin`, `/profile`, `/auth`) work on direct page refresh:
   - **Source:** `/*`
   - **Destination:** `/index.html`
   - **Action:** `Rewrite`
5. Once deployed, verify that **`CLIENT_URL`** on your **Backend Web Service** matches the exact Frontend URL (no trailing slash) and trigger a quick backend restart if you changed `CLIENT_URL`.

---

## Local Environment Setup & Commands

### Prerequisites
- **Node.js:** v20+ (verified on Node `v24.21.0` & npm `12.0.2`)
- **MongoDB:** Running locally on `127.0.0.1:27017` (verified on MongoDB `8.3`)
- **Redis (Optional):** Set `REDIS_URL` in `server/.env` if available; leave blank for built-in in-memory cache & locks.

### Root Commands (Run from repository root)
```powershell
# 1. Install all dependencies
npm run install:all

# 2. Configure local env files from templates if needed
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env

# 3. Seed realistic INR specialists, patients, live video calls & PulsePay txns
npm run seed

# 4. Run Express API (:5000) + Vite SPA (:5173) concurrently
npm run dev

# 5. Production build & unified server start
npm run build
npm start

# 6. Full quality verification
npm run typecheck
npm run lint
npm run test
```

---

## Seeded Data & Demo Credentials

Running `npm run seed` (or first boot with `AUTO_SEED_ON_EMPTY=true`) seeds **1 Admin, 10 Doctors (9 verified, 1 pending, INR pricing), 10 Patients, 10 Appointments (including an active today live-window video consultation + recent completed consultations across Today / Last 7 Days), 5 PulsePay Transactions, 1 Verified Prescription, and Audit Logs**:

| Role | Email | Password | Profile Details |
| --- | --- | --- | --- |
| **Admin** | `admin@pulsehealth.io` | `Admin@1234` | Claire Mercer — Admin Command Center |
| **Doctor (Verified)** | `dr.elena@pulsehealth.io` | `Doctor@1234` | Dr. Elena Vance — Cardiology (`₹1,499`, Mumbai) — Includes Today/7d/Month analytics & live video visit |
| **Doctor (Verified)** | `dr.arjun@pulsehealth.io` | `Doctor@1234` | Dr. Arjun Mehta — Neurology (`₹1,799`, Mumbai) |
| **Doctor (Verified)** | `dr.maya@pulsehealth.io` | `Doctor@1234` | Dr. Maya Patel — Dermatology (`₹999`, Ahmedabad) |
| **Doctor (Verified)** | `dr.marcus@pulsehealth.io` | `Doctor@1234` | Dr. Marcus Thorne — Internal Medicine (`₹799`, New Delhi) |
| **Doctor (Verified)** | `dr.kavya@pulsehealth.io` | `Doctor@1234` | Dr. Kavya Iyer — Orthopedics (`₹1,299`, Bengaluru) |
| **Doctor (Verified)** | `dr.rohan@pulsehealth.io` | `Doctor@1234` | Dr. Rohan Kulkarni — Gastroenterology (`₹1,399`, Pune) |
| **Doctor (Verified)** | `dr.ananya@pulsehealth.io` | `Doctor@1234` | Dr. Ananya Deshmukh — Gynecology (`₹1,199`, Hyderabad) |
| **Doctor (Verified)** | `dr.kabir@pulsehealth.io` | `Doctor@1234` | Dr. Kabir Malhotra — Psychiatry (`₹1,599`, New Delhi) |
| **Doctor (Verified)** | `dr.nisha@pulsehealth.io` | `Doctor@1234` | Dr. Nisha Menon — Ophthalmology (`₹899`, Chennai) |
| **Doctor (Pending)** | `dr.sofia@pulsehealth.io` | `Doctor@1234` | Dr. Sofia Alvarez — Pediatrics (`₹1,099`, Bengaluru, pending admin approval) |
| **Patient 1** | `patient1@pulsehealth.io` | `Patient@1234` | Maya Lin (Allergies: `Penicillin`, `Sulfa Drugs`; live video call + scheduled Meet + Rx history) |
| **Patients 2–10** | `patient2@pulsehealth.io` .. `patient10@pulsehealth.io` | `Patient@1234` | Multi-timezone patient profiles across blood groups and clinical conditions |

---

## Verification & Quality Pipeline

- **Windows Application Control Note:** Native `@rollup/rollup-win32-x64-msvc` binaries are blocked on this host policy (`ERR_DLOPEN_FAILED`), so both [server/package.json](file:///S:/doctor/server/package.json) and [client/package.json](file:///S:/doctor/client/package.json) override `rollup` with `npm:@rollup/wasm-node@4.70.0` (which runs portably on Windows, macOS, and Linux Render containers).
- **Automated Integration Suite ([api.integration.test.ts](file:///S:/doctor/server/tests/api.integration.test.ts)):** Covers health checks, cookie JWT rotation & token reuse revocation, NoSQL sanitization, RBAC boundaries, 10-way concurrent slot-booking race lock (`1 × 201`, `9 × 409`), allergy prescription guard & vector PDF streaming, PulsePay INR methods/refunds/receipt PDFs, time-scoped Meet/Zoom video link generation & expiration auto-removal, and Doctor multi-period analytics with `12%` platform fee deduction.
