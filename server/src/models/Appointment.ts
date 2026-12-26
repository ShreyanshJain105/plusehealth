import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import type {
  AppointmentPaymentStatus,
  AppointmentReview,
  AppointmentStatus,
  MeetingProvider,
  PatientIntakeNotes,
  PaymentMethodType,
  UserRole,
} from '../types/contracts.js';

export interface IAppointment extends Document {
  appointmentCode: string;
  patientId: Types.ObjectId;
  doctorId: Types.ObjectId;
  date: string; // YYYY-MM-DD in doctor clinic timezone
  timeSlot: string; // HH:mm in doctor clinic timezone
  endTime: string;
  doctorTimezone: string;
  patientTimezone: string;
  scheduledStartUtc: Date;
  scheduledEndUtc: Date;
  visitType: 'video' | 'in-person';
  status: AppointmentStatus;
  holdExpiresAt?: Date;
  consultationFee: number;
  paymentIntentId?: string;
  paymentStatus: AppointmentPaymentStatus;
  paymentMethodType?: PaymentMethodType;
  transactionReference?: string;
  meetingProvider?: MeetingProvider;
  meetingRoomCode?: string;
  meetingLink?: string;
  meetingActiveFrom?: Date;
  meetingExpiresAt?: Date;
  meetingRemovedAt?: Date;
  intake: PatientIntakeNotes;
  cancellationReason?: string;
  cancelledBy?: UserRole;
  doctorNotes?: string;
  prescriptionId?: Types.ObjectId;
  review?: AppointmentReview;
  createdAt: Date;
  updatedAt: Date;
}

const intakeSchema = new Schema<PatientIntakeNotes>(
  {
    chiefComplaint: { type: String, required: true, trim: true, maxlength: 500 },
    symptoms: { type: [String], default: [] },
    duration: { type: String, trim: true, maxlength: 120 },
    severity: { type: String, enum: ['mild', 'moderate', 'severe'], default: 'moderate' },
    additionalNotes: { type: String, trim: true, maxlength: 2000 },
  },
  { _id: false }
);

const appointmentSchema = new Schema<IAppointment>(
  {
    appointmentCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    patientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: 'DoctorProfile',
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    timeSlot: {
      type: String,
      required: true,
      match: /^\d{2}:\d{2}$/,
    },
    endTime: {
      type: String,
      required: true,
      match: /^\d{2}:\d{2}$/,
    },
    doctorTimezone: {
      type: String,
      required: true,
      default: 'America/New_York',
    },
    patientTimezone: {
      type: String,
      required: true,
      default: 'UTC',
    },
    scheduledStartUtc: {
      type: Date,
      required: true,
      index: true,
    },
    scheduledEndUtc: {
      type: Date,
      required: true,
    },
    visitType: {
      type: String,
      enum: ['video', 'in-person'],
      default: 'video',
      required: true,
    },
    status: {
      type: String,
      enum: ['held', 'pending', 'confirmed', 'completed', 'cancelled'],
      default: 'pending',
      required: true,
      index: true,
    },
    holdExpiresAt: {
      type: Date,
    },
    consultationFee: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentIntentId: {
      type: String,
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'paid', 'refunded'],
      default: 'unpaid',
      index: true,
    },
    paymentMethodType: {
      type: String,
      enum: ['upi_qr', 'upi_id', 'card', 'netbanking', 'wallet'],
    },
    transactionReference: {
      type: String,
    },
    meetingProvider: {
      type: String,
      enum: ['jitsi', 'meet', 'zoom', 'custom'],
    },
    meetingRoomCode: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    meetingLink: {
      type: String,
      trim: true,
      maxlength: 600,
    },
    meetingActiveFrom: {
      type: Date,
    },
    meetingExpiresAt: {
      type: Date,
      index: true,
    },
    meetingRemovedAt: {
      type: Date,
    },
    intake: {
      type: intakeSchema,
      required: true,
    },
    cancellationReason: {
      type: String,
      maxlength: 500,
    },
    cancelledBy: {
      type: String,
      enum: ['patient', 'doctor', 'admin'],
    },
    doctorNotes: {
      type: String,
      maxlength: 3000,
    },
    prescriptionId: {
      type: Schema.Types.ObjectId,
      ref: 'Prescription',
    },
    review: {
      type: {
        rating: { type: Number, required: true, min: 1, max: 5 },
        comment: { type: String, trim: true, maxlength: 1000 },
        submittedAt: { type: String, required: true },
      },
      _id: false,
    },
  },
  { timestamps: true }
);

// Zero race-condition compound unique partial constraint:
// Guarantees only one non-cancelled appointment ('held' | 'pending' | 'confirmed' | 'completed')
// can occupy (doctorId, date, timeSlot) at the WiredTiger storage engine level.
// Note: MongoDB 8.x disallows $ne in partialFilterExpression, so explicit $in over active statuses
// provides identical exclusion of 'cancelled' appointments.
appointmentSchema.index(
  { doctorId: 1, date: 1, timeSlot: 1 },
  {
    unique: true,
    name: 'uniq_active_doctor_slot',
    partialFilterExpression: {
      status: { $in: ['held', 'pending', 'confirmed', 'completed'] },
    },
  }
);

appointmentSchema.index({ patientId: 1, scheduledStartUtc: -1 });
appointmentSchema.index({ doctorId: 1, date: 1, status: 1 });
appointmentSchema.index({ doctorId: 1, status: 1, scheduledStartUtc: -1 });
appointmentSchema.index({ status: 1, holdExpiresAt: 1 });
appointmentSchema.index({ status: 1, scheduledEndUtc: 1 });

export const Appointment: Model<IAppointment> = mongoose.model<IAppointment>(
  'Appointment',
  appointmentSchema
);
