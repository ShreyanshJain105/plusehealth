import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import type { MedicalRecordType, PatientVitalsSummary } from '../types/contracts.js';

export interface IMedicalRecord extends Document {
  patientId: Types.ObjectId;
  doctorId?: Types.ObjectId;
  doctorName?: string;
  doctorSpecialty?: string;
  appointmentId?: Types.ObjectId;
  prescriptionId?: Types.ObjectId;
  recordType: MedicalRecordType;
  title: string;
  summary: string;
  diagnosis?: string;
  vitals?: PatientVitalsSummary;
  attachments: Array<{ label: string; url: string; mimeType: string }>;
  recordedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const attachmentSchema = new Schema(
  {
    label: { type: String, required: true },
    url: { type: String, required: true },
    mimeType: { type: String, required: true },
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

const medicalRecordSchema = new Schema<IMedicalRecord>(
  {
    patientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: 'DoctorProfile',
    },
    doctorName: {
      type: String,
      trim: true,
    },
    doctorSpecialty: {
      type: String,
      trim: true,
    },
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Appointment',
      index: true,
    },
    prescriptionId: {
      type: Schema.Types.ObjectId,
      ref: 'Prescription',
      index: true,
    },
    recordType: {
      type: String,
      enum: ['consultation', 'prescription', 'lab_report', 'vitals', 'allergy_update', 'clinical_note'],
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    diagnosis: {
      type: String,
      trim: true,
    },
    vitals: {
      type: vitalsSchema,
    },
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
    recordedAt: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
  },
  { timestamps: true }
);

medicalRecordSchema.index({ patientId: 1, recordedAt: -1 });

export const MedicalRecord: Model<IMedicalRecord> = mongoose.model<IMedicalRecord>(
  'MedicalRecord',
  medicalRecordSchema
);
