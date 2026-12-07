import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import type { MedicationScheduleItem, PatientVitalsSummary } from '../types/contracts.js';

export interface IPrescription extends Document {
  prescriptionNumber: string;
  verificationHash: string;
  appointmentId: Types.ObjectId;
  patientId: Types.ObjectId;
  doctorId: Types.ObjectId;
  diagnosis: string;
  icd10Code?: string;
  clinicalSummary?: string;
  vitals?: PatientVitalsSummary;
  medications: MedicationScheduleItem[];
  labTestsRecommended: string[];
  followUpDate?: string;
  allergyAcknowledged: boolean;
  issuedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const medicationItemSchema = new Schema<MedicationScheduleItem>(
  {
    drugName: { type: String, required: true, trim: true },
    genericName: { type: String, trim: true },
    strength: { type: String, required: true, trim: true },
    form: {
      type: String,
      enum: ['tablet', 'capsule', 'syrup', 'inhaler', 'injection', 'drops', 'topical'],
      default: 'tablet',
    },
    frequency: {
      type: String,
      enum: ['QD', 'BID', 'TID', 'QID', 'QHS', 'PRN', '1-0-1', '1-1-1', '1-0-0', '0-0-1'],
      required: true,
    },
    dosesPerDay: { type: Number, required: true, min: 1, max: 12 },
    doseTimes: { type: [String], default: [] },
    durationDays: { type: Number, required: true, min: 1, max: 365 },
    totalQuantity: { type: Number, required: true, min: 1 },
    route: {
      type: String,
      enum: ['oral', 'topical', 'inhaled', 'subcutaneous', 'ophthalmic', 'otic'],
      default: 'oral',
    },
    instructions: { type: String, default: 'Take as directed', trim: true },
  },
  { _id: false }
);

const vitalsSchema = new Schema<PatientVitalsSummary>(
  {
    bloodPressure: { type: String, trim: true },
    heartRateBpm: { type: Number },
    temperatureC: { type: Number },
    weightKg: { type: Number },
    heightCm: { type: Number },
    spo2Percent: { type: Number },
    recordedAt: { type: String },
  },
  { _id: false }
);

const prescriptionSchema = new Schema<IPrescription>(
  {
    prescriptionNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    verificationHash: {
      type: String,
      required: true,
      index: true,
    },
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Appointment',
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
    diagnosis: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    icd10Code: {
      type: String,
      trim: true,
      maxlength: 20,
    },
    clinicalSummary: {
      type: String,
      trim: true,
      maxlength: 3000,
    },
    vitals: {
      type: vitalsSchema,
    },
    medications: {
      type: [medicationItemSchema],
      required: true,
      validate: {
        validator: (arr: MedicationScheduleItem[]) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one medication entry is required.',
      },
    },
    labTestsRecommended: {
      type: [String],
      default: [],
    },
    followUpDate: {
      type: String,
    },
    allergyAcknowledged: {
      type: Boolean,
      default: true,
    },
    issuedAt: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
  },
  { timestamps: true }
);

prescriptionSchema.index({ patientId: 1, issuedAt: -1 });
prescriptionSchema.index({ doctorId: 1, issuedAt: -1 });

export const Prescription: Model<IPrescription> = mongoose.model<IPrescription>(
  'Prescription',
  prescriptionSchema
);
