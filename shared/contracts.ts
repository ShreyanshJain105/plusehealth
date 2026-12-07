export type UserRole = 'patient' | 'doctor' | 'admin';

export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export type AppointmentStatus =
  | 'held'
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled';

export type SlotAvailabilityState =
  | 'available'
  | 'fast-filling'
  | 'held'
  | 'booked'
  | 'break'
  | 'past';

export type MedicationFrequency =
  | 'QD'
  | 'BID'
  | 'TID'
  | 'QID'
  | 'QHS'
  | 'PRN'
  | '1-0-1'
  | '1-1-1'
  | '1-0-0'
  | '0-0-1';

export interface UserDTO {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  role: UserRole;
  phone?: string;
  avatarUrl?: string;
  timezone: string;
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkingShift {
  dayOfWeek: number; // 0 (Sun) - 6 (Sat)
  startTime: string; // "HH:mm"
  endTime: string;   // "HH:mm"
  breakStart?: string; // "HH:mm"
  breakEnd?: string;   // "HH:mm"
  isAvailable: boolean;
}

export interface DoctorProfileDTO {
  id: string;
  userId: string;
  user?: Pick<UserDTO, 'id' | 'email' | 'firstName' | 'lastName' | 'fullName' | 'avatarUrl' | 'phone'>;
  specialty: string;
  subSpecialties: string[];
  licenseNumber: string;
  qualifications: string[];
  yearsOfExperience: number;
  consultationFee: number;
  currency: string;
  bio: string;
  languages: string[];
  clinicAddress: string;
  timezone: string;
  slotDurationMinutes: number;
  bufferMinutes: number;
  rating: number;
  reviewCount: number;
  verificationStatus: VerificationStatus;
  verifiedAt?: string;
  verificationNotes?: string;
  workingShifts: WorkingShift[];
  blockedDates: string[];
  nextAvailableSlot?: {
    date: string;
    timeSlot: string;
    isoStartUtc: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
}

export interface PatientVitalsSummary {
  bloodPressure?: string;
  heartRateBpm?: number;
  temperatureC?: number;
  weightKg?: number;
  heightCm?: number;
  spo2Percent?: number;
  recordedAt?: string;
}

export interface PatientProfileDTO {
  id: string;
  userId: string;
  user?: Pick<UserDTO, 'id' | 'email' | 'firstName' | 'lastName' | 'fullName' | 'avatarUrl' | 'phone' | 'timezone'>;
  dateOfBirth: string;
  gender: 'male' | 'female' | 'non-binary' | 'prefer-not-to-say';
  bloodGroup: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown';
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  emergencyContact?: EmergencyContact;
  latestVitals?: PatientVitalsSummary;
  createdAt: string;
  updatedAt: string;
}

export interface TimeSlotDTO {
  timeSlot: string; // Canonical clinic "HH:mm"
  endTime: string;  // Canonical clinic "HH:mm"
  isoStartUtc: string;
  isoEndUtc: string;
  status: SlotAvailabilityState;
  remainingInDayWindow?: number;
  heldByCurrentUser?: boolean;
  holdExpiresAt?: string;
}

export interface DoctorScheduleDayDTO {
  doctorId: string;
  date: string; // YYYY-MM-DD in doctor's clinic timezone
  doctorTimezone: string;
  slots: TimeSlotDTO[];
  summary: {
    totalSlots: number;
    availableCount: number;
    fastFilling: boolean;
  };
}

export interface PatientIntakeNotes {
  chiefComplaint: string;
  symptoms: string[];
  duration?: string;
  severity?: 'mild' | 'moderate' | 'severe';
  additionalNotes?: string;
}

export interface AppointmentReview {
  rating: number;
  comment?: string;
  submittedAt: string;
}

export interface SessionInfoDTO {
  id: string;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export type PaymentMethodType =
  | 'upi_qr'
  | 'upi_id'
  | 'card'
  | 'netbanking'
  | 'wallet';

export type PaymentIntentStatus =
  | 'requires_payment_method'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'refunded';

export type AppointmentPaymentStatus = 'unpaid' | 'paid' | 'refunded';

export type MeetingProvider = 'jitsi' | 'meet' | 'zoom' | 'custom';

export type VideoCallWindowStatus = 'scheduled' | 'live' | 'removed';

export interface AppointmentVideoCallDTO {
  provider: MeetingProvider;
  providerLabel: string;
  roomCode: string;
  joinUrl?: string;
  activeFrom: string;
  expiresAt: string;
  status: VideoCallWindowStatus;
  removedAt?: string;
}

export interface PaymentGatewayEvent {
  eventId: string;
  type:
    | 'payment_intent.created'
    | 'payment_intent.processing'
    | 'payment_intent.succeeded'
    | 'payment_intent.failed'
    | 'charge.refunded';
  signature: string;
  createdAt: string;
}

export interface PaymentMethodSummary {
  qrPayload?: string;
  qrReference?: string;
  upiHandle?: string;
  vpa?: string;
  brand?: string;
  last4?: string;
  expMonth?: string;
  expYear?: string;
  cardholderName?: string;
  bankCode?: string;
  bankName?: string;
  walletProvider?: string;
}

export interface PaymentIntentDTO {
  id: string;
  intentId: string;
  clientSecret: string;
  patientId: string;
  doctorId: string;
  appointmentId?: string;
  patientName?: string;
  doctorName?: string;
  doctorSpecialty?: string;
  amount: number;
  currency: string;
  status: PaymentIntentStatus;
  paymentMethodType?: PaymentMethodType;
  paymentMethodDetails?: PaymentMethodSummary;
  transactionReference?: string;
  receiptNumber?: string;
  failureReason?: string;
  paidAt?: string;
  refundedAt?: string;
  refundAmount?: number;
  refundReference?: string;
  platformFeeRate?: number;
  platformFeeAmount?: number;
  doctorNetAmount?: number;
  receiptPdfUrl: string;
  webhookEvents: PaymentGatewayEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentDTO {
  id: string;
  appointmentCode: string;
  patientId: string;
  doctorId: string;
  patient?: Pick<UserDTO, 'id' | 'firstName' | 'lastName' | 'fullName' | 'email' | 'phone' | 'avatarUrl'>;
  patientProfile?: Pick<PatientProfileDTO, 'id' | 'dateOfBirth' | 'gender' | 'bloodGroup' | 'allergies' | 'chronicConditions' | 'latestVitals'>;
  doctor?: DoctorProfileDTO;
  date: string; // YYYY-MM-DD in doctor timezone
  timeSlot: string; // HH:mm in doctor timezone
  endTime: string;
  doctorTimezone: string;
  patientTimezone: string;
  scheduledStartUtc: string;
  scheduledEndUtc: string;
  visitType: 'video' | 'in-person';
  status: AppointmentStatus;
  holdExpiresAt?: string;
  consultationFee: number;
  paymentIntentId?: string;
  paymentStatus: AppointmentPaymentStatus;
  paymentMethodType?: PaymentMethodType;
  transactionReference?: string;
  videoCall?: AppointmentVideoCallDTO;
  intake: PatientIntakeNotes;
  cancellationReason?: string;
  cancelledBy?: UserRole;
  doctorNotes?: string;
  prescriptionId?: string;
  review?: AppointmentReview;
  createdAt: string;
  updatedAt: string;
}

export interface MedicationScheduleItem {
  drugName: string;
  genericName?: string;
  strength: string; // e.g., "500mg"
  form: 'tablet' | 'capsule' | 'syrup' | 'inhaler' | 'injection' | 'drops' | 'topical';
  frequency: MedicationFrequency;
  dosesPerDay: number;
  doseTimes: string[]; // e.g., ["08:00", "20:00"]
  durationDays: number;
  totalQuantity: number;
  route: 'oral' | 'topical' | 'inhaled' | 'subcutaneous' | 'ophthalmic' | 'otic';
  instructions: string; // e.g., "Take after meals"
}

export interface PrescriptionDTO {
  id: string;
  prescriptionNumber: string;
  verificationHash: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  patient?: Pick<UserDTO, 'id' | 'fullName' | 'email'> & { dateOfBirth?: string; gender?: string; bloodGroup?: string };
  doctor?: Pick<DoctorProfileDTO, 'id' | 'specialty' | 'licenseNumber' | 'qualifications' | 'clinicAddress'> & { fullName: string };
  diagnosis: string;
  icd10Code?: string;
  clinicalSummary?: string;
  vitals?: PatientVitalsSummary;
  medications: MedicationScheduleItem[];
  labTestsRecommended: string[];
  followUpDate?: string;
  allergyAcknowledged: boolean;
  issuedAt: string;
  pdfUrl: string;
  createdAt: string;
  updatedAt: string;
}

export type MedicalRecordType =
  | 'consultation'
  | 'prescription'
  | 'lab_report'
  | 'vitals'
  | 'allergy_update'
  | 'clinical_note';

export interface MedicalRecordDTO {
  id: string;
  patientId: string;
  doctorId?: string;
  doctorName?: string;
  doctorSpecialty?: string;
  appointmentId?: string;
  prescriptionId?: string;
  recordType: MedicalRecordType;
  title: string;
  summary: string;
  diagnosis?: string;
  vitals?: PatientVitalsSummary;
  attachments?: Array<{ label: string; url: string; mimeType: string }>;
  recordedAt: string;
  createdAt: string;
}

export interface AuditLogDTO {
  id: string;
  actorId?: string;
  actorRole: UserRole | 'system' | 'anonymous';
  actorEmail?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  outcome: 'success' | 'failure' | 'blocked';
  ipAddress?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AdminMetricsDTO {
  totalUsers: number;
  totalPatients: number;
  totalDoctors: number;
  verifiedDoctors: number;
  pendingDoctors: number;
  appointmentsByStatus: Record<AppointmentStatus, number>;
  totalPrescriptions: number;
  todayAppointments: number;
  revenueProjected: number;
  recentAuditFailures: number;
}

export interface DoctorAnalyticsWindowDTO {
  totalBookings: number;
  completedCount: number;
  confirmedCount: number;
  pendingCount: number;
  cancelledCount: number;
  paidBookingsCount: number;
  grossEarnings: number;
  platformFeeDeducted: number;
  netEarnings: number;
  refundedAmount: number;
}

export interface DoctorAnalyticsDailyPointDTO {
  date: string;
  label: string;
  totalBookings: number;
  completedCount: number;
  grossEarnings: number;
  platformFeeDeducted: number;
  netEarnings: number;
}

export interface DoctorPayoutLedgerEntryDTO {
  appointmentId: string;
  appointmentCode: string;
  date: string;
  timeSlot: string;
  scheduledStartUtc: string;
  patientName: string;
  visitType: 'video' | 'in-person';
  appointmentStatus: AppointmentStatus;
  paymentStatus: AppointmentPaymentStatus;
  paymentMethodType?: PaymentMethodType;
  paymentIntentId?: string;
  receiptPdfUrl?: string;
  grossAmount: number;
  platformFeeRate: number;
  platformFeeDeducted: number;
  netEarnings: number;
}

export interface DoctorAnalyticsDTO {
  doctorId: string;
  clinicTimezone: string;
  currency: string;
  platformFeeRate: number;
  today: DoctorAnalyticsWindowDTO;
  last7Days: DoctorAnalyticsWindowDTO;
  thisMonth: DoctorAnalyticsWindowDTO;
  allTime: DoctorAnalyticsWindowDTO;
  completionRatePercent: number;
  averageConsultationFee: number;
  dailyTrend: DoctorAnalyticsDailyPointDTO[];
  recentLedger: DoctorPayoutLedgerEntryDTO[];
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
