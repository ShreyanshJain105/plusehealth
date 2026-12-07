import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import type { VerificationStatus, WorkingShift } from '../types/contracts.js';

export interface IDoctorProfile extends Document {
  userId: Types.ObjectId;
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
  verifiedAt?: Date;
  verifiedBy?: Types.ObjectId;
  verificationNotes?: string;
  workingShifts: WorkingShift[];
  blockedDates: string[];
  createdAt: Date;
  updatedAt: Date;
}

const workingShiftSchema = new Schema<WorkingShift>(
  {
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
    startTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    endTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    breakStart: { type: String, match: /^\d{2}:\d{2}$/ },
    breakEnd: { type: String, match: /^\d{2}:\d{2}$/ },
    isAvailable: { type: Boolean, default: true },
  },
  { _id: false }
);

const doctorProfileSchema = new Schema<IDoctorProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    specialty: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    subSpecialties: {
      type: [String],
      default: [],
    },
    licenseNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    qualifications: {
      type: [String],
      default: [],
    },
    yearsOfExperience: {
      type: Number,
      required: true,
      min: 0,
      max: 75,
    },
    consultationFee: {
      type: Number,
      required: true,
      min: 0,
      index: true,
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      maxlength: 3,
    },
    bio: {
      type: String,
      default: '',
      maxlength: 2000,
    },
    languages: {
      type: [String],
      default: ['English'],
    },
    clinicAddress: {
      type: String,
      required: true,
      trim: true,
    },
    timezone: {
      type: String,
      required: true,
      default: 'America/New_York',
    },
    slotDurationMinutes: {
      type: Number,
      default: 30,
      min: 10,
      max: 120,
    },
    bufferMinutes: {
      type: Number,
      default: 5,
      min: 0,
      max: 30,
    },
    rating: {
      type: Number,
      default: 4.8,
      min: 0,
      max: 5,
      index: true,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
      index: true,
    },
    verifiedAt: {
      type: Date,
    },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    verificationNotes: {
      type: String,
      maxlength: 1000,
    },
    workingShifts: {
      type: [workingShiftSchema],
      default: [],
    },
    blockedDates: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

doctorProfileSchema.index({ verificationStatus: 1, specialty: 1, rating: -1 });

export const DoctorProfile: Model<IDoctorProfile> = mongoose.model<IDoctorProfile>(
  'DoctorProfile',
  doctorProfileSchema
);
