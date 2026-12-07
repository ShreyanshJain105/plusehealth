import { z } from 'zod';

const emptyToUndefined = (val: unknown): unknown => {
  if (typeof val === 'string' && val.trim() === '') return undefined;
  if (val === null) return undefined;
  return val;
};

const optionalTrimmedString = (maxLength: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(maxLength).optional());

const optionalNonNegativeNumber = (max?: number) => {
  const base = max !== undefined ? z.coerce.number().min(0).max(max) : z.coerce.number().min(0);
  return z.preprocess(emptyToUndefined, base.optional());
};

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid resource identifier.');

export const dateStrSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD.');

export const timeSlotSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be formatted as HH:mm.');

export const idParamSchema = z.object({
  id: objectIdSchema,
});

export const patientIdParamSchema = z.object({
  patientId: objectIdSchema,
});

// ---------------------------------------------------------------------------
// Auth Schemas
// ---------------------------------------------------------------------------

export const signupSchema = z
  .object({
    email: z.string().trim().email('Please provide a valid email address.').max(160),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long.')
      .max(128, 'Password cannot exceed 128 characters.'),
    firstName: z.string().trim().min(1, 'First name is required.').max(80),
    lastName: z.string().trim().min(1, 'Last name is required.').max(80),
    role: z.enum(['patient', 'doctor']).default('patient'),
    phone: optionalTrimmedString(30),
    timezone: optionalTrimmedString(80),
    doctorDetails: z
      .object({
        specialty: z.string().trim().min(2).max(100),
        licenseNumber: z.string().trim().min(3).max(80),
        qualifications: z.array(z.string().trim().min(1).max(80)).optional(),
        yearsOfExperience: z.coerce.number().int().min(0).max(75),
        consultationFee: z.coerce.number().min(0).max(10000),
        clinicAddress: z.string().trim().min(3).max(300),
        bio: z.string().trim().max(2000).optional(),
        languages: z.array(z.string().trim().min(1).max(60)).optional(),
      })
      .optional(),
    patientDetails: z
      .object({
        dateOfBirth: dateStrSchema.optional(),
        gender: z.enum(['male', 'female', 'non-binary', 'prefer-not-to-say']).optional(),
        bloodGroup: z
          .enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'])
          .optional(),
        allergies: z.array(z.string().trim().min(1).max(100)).optional(),
      })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'doctor' && !data.doctorDetails) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['doctorDetails'],
        message: 'Doctor profile details are required for clinician registration.',
      });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.').max(160),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.').max(160),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(10, 'Reset token is invalid.'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters long.').max(128).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters long.').max(128).optional(),
  })
  .superRefine((val, ctx) => {
    if (!val.newPassword && !val.password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['newPassword'],
        message: 'New password is required.',
      });
    }
  })
  .transform((val) => ({
    token: val.token,
    newPassword: (val.newPassword ?? val.password) as string,
  }));

export const updateAccountProfileSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required.').max(80).optional(),
  lastName: z.string().trim().min(1, 'Last name is required.').max(80).optional(),
  phone: z.union([z.string().trim().max(30), z.literal('')]).optional(),
  timezone: optionalTrimmedString(80),
  avatarUrl: z
    .union([
      z.string().trim().regex(/^preset:[a-z0-9-]+$/i, 'Invalid avatar preset.'),
      z.string().trim().url('Avatar must be a valid URL.').max(500),
      z.literal(''),
    ])
    .optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(128),
  newPassword: z.string().min(8, 'New password must be at least 8 characters long.').max(128),
});

// ---------------------------------------------------------------------------
// Doctor Schemas
// ---------------------------------------------------------------------------

export const listDoctorsQuerySchema = z.object({
  search: optionalTrimmedString(120),
  specialty: optionalTrimmedString(100),
  minFee: optionalNonNegativeNumber(100000),
  maxFee: optionalNonNegativeNumber(100000),
  minRating: optionalNonNegativeNumber(5),
  verifiedOnly: z.preprocess(
    emptyToUndefined,
    z.enum(['true', 'false']).optional().default('true')
  ),
  sortBy: z.preprocess(
    emptyToUndefined,
    z.enum(['rating', 'fee_asc', 'fee_desc', 'experience']).optional().default('rating')
  ),
});

export const doctorSlotsQuerySchema = z.object({
  date: z.preprocess(emptyToUndefined, dateStrSchema.optional()),
});

export const workingShiftSchema = z
  .object({
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    startTime: timeSlotSchema,
    endTime: timeSlotSchema,
    breakStart: z.preprocess(emptyToUndefined, timeSlotSchema.optional()),
    breakEnd: z.preprocess(emptyToUndefined, timeSlotSchema.optional()),
    isAvailable: z.boolean().default(true),
  })
  .superRefine((shift, ctx) => {
    if (shift.isAvailable && shift.startTime >= shift.endTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: 'Shift endTime must be after startTime.',
      });
    }
    if ((shift.breakStart && !shift.breakEnd) || (!shift.breakStart && shift.breakEnd)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['breakStart'],
        message: 'Both breakStart and breakEnd must be provided together.',
      });
    }
    if (shift.breakStart && shift.breakEnd && shift.breakStart >= shift.breakEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['breakEnd'],
        message: 'breakEnd must be after breakStart.',
      });
    }
  });

export const updateDoctorScheduleSchema = z.object({
  timezone: optionalTrimmedString(80),
  slotDurationMinutes: z.coerce.number().int().min(10).max(120).optional(),
  bufferMinutes: z.coerce.number().int().min(0).max(30).optional(),
  workingShifts: z.array(workingShiftSchema).min(1).max(7).optional(),
  blockedDates: z.array(dateStrSchema).max(365).optional(),
});

export const updateDoctorProfileSchema = z.object({
  specialty: z.string().trim().min(2).max(100).optional(),
  subSpecialties: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  qualifications: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  yearsOfExperience: z.coerce.number().int().min(0).max(75).optional(),
  consultationFee: z.coerce.number().min(0).max(10000).optional(),
  bio: z.string().trim().max(2000).optional(),
  languages: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  clinicAddress: z.string().trim().min(3).max(300).optional(),
  phone: optionalTrimmedString(30),
  timezone: optionalTrimmedString(80),
});

// ---------------------------------------------------------------------------
// Patient & Clinical Vitals Schemas
// ---------------------------------------------------------------------------

export const vitalsSchema = z.object({
  bloodPressure: optionalTrimmedString(30),
  heartRateBpm: z.preprocess(emptyToUndefined, z.coerce.number().min(20).max(260).optional()),
  temperatureC: z.preprocess(emptyToUndefined, z.coerce.number().min(30).max(45).optional()),
  weightKg: z.preprocess(emptyToUndefined, z.coerce.number().min(1).max(400).optional()),
  heightCm: z.preprocess(emptyToUndefined, z.coerce.number().min(30).max(260).optional()),
  spo2Percent: z.preprocess(emptyToUndefined, z.coerce.number().min(50).max(100).optional()),
  recordedAt: optionalTrimmedString(60),
});

export const emergencyContactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  relationship: z.string().trim().min(1).max(60),
  phone: z.string().trim().min(3).max(30),
});

export const updatePatientProfileSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  phone: optionalTrimmedString(30),
  timezone: optionalTrimmedString(80),
  dateOfBirth: dateStrSchema.optional(),
  gender: z.enum(['male', 'female', 'non-binary', 'prefer-not-to-say']).optional(),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown']).optional(),
  allergies: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  chronicConditions: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  currentMedications: z.array(z.string().trim().min(1).max(150)).max(50).optional(),
  insuranceProvider: optionalTrimmedString(120),
  insurancePolicyNumber: optionalTrimmedString(80),
  emergencyContact: emergencyContactSchema.optional(),
  latestVitals: vitalsSchema.optional(),
});

// ---------------------------------------------------------------------------
// Appointment Schemas
// ---------------------------------------------------------------------------

export const holdAppointmentSchema = z.object({
  doctorId: objectIdSchema,
  date: dateStrSchema,
  timeSlot: timeSlotSchema,
  patientTimezone: optionalTrimmedString(80),
  visitType: z.enum(['video', 'in-person']).default('video'),
});

export const intakeNotesSchema = z.object({
  chiefComplaint: z.string().trim().min(2, 'Chief complaint is required.').max(500),
  symptoms: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
  duration: optionalTrimmedString(120),
  severity: z.enum(['mild', 'moderate', 'severe']).default('moderate'),
  additionalNotes: optionalTrimmedString(2000),
});

export const bookAppointmentSchema = z.object({
  doctorId: objectIdSchema,
  date: dateStrSchema,
  timeSlot: timeSlotSchema,
  patientTimezone: optionalTrimmedString(80),
  visitType: z.enum(['video', 'in-person']).default('video'),
  intake: intakeNotesSchema,
  holdAppointmentId: z.preprocess(emptyToUndefined, objectIdSchema.optional()),
  paymentIntentId: optionalTrimmedString(80),
});

export const listAppointmentsQuerySchema = z.object({
  status: z.preprocess(
    emptyToUndefined,
    z.enum(['held', 'pending', 'confirmed', 'completed', 'cancelled']).optional()
  ),
  date: z.preprocess(emptyToUndefined, dateStrSchema.optional()),
});

export const appointmentNotesBodySchema = z.object({
  doctorNotes: optionalTrimmedString(3000),
});

export const cancelAppointmentSchema = z.object({
  reason: optionalTrimmedString(500),
});

export const rescheduleAppointmentSchema = z.object({
  newDate: dateStrSchema,
  newTimeSlot: timeSlotSchema,
  patientTimezone: optionalTrimmedString(80),
});

export const submitAppointmentReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: optionalTrimmedString(1000),
});

export const updateMeetingLinkSchema = z
  .object({
    meetingLink: z
      .string()
      .trim()
      .url('Video call link must be a valid URL.')
      .max(600)
      .refine((val) => /^https:\/\//i.test(val), 'Video call link must use HTTPS.')
      .optional(),
    resetToAuto: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.resetToAuto || data.meetingLink), {
    message: 'Provide a valid HTTPS video call link or set resetToAuto=true.',
    path: ['meetingLink'],
  });

// ---------------------------------------------------------------------------
// Prescription Schemas
// ---------------------------------------------------------------------------

export const medicationItemSchema = z.object({
  drugName: z.string().trim().min(1, 'Drug name is required.').max(150),
  genericName: optionalTrimmedString(150),
  strength: z.string().trim().min(1, 'Medication strength is required.').max(80),
  form: z
    .enum(['tablet', 'capsule', 'syrup', 'inhaler', 'injection', 'drops', 'topical'])
    .default('tablet'),
  frequency: z.enum(['QD', 'BID', 'TID', 'QID', 'QHS', 'PRN', '1-0-1', '1-1-1', '1-0-0', '0-0-1']),
  dosesPerDay: z.coerce.number().int().min(1).max(12).optional(),
  doseTimes: z.array(z.string().trim().min(1).max(20)).max(12).optional(),
  durationDays: z.coerce.number().int().min(1).max(365),
  totalQuantity: z.coerce.number().int().min(1).optional(),
  route: z
    .enum(['oral', 'topical', 'inhaled', 'subcutaneous', 'ophthalmic', 'otic'])
    .default('oral'),
  instructions: z.string().trim().max(500).default('Take as directed'),
});

export const createPrescriptionSchema = z.object({
  appointmentId: objectIdSchema,
  diagnosis: z.string().trim().min(2, 'Diagnosis is required.').max(500),
  icd10Code: optionalTrimmedString(20),
  clinicalSummary: optionalTrimmedString(3000),
  vitals: vitalsSchema.optional(),
  medications: z.array(medicationItemSchema).min(1, 'At least one medication is required.').max(25),
  labTestsRecommended: z.array(z.string().trim().min(1).max(150)).max(30).default([]),
  followUpDate: z.preprocess(emptyToUndefined, dateStrSchema.optional()),
  allergyAcknowledged: z.boolean().optional(),
});

export const listPrescriptionsQuerySchema = z.object({
  patientId: z.preprocess(emptyToUndefined, objectIdSchema.optional()),
});

export const prescriptionPdfQuerySchema = z.object({
  inline: z.preprocess(emptyToUndefined, z.enum(['true', 'false']).optional()),
});

// ---------------------------------------------------------------------------
// Admin Schemas
// ---------------------------------------------------------------------------

export const adminDoctorsQuerySchema = z.object({
  status: z.preprocess(emptyToUndefined, z.enum(['pending', 'verified', 'rejected']).optional()),
});

export const verifyDoctorSchema = z
  .object({
    status: z.enum(['pending', 'verified', 'rejected']),
    notes: optionalTrimmedString(1000),
    verificationNotes: optionalTrimmedString(1000),
  })
  .transform((val) => ({
    status: val.status,
    notes: val.notes ?? val.verificationNotes,
  }));

export const auditLogsQuerySchema = z.object({
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(250).optional().default(50)),
  action: optionalTrimmedString(120),
  outcome: z.preprocess(emptyToUndefined, z.enum(['success', 'failure', 'blocked']).optional()),
});

export type ListDoctorsQuery = z.infer<typeof listDoctorsQuerySchema>;
export type UpdateDoctorScheduleBody = z.infer<typeof updateDoctorScheduleSchema>;
export type UpdateDoctorProfileBody = z.infer<typeof updateDoctorProfileSchema>;
export type UpdatePatientProfileBody = z.infer<typeof updatePatientProfileSchema>;
export type HoldAppointmentBody = z.infer<typeof holdAppointmentSchema>;
export type BookAppointmentBody = z.infer<typeof bookAppointmentSchema>;
export type ListAppointmentsQuery = z.infer<typeof listAppointmentsQuerySchema>;
export type CreatePrescriptionBody = z.infer<typeof createPrescriptionSchema>;
export type VerifyDoctorBody = z.infer<typeof verifyDoctorSchema>;
export type AuditLogsQuery = z.infer<typeof auditLogsQuerySchema>;

// ---------------------------------------------------------------------------
// PulsePay Payment Gateway Schemas
// ---------------------------------------------------------------------------

export const paymentIntentParamSchema = z.object({
  intentId: z.string().trim().min(8).max(80),
});

export const createPaymentIntentSchema = z.object({
  doctorId: objectIdSchema,
  idempotencyKey: optionalTrimmedString(120),
});

export const confirmPaymentIntentSchema = z.object({
  clientSecret: z.string().trim().min(10).max(120),
  paymentMethodType: z.enum(['upi_qr', 'upi_id', 'card', 'netbanking', 'wallet']),
  upiId: optionalTrimmedString(100),
  card: z
    .object({
      cardNumber: z.string().trim().min(12).max(24),
      expMonth: z.string().trim().min(1).max(2),
      expYear: z.string().trim().min(2).max(4),
      cvv: z.string().trim().min(3).max(4),
      cardholderName: z.string().trim().min(2).max(120),
    })
    .optional(),
  netbanking: z
    .object({
      bankCode: z.string().trim().min(2).max(20),
    })
    .optional(),
  wallet: z
    .object({
      walletProvider: z.string().trim().min(2).max(60),
    })
    .optional(),
  simulateOutcome: z.enum(['succeed', 'fail']).optional(),
});
