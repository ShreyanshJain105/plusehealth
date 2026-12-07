import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import type { EmergencyContact, PatientVitalsSummary } from '../types/contracts.js';

export interface IPatientProfile extends Document {
  userId: Types.ObjectId;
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
  createdAt: Date;
  updatedAt: Date;
}

const emergencyContactSchema = new Schema<EmergencyContact>(
  {
    name: { type: String, required: true, trim: true },
    relationship: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const vitalsSchema = new Schema<PatientVitalsSummary>(
  {
    bloodPressure: { type: String, trim: true },
    heartRateBpm: { type: Number, min: 20, max: 260 },
    temperatureC: { type: Number, min: 30, max: 45 },
    weightKg: { type: Number, min: 1, max: 400 },
    heightCm: { type: Number, min: 30, max: 260 },
    spo2Percent: { type: Number, min: 50, max: 100 },
    recordedAt: { type: String },
  },
  { _id: false }
);

const patientProfileSchema = new Schema<IPatientProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    dateOfBirth: {
      type: String,
      required: true,
      default: '1990-01-01',
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'non-binary', 'prefer-not-to-say'],
      default: 'prefer-not-to-say',
    },
    bloodGroup: {
      type: String,
      enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'],
      default: 'Unknown',
    },
    allergies: {
      type: [String],
      default: [],
    },
    chronicConditions: {
      type: [String],
      default: [],
    },
    currentMedications: {
      type: [String],
      default: [],
    },
    insuranceProvider: {
      type: String,
      trim: true,
    },
    insurancePolicyNumber: {
      type: String,
      trim: true,
    },
    emergencyContact: {
      type: emergencyContactSchema,
    },
    latestVitals: {
      type: vitalsSchema,
    },
  },
  { timestamps: true }
);

export const PatientProfile: Model<IPatientProfile> = mongoose.model<IPatientProfile>(
  'PatientProfile',
  patientProfileSchema
);
