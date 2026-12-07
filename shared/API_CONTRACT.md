# PulseHealth Care Platform — Frozen API Contract

All API responses wrap payloads in:
- Success: `{ success: true, message?: string, data: T, meta?: Record<string, unknown> }`
- Error: `{ success: false, error: { code: string, message: string, details?: unknown } }`

Authentication uses HttpOnly cookies (`accessToken`, `refreshToken`) with `withCredentials: true`.

## Endpoints

### Health
- `GET /healthz` -> `{ status: 'ok', uptimeSeconds, timestamp, database, cache }`

### Auth (`/api/auth`)
- `POST /api/auth/signup` -> `{ user, doctorProfile?, patientProfile? }`
- `POST /api/auth/login` -> `{ user, doctorProfile?, patientProfile? }`
- `POST /api/auth/refresh` -> `{ user, doctorProfile?, patientProfile? }`
- `POST /api/auth/logout` -> `{ loggedOut: true }`
- `POST /api/auth/forgot-password` -> `{ requested: true, resetTokenPreview? }`
- `POST /api/auth/reset-password` -> `{ reset: true }`
- `GET /api/auth/me` (auth) -> `{ user, doctorProfile?, patientProfile? }`
- `PATCH /api/auth/profile` (auth) -> `{ user, doctorProfile?, patientProfile? }`
- `PATCH /api/auth/change-password` (auth) -> `{ changed: true }` (rotates current session cookies & revokes other sessions)
- `GET /api/auth/sessions` (auth) -> `SessionInfoDTO[]`
- `POST /api/auth/logout-all` (auth) -> `{ revokedCount: number }`

### Doctors (`/api/doctors`)
- `GET /api/doctors` -> `DoctorProfileDTO[]` with `meta: { specialties: string[], total: number }`
  - Query params: `search`, `specialty`, `minFee`, `maxFee`, `minRating`, `verifiedOnly` (default `'true'`), `sortBy` (`'rating' | 'fee_asc' | 'fee_desc' | 'experience'`)
- `GET /api/doctors/:id` -> `DoctorProfileDTO`
- `GET /api/doctors/:id/slots?date=YYYY-MM-DD` -> `DoctorScheduleDayDTO`
- `PUT /api/doctors/me/schedule` (doctor) -> `DoctorProfileDTO`
- `PATCH /api/doctors/me/profile` (doctor) -> `DoctorProfileDTO`

### Patients (`/api/patients`)
- `GET /api/patients/me` (patient) -> `PatientProfileDTO`
- `PUT /api/patients/me` (patient) -> `PatientProfileDTO`
- `GET /api/patients/:patientId/records` (patient|doctor|admin) -> `{ profile: PatientProfileDTO | null, records: MedicalRecordDTO[], prescriptions: PrescriptionDTO[] }`

### Appointments (`/api/appointments`)
- `POST /api/appointments/hold` (patient) -> `AppointmentDTO`
- `POST /api/appointments` (patient) -> `AppointmentDTO`
- `GET /api/appointments` (auth) -> `AppointmentDTO[]` (query `status?`, `date?`)
- `GET /api/appointments/:id` (auth) -> `AppointmentDTO`
- `PATCH /api/appointments/:id/approve` (doctor|admin) -> `AppointmentDTO`
- `PATCH /api/appointments/:id/complete` (doctor|admin) -> `AppointmentDTO`
- `PATCH /api/appointments/:id/cancel` (auth) -> `AppointmentDTO`
- `PATCH /api/appointments/:id/reschedule` (auth) -> `AppointmentDTO`
- `POST /api/appointments/:id/review` (patient) -> `AppointmentDTO` (completed visit rating 1..5 & comment)

### Prescriptions (`/api/prescriptions`)
- `POST /api/prescriptions` (doctor|admin) -> `PrescriptionDTO`
- `GET /api/prescriptions` (auth) -> `PrescriptionDTO[]`
- `GET /api/prescriptions/:id` (auth) -> `PrescriptionDTO`
- `GET /api/prescriptions/:id/pdf` (auth) -> `application/pdf` stream (`?inline=true` optional)

### Admin (`/api/admin`)
- `GET /api/admin/metrics` (admin) -> `AdminMetricsDTO`
- `GET /api/admin/doctors` (admin) -> `DoctorProfileDTO[]` (query `status?`)
- `PATCH /api/admin/doctors/:id/verify` (admin) -> `DoctorProfileDTO`
- `GET /api/admin/audit-logs` (admin) -> `AuditLogDTO[]` (query `limit?`, `action?`, `outcome?`)

### PulsePay Gateway (`/api/payments`)
- `POST /api/payments/intents` (patient) -> `PaymentIntentDTO` (INR amount, clientSecret, UPI QR URI)
- `POST /api/payments/intents/:intentId/confirm` (patient) -> `PaymentIntentDTO` (supports `upi_qr`, `upi_id`, `card`, `netbanking`, `wallet`)
- `GET /api/payments` (auth) -> `PaymentIntentDTO[]`
- `GET /api/payments/:intentId` (auth) -> `PaymentIntentDTO`
- `GET /api/payments/:intentId/receipt/pdf` (auth) -> `application/pdf` vector invoice (`?inline=true` optional)
