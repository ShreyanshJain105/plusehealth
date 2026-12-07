import type { IDoctorProfile, IPatientProfile, IUser } from '../models/index.js';
import type { DoctorProfileDTO, PatientProfileDTO } from '../types/contracts.js';

type LeanUser = Pick<
  IUser,
  '_id' | 'email' | 'firstName' | 'lastName' | 'avatarUrl' | 'phone' | 'timezone'
>;

type LeanDoctorProfile = Pick<
  IDoctorProfile,
  | '_id'
  | 'userId'
  | 'specialty'
  | 'subSpecialties'
  | 'licenseNumber'
  | 'qualifications'
  | 'yearsOfExperience'
  | 'consultationFee'
  | 'currency'
  | 'bio'
  | 'languages'
  | 'clinicAddress'
  | 'timezone'
  | 'slotDurationMinutes'
  | 'bufferMinutes'
  | 'rating'
  | 'reviewCount'
  | 'verificationStatus'
  | 'verifiedAt'
  | 'verificationNotes'
  | 'workingShifts'
  | 'blockedDates'
  | 'createdAt'
  | 'updatedAt'
>;

type LeanPatientProfile = Pick<
  IPatientProfile,
  | '_id'
  | 'userId'
  | 'dateOfBirth'
  | 'gender'
  | 'bloodGroup'
  | 'allergies'
  | 'chronicConditions'
  | 'currentMedications'
  | 'insuranceProvider'
  | 'insurancePolicyNumber'
  | 'emergencyContact'
  | 'latestVitals'
  | 'createdAt'
  | 'updatedAt'
>;

/**
 * Serializes a DoctorProfile document + optional User + optional nextAvailableSlot into DoctorProfileDTO.
 */
export function serializeDoctorProfile(
  doc: LeanDoctorProfile,
  user?: LeanUser | null,
  nextAvailableSlot?: { date: string; timeSlot: string; isoStartUtc: string } | null
): DoctorProfileDTO {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    user: user
      ? {
          id: user._id.toString(),
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          fullName: `${user.firstName} ${user.lastName}`.trim(),
          avatarUrl: user.avatarUrl,
          phone: user.phone,
        }
      : undefined,
    specialty: doc.specialty,
    subSpecialties: doc.subSpecialties,
    licenseNumber: doc.licenseNumber,
    qualifications: doc.qualifications,
    yearsOfExperience: doc.yearsOfExperience,
    consultationFee: doc.consultationFee,
    currency: doc.currency,
    bio: doc.bio,
    languages: doc.languages,
    clinicAddress: doc.clinicAddress,
    timezone: doc.timezone,
    slotDurationMinutes: doc.slotDurationMinutes,
    bufferMinutes: doc.bufferMinutes,
    rating: doc.rating,
    reviewCount: doc.reviewCount,
    verificationStatus: doc.verificationStatus,
    verifiedAt: doc.verifiedAt?.toISOString(),
    verificationNotes: doc.verificationNotes,
    workingShifts: doc.workingShifts,
    blockedDates: doc.blockedDates,
    ...(nextAvailableSlot !== undefined ? { nextAvailableSlot } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/**
 * Serializes a PatientProfile document + optional User into PatientProfileDTO.
 */
export function serializePatientProfile(
  profile: LeanPatientProfile,
  user?: LeanUser | null
): PatientProfileDTO {
  return {
    id: profile._id.toString(),
    userId: profile.userId.toString(),
    user: user
      ? {
          id: user._id.toString(),
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          fullName: `${user.firstName} ${user.lastName}`.trim(),
          avatarUrl: user.avatarUrl,
          phone: user.phone,
          timezone: user.timezone,
        }
      : undefined,
    dateOfBirth: profile.dateOfBirth,
    gender: profile.gender,
    bloodGroup: profile.bloodGroup,
    allergies: profile.allergies,
    chronicConditions: profile.chronicConditions,
    currentMedications: profile.currentMedications,
    insuranceProvider: profile.insuranceProvider,
    insurancePolicyNumber: profile.insurancePolicyNumber,
    emergencyContact: profile.emergencyContact,
    latestVitals: profile.latestVitals,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}
