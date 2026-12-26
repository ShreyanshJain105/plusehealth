import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { AppError, runInTransaction } from '../config/db.js';
import {
  Appointment,
  DoctorProfile,
  MedicalRecord,
  PatientProfile,
  Prescription,
  User,
  type IPrescription,
} from '../models/index.js';
import type {
  AuthenticatedActor,
  MedicalRecordDTO,
  MedicationFrequency,
  MedicationScheduleItem,
  PatientVitalsSummary,
  PrescriptionDTO,
} from '../types/contracts.js';
import { recordAuditLog } from './audit.service.js';
import { invalidateDoctorScheduleCache } from './scheduling.service.js';
import { VIDEO_LINK_UNSET_FIELDS } from './video.service.js';

const FREQUENCY_CONFIG: Record<
  MedicationFrequency,
  { dosesPerDay: number; doseTimes: string[] }
> = {
  QD: { dosesPerDay: 1, doseTimes: ['08:00'] },
  BID: { dosesPerDay: 2, doseTimes: ['08:00', '20:00'] },
  TID: { dosesPerDay: 3, doseTimes: ['08:00', '14:00', '20:00'] },
  QID: { dosesPerDay: 4, doseTimes: ['08:00', '12:00', '17:00', '21:00'] },
  QHS: { dosesPerDay: 1, doseTimes: ['22:00'] },
  PRN: { dosesPerDay: 1, doseTimes: ['PRN'] },
  '1-0-1': { dosesPerDay: 2, doseTimes: ['08:00', '20:00'] },
  '1-1-1': { dosesPerDay: 3, doseTimes: ['08:00', '13:00', '20:00'] },
  '1-0-0': { dosesPerDay: 1, doseTimes: ['08:00'] },
  '0-0-1': { dosesPerDay: 1, doseTimes: ['21:00'] },
};

export function normalizeMedicationItem(
  item: Omit<MedicationScheduleItem, 'dosesPerDay' | 'doseTimes' | 'totalQuantity'> & {
    dosesPerDay?: number;
    doseTimes?: string[];
    totalQuantity?: number;
  }
): MedicationScheduleItem {
  const preset = FREQUENCY_CONFIG[item.frequency] ?? FREQUENCY_CONFIG.QD;
  const durationDays = Math.max(1, Math.min(365, Math.round(item.durationDays)));
  const dosesPerDay = preset.dosesPerDay;
  const doseTimes = item.doseTimes && item.doseTimes.length > 0 ? item.doseTimes : preset.doseTimes;
  const totalQuantity = dosesPerDay * durationDays;

  return {
    drugName: item.drugName.trim(),
    genericName: item.genericName?.trim(),
    strength: item.strength.trim(),
    form: item.form,
    frequency: item.frequency,
    dosesPerDay,
    doseTimes,
    durationDays,
    totalQuantity,
    route: item.route,
    instructions: item.instructions.trim() || 'Take as directed',
  };
}

export async function hydratePrescriptions(docs: IPrescription[]): Promise<PrescriptionDTO[]> {
  if (docs.length === 0) return [];

  const patientIds = [...new Set(docs.map((d) => d.patientId.toString()))];
  const doctorIds = [...new Set(docs.map((d) => d.doctorId.toString()))];

  const [patientUsers, patientProfiles, doctorProfiles] = await Promise.all([
    User.find({ _id: { $in: patientIds } })
      .select('firstName lastName email')
      .lean(),
    PatientProfile.find({ userId: { $in: patientIds } })
      .select('userId dateOfBirth gender bloodGroup')
      .lean(),
    DoctorProfile.find({ _id: { $in: doctorIds } })
      .select('userId specialty licenseNumber qualifications clinicAddress')
      .lean(),
  ]);

  const doctorUserIds = [...new Set(doctorProfiles.map((d) => d.userId.toString()))];
  const doctorUsers = await User.find({ _id: { $in: doctorUserIds } })
    .select('firstName lastName')
    .lean();

  const pUserMap = new Map(patientUsers.map((u) => [u._id.toString(), u]));
  const pProfileMap = new Map(patientProfiles.map((p) => [p.userId.toString(), p]));
  const dProfileMap = new Map(doctorProfiles.map((d) => [d._id.toString(), d]));
  const dUserMap = new Map(doctorUsers.map((u) => [u._id.toString(), u]));

  return docs.map((rx) => {
    const pUser = pUserMap.get(rx.patientId.toString());
    const pProfile = pProfileMap.get(rx.patientId.toString());
    const dProfile = dProfileMap.get(rx.doctorId.toString());
    const dUser = dProfile ? dUserMap.get(dProfile.userId.toString()) : undefined;

    return {
      id: rx._id.toString(),
      prescriptionNumber: rx.prescriptionNumber,
      verificationHash: rx.verificationHash,
      appointmentId: rx.appointmentId.toString(),
      patientId: rx.patientId.toString(),
      doctorId: rx.doctorId.toString(),
      patient: pUser
        ? {
            id: pUser._id.toString(),
            fullName: `${pUser.firstName} ${pUser.lastName}`.trim(),
            email: pUser.email,
            dateOfBirth: pProfile?.dateOfBirth,
            gender: pProfile?.gender,
            bloodGroup: pProfile?.bloodGroup,
          }
        : undefined,
      doctor: dProfile
        ? {
            id: dProfile._id.toString(),
            fullName: dUser ? `Dr. ${dUser.firstName} ${dUser.lastName}`.trim() : 'Attending Physician',
            specialty: dProfile.specialty,
            licenseNumber: dProfile.licenseNumber,
            qualifications: dProfile.qualifications,
            clinicAddress: dProfile.clinicAddress,
          }
        : undefined,
      diagnosis: rx.diagnosis,
      icd10Code: rx.icd10Code,
      clinicalSummary: rx.clinicalSummary,
      vitals: rx.vitals,
      medications: rx.medications,
      labTestsRecommended: rx.labTestsRecommended,
      followUpDate: rx.followUpDate,
      allergyAcknowledged: rx.allergyAcknowledged,
      issuedAt: rx.issuedAt.toISOString(),
      pdfUrl: `/api/prescriptions/${rx._id.toString()}/pdf`,
      createdAt: rx.createdAt.toISOString(),
      updatedAt: rx.updatedAt.toISOString(),
    };
  });
}

export interface IssuePrescriptionInput {
  appointmentId: string;
  actor: AuthenticatedActor;
  diagnosis: string;
  icd10Code?: string;
  clinicalSummary?: string;
  vitals?: PatientVitalsSummary;
  medications: Array<
    Omit<MedicationScheduleItem, 'dosesPerDay' | 'doseTimes' | 'totalQuantity'> & {
      dosesPerDay?: number;
      doseTimes?: string[];
      totalQuantity?: number;
    }
  >;
  labTestsRecommended?: string[];
  followUpDate?: string;
  allergyAcknowledged?: boolean;
  ipAddress?: string;
}

export async function issuePrescription(input: IssuePrescriptionInput): Promise<PrescriptionDTO> {
  if (!mongoose.isValidObjectId(input.appointmentId)) {
    throw new AppError('Invalid appointment ID.', 400, 'INVALID_ID');
  }

  const appointment = await Appointment.findById(input.appointmentId);
  if (!appointment) {
    throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');
  }

  const doctorProfile = await DoctorProfile.findById(appointment.doctorId);
  const doctorUser = doctorProfile ? await User.findById(doctorProfile.userId) : null;
  if (!doctorProfile || !doctorUser) {
    throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
  }

  if (
    input.actor.role !== 'admin' &&
    doctorProfile.userId.toString() !== input.actor.userId
  ) {
    throw new AppError('Only the assigned physician can issue this prescription.', 403, 'FORBIDDEN');
  }

  if (appointment.status === 'cancelled' || appointment.status === 'held') {
    throw new AppError(
      `Cannot issue a prescription for an appointment in '${appointment.status}' state.`,
      409,
      'INVALID_APPOINTMENT_STATE'
    );
  }

  const existingRx = await Prescription.findOne({ appointmentId: appointment._id }).lean();
  if (existingRx) {
    throw new AppError(
      'A verified prescription has already been issued for this appointment.',
      409,
      'PRESCRIPTION_EXISTS'
    );
  }

  const patientProfile = await PatientProfile.findOne({ userId: appointment.patientId }).lean();
  if (patientProfile && patientProfile.allergies.length > 0 && !input.allergyAcknowledged) {
    throw new AppError(
      `Patient has recorded allergies (${patientProfile.allergies.join(', ')}). Confirm allergy review before issuing.`,
      400,
      'ALLERGY_ACKNOWLEDGEMENT_REQUIRED'
    );
  }

  const normalizedMeds = input.medications.map(normalizeMedicationItem);
  const issuedAt = new Date();
  const compactDate = issuedAt.toISOString().slice(0, 10).replace(/-/g, '');
  const prescriptionNumber = `RX-${compactDate}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const verificationHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        prescriptionNumber,
        appointmentId: appointment._id.toString(),
        patientId: appointment.patientId.toString(),
        doctorId: doctorProfile._id.toString(),
        licenseNumber: doctorProfile.licenseNumber,
        diagnosis: input.diagnosis.trim(),
        medications: normalizedMeds,
        issuedAt: issuedAt.toISOString(),
      })
    )
    .digest('hex');

  const vitalsWithTimestamp = input.vitals
    ? { ...input.vitals, recordedAt: input.vitals.recordedAt || issuedAt.toISOString() }
    : undefined;

  const createdRx = await runInTransaction(async (session) => {
    const [rx] = await Prescription.create(
      [
        {
          prescriptionNumber,
          verificationHash,
          appointmentId: appointment._id,
          patientId: appointment.patientId,
          doctorId: doctorProfile._id,
          diagnosis: input.diagnosis.trim(),
          icd10Code: input.icd10Code?.trim(),
          clinicalSummary: input.clinicalSummary?.trim(),
          vitals: vitalsWithTimestamp,
          medications: normalizedMeds,
          labTestsRecommended: input.labTestsRecommended ?? [],
          followUpDate: input.followUpDate,
          allergyAcknowledged: Boolean(input.allergyAcknowledged ?? true),
          issuedAt,
        },
      ],
      session ? { session } : undefined
    );

    await Appointment.updateOne(
      { _id: appointment._id },
      {
        $set: {
          status: 'completed',
          prescriptionId: rx._id,
          doctorNotes: input.clinicalSummary?.trim() || appointment.doctorNotes,
          ...(appointment.meetingLink ? { meetingRemovedAt: issuedAt } : {}),
        },
        $unset: VIDEO_LINK_UNSET_FIELDS,
      },
      session ? { session } : undefined
    );

    if (vitalsWithTimestamp) {
      await PatientProfile.updateOne(
        { userId: appointment.patientId },
        { $set: { latestVitals: vitalsWithTimestamp } },
        session ? { session } : undefined
      );
    }

    const medSummary = normalizedMeds
      .map((m) => `${m.drugName} ${m.strength} (${m.frequency} × ${m.durationDays}d)`)
      .join('; ');

    await MedicalRecord.create(
      [
        {
          patientId: appointment.patientId,
          doctorId: doctorProfile._id,
          doctorName: `Dr. ${doctorUser.firstName} ${doctorUser.lastName}`.trim(),
          doctorSpecialty: doctorProfile.specialty,
          appointmentId: appointment._id,
          prescriptionId: rx._id,
          recordType: 'prescription',
          title: `Verified Rx ${prescriptionNumber} — ${input.diagnosis.trim()}`,
          summary: `${input.clinicalSummary ? input.clinicalSummary.trim() + ' | ' : ''}Medications: ${medSummary}`,
          diagnosis: input.diagnosis.trim(),
          vitals: vitalsWithTimestamp,
          attachments: [
            {
              label: `Prescription ${prescriptionNumber}.pdf`,
              url: `/api/prescriptions/${rx._id.toString()}/pdf`,
              mimeType: 'application/pdf',
            },
          ],
          recordedAt: issuedAt,
        },
      ],
      session ? { session } : undefined
    );

    await recordAuditLog({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      actorEmail: input.actor.email,
      action: 'prescription.issued',
      resourceType: 'Prescription',
      resourceId: rx._id.toString(),
      ipAddress: input.ipAddress,
      metadata: {
        prescriptionNumber,
        appointmentId: appointment._id.toString(),
        medicationCount: normalizedMeds.length,
      },
      session,
    });

    return rx;
  });

  await invalidateDoctorScheduleCache(doctorProfile._id.toString(), appointment.date);
  const [dto] = await hydratePrescriptions([createdRx]);
  return dto;
}

export async function getPrescriptionForActor(
  prescriptionId: string,
  actor: AuthenticatedActor
): Promise<PrescriptionDTO> {
  if (!mongoose.isValidObjectId(prescriptionId)) {
    throw new AppError('Invalid prescription ID.', 400, 'INVALID_ID');
  }
  const rx = await Prescription.findById(prescriptionId);
  if (!rx) {
    throw new AppError('Prescription not found.', 404, 'PRESCRIPTION_NOT_FOUND');
  }

  let doctorProfileId = actor.doctorProfileId;
  if (actor.role === 'doctor' && !doctorProfileId) {
    const dp = await DoctorProfile.findOne({ userId: actor.userId }).select('_id').lean();
    doctorProfileId = dp?._id.toString();
  }

  const isAllowed =
    actor.role === 'admin' ||
    (actor.role === 'patient' && rx.patientId.toString() === actor.userId) ||
    (actor.role === 'doctor' && doctorProfileId && rx.doctorId.toString() === doctorProfileId);

  if (!isAllowed) {
    throw new AppError('You are not authorized to view this prescription.', 403, 'FORBIDDEN');
  }

  const [dto] = await hydratePrescriptions([rx]);
  return dto;
}

export async function listPrescriptionsForActor(
  actor: AuthenticatedActor,
  patientIdFilter?: string
): Promise<PrescriptionDTO[]> {
  const query: Record<string, unknown> = {};
  if (actor.role === 'patient') {
    query.patientId = actor.userId;
  } else if (actor.role === 'doctor') {
    let doctorProfileId = actor.doctorProfileId;
    if (!doctorProfileId) {
      const dp = await DoctorProfile.findOne({ userId: actor.userId }).select('_id').lean();
      doctorProfileId = dp?._id.toString();
    }
    if (!doctorProfileId) return [];
    query.doctorId = doctorProfileId;
    if (patientIdFilter && mongoose.isValidObjectId(patientIdFilter)) {
      query.patientId = patientIdFilter;
    }
  } else if (patientIdFilter && mongoose.isValidObjectId(patientIdFilter)) {
    query.patientId = patientIdFilter;
  }

  const docs = await Prescription.find(query).sort({ issuedAt: -1 }).limit(100);
  return hydratePrescriptions(docs);
}

export async function getPatientMedicalTimeline(
  patientId: string,
  actor: AuthenticatedActor
): Promise<MedicalRecordDTO[]> {
  if (!mongoose.isValidObjectId(patientId)) {
    throw new AppError('Invalid patient ID.', 400, 'INVALID_ID');
  }

  if (actor.role === 'patient' && actor.userId !== patientId) {
    throw new AppError('Patients can only inspect their own medical timeline.', 403, 'FORBIDDEN');
  }

  if (actor.role === 'doctor') {
    let doctorProfileId = actor.doctorProfileId;
    if (!doctorProfileId) {
      const dp = await DoctorProfile.findOne({ userId: actor.userId }).select('_id').lean();
      doctorProfileId = dp?._id.toString();
    }
    const hasRelationship = await Appointment.exists({
      patientId,
      doctorId: doctorProfileId,
      status: { $ne: 'held' },
    });
    if (!hasRelationship) {
      throw new AppError(
        'Access denied: you do not have an active or past clinical encounter with this patient.',
        403,
        'FORBIDDEN'
      );
    }
  }

  const records = await MedicalRecord.find({ patientId }).sort({ recordedAt: -1 }).limit(150).lean();
  return records.map((r) => ({
    id: r._id.toString(),
    patientId: r.patientId.toString(),
    doctorId: r.doctorId?.toString(),
    doctorName: r.doctorName,
    doctorSpecialty: r.doctorSpecialty,
    appointmentId: r.appointmentId?.toString(),
    prescriptionId: r.prescriptionId?.toString(),
    recordType: r.recordType,
    title: r.title,
    summary: r.summary,
    diagnosis: r.diagnosis,
    vitals: r.vitals,
    attachments: r.attachments,
    recordedAt: r.recordedAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
  }));
}
