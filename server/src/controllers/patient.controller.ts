import type { Response } from 'express';
import { AppError } from '../config/db.js';
import { PatientProfile, Prescription, User } from '../models/index.js';
import { recordAuditLog } from '../services/audit.service.js';
import { getPatientMedicalTimeline, hydratePrescriptions } from '../services/ehr.service.js';
import type { AuthenticatedRequest } from '../types/contracts.js';
import { getParam, sendSuccess } from '../utils/http.js';
import { serializePatientProfile } from '../utils/serializers.js';
import type { UpdatePatientProfileBody } from '../validators/schemas.js';

export async function getMyPatientProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const [user, profile] = await Promise.all([
    User.findById(req.auth.userId).lean(),
    PatientProfile.findOne({ userId: req.auth.userId }).lean(),
  ]);

  if (!user || !profile) {
    throw new AppError('Patient profile not found.', 404, 'PATIENT_NOT_FOUND');
  }

  sendSuccess(res, serializePatientProfile(profile, user));
}

export async function updateMyPatientProfile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const [user, profile] = await Promise.all([
    User.findById(req.auth.userId),
    PatientProfile.findOne({ userId: req.auth.userId }),
  ]);

  if (!user || !profile) {
    throw new AppError('Patient profile not found.', 404, 'PATIENT_NOT_FOUND');
  }

  const body = req.body as UpdatePatientProfileBody;

  if (body.firstName !== undefined) user.firstName = body.firstName;
  if (body.lastName !== undefined) user.lastName = body.lastName;
  if (body.phone !== undefined) user.phone = body.phone;
  if (body.timezone !== undefined) user.timezone = body.timezone;

  if (body.dateOfBirth !== undefined) profile.dateOfBirth = body.dateOfBirth;
  if (body.gender !== undefined) profile.gender = body.gender;
  if (body.bloodGroup !== undefined) profile.bloodGroup = body.bloodGroup;
  if (body.allergies !== undefined) profile.allergies = body.allergies;
  if (body.chronicConditions !== undefined) profile.chronicConditions = body.chronicConditions;
  if (body.currentMedications !== undefined) profile.currentMedications = body.currentMedications;
  if (body.insuranceProvider !== undefined) profile.insuranceProvider = body.insuranceProvider;
  if (body.insurancePolicyNumber !== undefined) {
    profile.insurancePolicyNumber = body.insurancePolicyNumber;
  }
  if (body.emergencyContact !== undefined) profile.emergencyContact = body.emergencyContact;
  if (body.latestVitals !== undefined) {
    profile.latestVitals = {
      ...body.latestVitals,
      recordedAt: body.latestVitals.recordedAt || new Date().toISOString(),
    };
  }

  await Promise.all([user.save(), profile.save()]);

  await recordAuditLog({
    actorId: req.auth.userId,
    actorRole: req.auth.role,
    actorEmail: req.auth.email,
    action: 'patient.profile_updated',
    resourceType: 'PatientProfile',
    resourceId: profile._id.toString(),
    ipAddress: req.ip,
  });

  sendSuccess(res, serializePatientProfile(profile, user), {
    message: 'Patient profile updated.',
  });
}

export async function getPatientRecords(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const patientId = getParam(req, 'patientId');
  const records = await getPatientMedicalTimeline(patientId, req.auth);

  const [patientUser, patientProfile, rxDocs] = await Promise.all([
    User.findById(patientId).lean(),
    PatientProfile.findOne({ userId: patientId }).lean(),
    Prescription.find({ patientId }).sort({ issuedAt: -1 }).limit(100),
  ]);

  const prescriptions = await hydratePrescriptions(rxDocs);
  const profile = patientProfile ? serializePatientProfile(patientProfile, patientUser) : null;

  sendSuccess(res, {
    profile,
    records,
    prescriptions,
  });
}
