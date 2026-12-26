import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { AppError, runInTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { cacheManager } from '../config/redis.js';
import {
  Appointment,
  DoctorProfile,
  MedicalRecord,
  PatientProfile,
  PaymentIntent,
  User,
  type IAppointment,
} from '../models/index.js';
import type {
  AppointmentDTO,
  AppointmentStatus,
  AuthenticatedActor,
  DoctorProfileDTO,
  PatientIntakeNotes,
  UserRole,
} from '../types/contracts.js';
import { recordAuditLog } from './audit.service.js';
import {
  linkPaymentIntentToAppointment,
  refundPaymentIntentForAppointment,
} from './payment.service.js';
import {
  getDoctorScheduleForDate,
  invalidateDoctorScheduleCache,
  sweepExpiredHolds,
  zonedDateTimeToUtc,
} from './scheduling.service.js';
import {
  buildAppointmentVideoCallDTO,
  buildVideoRoomFields,
  sweepExpiredMeetingLinks,
  VIDEO_LINK_UNSET_FIELDS,
} from './video.service.js';

function generateAppointmentCode(dateStr: string): string {
  const compactDate = dateStr.replace(/-/g, '');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `APT-${compactDate}-${suffix}`;
}

async function hydrateAppointments(docs: IAppointment[]): Promise<AppointmentDTO[]> {
  if (docs.length === 0) return [];

  const patientIds = [...new Set(docs.map((d) => d.patientId.toString()))];
  const doctorIds = [...new Set(docs.map((d) => d.doctorId.toString()))];

  const [patientUsers, patientProfiles, doctorProfiles] = await Promise.all([
    User.find({ _id: { $in: patientIds } })
      .select('firstName lastName email phone avatarUrl')
      .lean(),
    PatientProfile.find({ userId: { $in: patientIds } }).lean(),
    DoctorProfile.find({ _id: { $in: doctorIds } }).lean(),
  ]);

  const doctorUserIds = [...new Set(doctorProfiles.map((d) => d.userId.toString()))];
  const doctorUsers = await User.find({ _id: { $in: doctorUserIds } })
    .select('firstName lastName email phone avatarUrl')
    .lean();

  const patientUserMap = new Map(patientUsers.map((u) => [u._id.toString(), u]));
  const patientProfileMap = new Map(patientProfiles.map((p) => [p.userId.toString(), p]));
  const doctorUserMap = new Map(doctorUsers.map((u) => [u._id.toString(), u]));
  const doctorProfileMap = new Map(doctorProfiles.map((d) => [d._id.toString(), d]));
  const now = new Date();

  const staleIdsToClean = docs
    .filter((appt) => {
      const expiresAt = appt.meetingExpiresAt ?? appt.scheduledEndUtc;
      return Boolean(
        appt.meetingLink &&
          (expiresAt.getTime() <= now.getTime() ||
            appt.status === 'completed' ||
            appt.status === 'cancelled' ||
            appt.status === 'held')
      );
    })
    .map((appt) => appt._id);

  if (staleIdsToClean.length > 0) {
    await Appointment.updateMany(
      { _id: { $in: staleIdsToClean } },
      { $unset: VIDEO_LINK_UNSET_FIELDS, $set: { meetingRemovedAt: now } }
    );
  }

  return docs.map((appt) => {
    const pUser = patientUserMap.get(appt.patientId.toString());
    const pProfile = patientProfileMap.get(appt.patientId.toString());
    const dProfile = doctorProfileMap.get(appt.doctorId.toString());
    const dUser = dProfile ? doctorUserMap.get(dProfile.userId.toString()) : undefined;

    let doctorDTO: DoctorProfileDTO | undefined;
    if (dProfile) {
      doctorDTO = {
        id: dProfile._id.toString(),
        userId: dProfile.userId.toString(),
        user: dUser
          ? {
              id: dUser._id.toString(),
              email: dUser.email,
              firstName: dUser.firstName,
              lastName: dUser.lastName,
              fullName: `${dUser.firstName} ${dUser.lastName}`.trim(),
              avatarUrl: dUser.avatarUrl,
              phone: dUser.phone,
            }
          : undefined,
        specialty: dProfile.specialty,
        subSpecialties: dProfile.subSpecialties,
        licenseNumber: dProfile.licenseNumber,
        qualifications: dProfile.qualifications,
        yearsOfExperience: dProfile.yearsOfExperience,
        consultationFee: dProfile.consultationFee,
        currency: dProfile.currency,
        bio: dProfile.bio,
        languages: dProfile.languages,
        clinicAddress: dProfile.clinicAddress,
        timezone: dProfile.timezone,
        slotDurationMinutes: dProfile.slotDurationMinutes,
        bufferMinutes: dProfile.bufferMinutes,
        rating: dProfile.rating,
        reviewCount: dProfile.reviewCount,
        verificationStatus: dProfile.verificationStatus,
        verifiedAt: dProfile.verifiedAt?.toISOString(),
        workingShifts: dProfile.workingShifts,
        blockedDates: dProfile.blockedDates,
        createdAt: dProfile.createdAt.toISOString(),
        updatedAt: dProfile.updatedAt.toISOString(),
      };
    }

    return {
      id: appt._id.toString(),
      appointmentCode: appt.appointmentCode,
      patientId: appt.patientId.toString(),
      doctorId: appt.doctorId.toString(),
      patient: pUser
        ? {
            id: pUser._id.toString(),
            firstName: pUser.firstName,
            lastName: pUser.lastName,
            fullName: `${pUser.firstName} ${pUser.lastName}`.trim(),
            email: pUser.email,
            phone: pUser.phone,
            avatarUrl: pUser.avatarUrl,
          }
        : undefined,
      patientProfile: pProfile
        ? {
            id: pProfile._id.toString(),
            dateOfBirth: pProfile.dateOfBirth,
            gender: pProfile.gender,
            bloodGroup: pProfile.bloodGroup,
            allergies: pProfile.allergies,
            chronicConditions: pProfile.chronicConditions,
            latestVitals: pProfile.latestVitals,
          }
        : undefined,
      doctor: doctorDTO,
      date: appt.date,
      timeSlot: appt.timeSlot,
      endTime: appt.endTime,
      doctorTimezone: appt.doctorTimezone,
      patientTimezone: appt.patientTimezone,
      scheduledStartUtc: appt.scheduledStartUtc.toISOString(),
      scheduledEndUtc: appt.scheduledEndUtc.toISOString(),
      visitType: appt.visitType,
      status: appt.status,
      holdExpiresAt: appt.holdExpiresAt?.toISOString(),
      consultationFee: appt.consultationFee,
      paymentIntentId: appt.paymentIntentId,
      paymentStatus: appt.paymentStatus ?? 'unpaid',
      paymentMethodType: appt.paymentMethodType,
      transactionReference: appt.transactionReference,
      videoCall: buildAppointmentVideoCallDTO(appt, now),
      intake: appt.intake,
      cancellationReason: appt.cancellationReason,
      cancelledBy: appt.cancelledBy,
      doctorNotes: appt.doctorNotes,
      prescriptionId: appt.prescriptionId?.toString(),
      review: appt.review,
      createdAt: appt.createdAt.toISOString(),
      updatedAt: appt.updatedAt.toISOString(),
    };
  });
}

async function verifySlotEligible(
  doctorId: string,
  date: string,
  timeSlot: string,
  patientId?: string
) {
  const doctor = await DoctorProfile.findById(doctorId).lean();
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
  }
  if (doctor.verificationStatus !== 'verified') {
    throw new AppError(
      'This doctor is pending credential verification and cannot accept bookings yet.',
      400,
      'DOCTOR_NOT_VERIFIED'
    );
  }

  const schedule = await getDoctorScheduleForDate(doctorId, date, patientId);
  const slot = schedule.slots.find((s) => s.timeSlot === timeSlot);
  if (!slot) {
    throw new AppError(
      `Time slot ${timeSlot} on ${date} is outside this doctor's clinic schedule.`,
      400,
      'SLOT_NOT_IN_SCHEDULE'
    );
  }
  if (slot.status === 'past') {
    throw new AppError('Cannot book a time slot in the past.', 400, 'SLOT_IN_PAST');
  }
  if (slot.status === 'booked') {
    throw new AppError(
      'This appointment slot has already been booked by another patient.',
      409,
      'SLOT_ALREADY_BOOKED'
    );
  }
  if (slot.status === 'held' && !slot.heldByCurrentUser) {
    throw new AppError(
      'This appointment slot is currently held by another session.',
      409,
      'SLOT_HELD_BY_OTHER'
    );
  }

  return { doctor, slot };
}

export interface HoldSlotInput {
  patientId: string;
  doctorId: string;
  date: string;
  timeSlot: string;
  patientTimezone?: string;
  visitType?: 'video' | 'in-person';
  ipAddress?: string;
}

export async function holdAppointmentSlot(input: HoldSlotInput): Promise<AppointmentDTO> {
  const lockKey = `slot:lock:${input.doctorId}:${input.date}:${input.timeSlot}`;
  const lockToken = crypto.randomUUID();
  const acquired = await cacheManager.acquireLock(lockKey, lockToken, 8000);
  if (!acquired) {
    throw new AppError(
      'Another booking request for this exact slot is in progress. Please retry.',
      409,
      'SLOT_CONTENTION'
    );
  }

  try {
    await sweepExpiredHolds(input.doctorId);
    const { doctor, slot } = await verifySlotEligible(
      input.doctorId,
      input.date,
      input.timeSlot,
      input.patientId
    );

    const holdExpiresAt = new Date(Date.now() + env.SLOT_HOLD_TTL_MINUTES * 60 * 1000);

    const held = await runInTransaction(async (session) => {
      // If patient already holds this exact slot, refresh hold expiry
      const sameHold = await Appointment.findOneAndUpdate(
        {
          patientId: input.patientId,
          doctorId: input.doctorId,
          date: input.date,
          timeSlot: input.timeSlot,
          status: 'held',
        },
        {
          $set: {
            holdExpiresAt,
            patientTimezone: input.patientTimezone || 'UTC',
            visitType: input.visitType || 'video',
          },
        },
        { new: true, session: session ?? undefined }
      );

      if (sameHold) return sameHold;

      // Release any other stale active holds owned by this patient so user can switch slots cleanly
      const priorHolds = await Appointment.find({
        patientId: input.patientId,
        status: 'held',
      })
        .select('doctorId date')
        .session(session ?? null);

      if (priorHolds.length > 0) {
        await Appointment.updateMany(
          { patientId: input.patientId, status: 'held' },
          {
            $set: {
              status: 'cancelled',
              cancellationReason: 'Replaced by new slot selection.',
            },
          },
          session ? { session } : undefined
        );
        await Promise.all(
          priorHolds.map((h) => invalidateDoctorScheduleCache(h.doctorId.toString(), h.date))
        );
      }

      const [created] = await Appointment.create(
        [
          {
            appointmentCode: generateAppointmentCode(input.date),
            patientId: input.patientId,
            doctorId: input.doctorId,
            date: input.date,
            timeSlot: input.timeSlot,
            endTime: slot.endTime,
            doctorTimezone: doctor.timezone,
            patientTimezone: input.patientTimezone || 'UTC',
            scheduledStartUtc: new Date(slot.isoStartUtc),
            scheduledEndUtc: new Date(slot.isoEndUtc),
            visitType: input.visitType || 'video',
            status: 'held',
            holdExpiresAt,
            consultationFee: doctor.consultationFee,
            intake: {
              chiefComplaint: 'Pending intake submission',
              symptoms: [],
              severity: 'moderate',
            },
          },
        ],
        session ? { session } : undefined
      );

      await recordAuditLog({
        actorId: input.patientId,
        actorRole: 'patient',
        action: 'appointment.slot_held',
        resourceType: 'Appointment',
        resourceId: created._id.toString(),
        ipAddress: input.ipAddress,
        metadata: { doctorId: input.doctorId, date: input.date, timeSlot: input.timeSlot },
        session,
      });

      return created;
    });

    await invalidateDoctorScheduleCache(input.doctorId, input.date);
    const [dto] = await hydrateAppointments([held]);
    return dto;
  } finally {
    await cacheManager.releaseLock(lockKey, lockToken);
  }
}

export interface BookAppointmentInput {
  patientId: string;
  doctorId: string;
  date: string;
  timeSlot: string;
  patientTimezone?: string;
  visitType: 'video' | 'in-person';
  intake: PatientIntakeNotes;
  holdAppointmentId?: string;
  paymentIntentId?: string;
  ipAddress?: string;
}

export async function bookAppointment(input: BookAppointmentInput): Promise<AppointmentDTO> {
  const lockKey = `slot:lock:${input.doctorId}:${input.date}:${input.timeSlot}`;
  const lockToken = crypto.randomUUID();
  const acquired = await cacheManager.acquireLock(lockKey, lockToken, 8000);
  if (!acquired) {
    throw new AppError(
      'Slot reservation is currently locked by a concurrent request. Please try again.',
      409,
      'SLOT_CONTENTION'
    );
  }

  try {
    await sweepExpiredHolds(input.doctorId);
    const { doctor, slot } = await verifySlotEligible(
      input.doctorId,
      input.date,
      input.timeSlot,
      input.patientId
    );

    const booked = await runInTransaction(async (session) => {
      let paymentMeta: {
        paymentIntentId?: string;
        paymentStatus: 'unpaid' | 'paid';
        paymentMethodType?: IAppointment['paymentMethodType'];
        transactionReference?: string;
      } = { paymentStatus: 'unpaid' };

      if (input.paymentIntentId) {
        const verifiedIntent = await PaymentIntent.findOne({
          intentId: input.paymentIntentId,
        }).session(session ?? null);
        if (!verifiedIntent) {
          throw new AppError('Payment intent not found.', 404, 'PAYMENT_INTENT_NOT_FOUND');
        }
        if (
          verifiedIntent.patientId.toString() !== input.patientId ||
          verifiedIntent.doctorId.toString() !== input.doctorId
        ) {
          throw new AppError(
            'Payment intent does not match this patient/doctor booking.',
            403,
            'PAYMENT_MISMATCH'
          );
        }
        if (verifiedIntent.status !== 'succeeded') {
          throw new AppError(
            'Please complete payment authorization before confirming booking.',
            402,
            'PAYMENT_REQUIRED'
          );
        }
        paymentMeta = {
          paymentIntentId: verifiedIntent.intentId,
          paymentStatus: 'paid',
          paymentMethodType: verifiedIntent.paymentMethodType,
          transactionReference: verifiedIntent.transactionReference,
        };
      }

      const holdFilter: Record<string, unknown> = {
        patientId: input.patientId,
        doctorId: input.doctorId,
        date: input.date,
        timeSlot: input.timeSlot,
        status: 'held',
        holdExpiresAt: { $gt: new Date() },
      };
      if (input.holdAppointmentId && mongoose.isValidObjectId(input.holdAppointmentId)) {
        holdFilter._id = input.holdAppointmentId;
      }

      const existingHold = await Appointment.findOne(holdFilter)
        .select('appointmentCode')
        .session(session ?? null);
      const effectiveCode = existingHold?.appointmentCode ?? generateAppointmentCode(input.date);
      const slotStartDate = new Date(slot.isoStartUtc);
      const slotEndDate = new Date(slot.isoEndUtc);
      const shouldGenerateVideoRoom =
        paymentMeta.paymentStatus === 'paid' &&
        input.visitType === 'video' &&
        slotEndDate.getTime() > Date.now();
      const videoFields = shouldGenerateVideoRoom
        ? buildVideoRoomFields({
            appointmentCode: effectiveCode,
            scheduledStartUtc: slotStartDate,
            scheduledEndUtc: slotEndDate,
          })
        : {};

      const promoted = existingHold
        ? await Appointment.findOneAndUpdate(
            holdFilter,
            {
              $set: {
                status: 'pending',
                visitType: input.visitType,
                patientTimezone: input.patientTimezone || 'UTC',
                intake: input.intake,
                ...paymentMeta,
                ...videoFields,
              },
              $unset: { holdExpiresAt: 1, meetingRemovedAt: 1 },
            },
            { new: true, session: session ?? undefined }
          )
        : null;

      let appointmentDoc = promoted;
      if (!appointmentDoc) {
        const [created] = await Appointment.create(
          [
            {
              appointmentCode: effectiveCode,
              patientId: input.patientId,
              doctorId: input.doctorId,
              date: input.date,
              timeSlot: input.timeSlot,
              endTime: slot.endTime,
              doctorTimezone: doctor.timezone,
              patientTimezone: input.patientTimezone || 'UTC',
              scheduledStartUtc: slotStartDate,
              scheduledEndUtc: slotEndDate,
              visitType: input.visitType,
              status: 'pending',
              consultationFee: doctor.consultationFee,
              ...paymentMeta,
              ...videoFields,
              intake: input.intake,
            },
          ],
          session ? { session } : undefined
        );
        appointmentDoc = created;
      }

      if (input.paymentIntentId) {
        await linkPaymentIntentToAppointment(
          input.paymentIntentId,
          input.patientId,
          input.doctorId,
          appointmentDoc._id as mongoose.Types.ObjectId,
          session
        );
      }

      await MedicalRecord.create(
        [
          {
            patientId: input.patientId,
            doctorId: doctor._id,
            appointmentId: appointmentDoc._id,
            recordType: 'consultation',
            title: `Appointment Requested — ${doctor.specialty}`,
            summary: `Chief complaint: ${input.intake.chiefComplaint}`,
            recordedAt: new Date(),
          },
        ],
        session ? { session } : undefined
      );

      await recordAuditLog({
        actorId: input.patientId,
        actorRole: 'patient',
        action: 'appointment.booked',
        resourceType: 'Appointment',
        resourceId: appointmentDoc._id.toString(),
        ipAddress: input.ipAddress,
        metadata: {
          appointmentCode: appointmentDoc.appointmentCode,
          doctorId: input.doctorId,
          date: input.date,
          timeSlot: input.timeSlot,
        },
        session,
      });

      return appointmentDoc;
    });

    await invalidateDoctorScheduleCache(input.doctorId, input.date);
    const [dto] = await hydrateAppointments([booked]);
    return dto;
  } finally {
    await cacheManager.releaseLock(lockKey, lockToken);
  }
}

export async function listAppointmentsForActor(
  actor: AuthenticatedActor,
  filters?: { status?: AppointmentStatus; date?: string }
): Promise<AppointmentDTO[]> {
  await Promise.all([sweepExpiredHolds(), sweepExpiredMeetingLinks()]);

  const query: Record<string, unknown> = {
    status: filters?.status ? filters.status : { $ne: 'held' },
  };
  if (filters?.date) {
    query.date = filters.date;
  }

  if (actor.role === 'patient') {
    query.patientId = actor.userId;
  } else if (actor.role === 'doctor') {
    if (!actor.doctorProfileId) {
      const dp = await DoctorProfile.findOne({ userId: actor.userId }).select('_id').lean();
      if (!dp) return [];
      query.doctorId = dp._id;
    } else {
      query.doctorId = actor.doctorProfileId;
    }
  }

  const docs = await Appointment.find(query).sort({ scheduledStartUtc: 1 }).limit(200);
  return hydrateAppointments(docs);
}

export async function getAppointmentByIdForActor(
  appointmentId: string,
  actor: AuthenticatedActor
): Promise<AppointmentDTO> {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw new AppError('Invalid appointment ID.', 400, 'INVALID_ID');
  }
  const doc = await Appointment.findById(appointmentId);
  if (!doc) {
    throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');
  }

  assertActorCanAccessAppointment(doc, actor);
  const [dto] = await hydrateAppointments([doc]);
  return dto;
}

function assertActorCanAccessAppointment(doc: IAppointment, actor: AuthenticatedActor): void {
  if (actor.role === 'admin') return;
  if (actor.role === 'patient' && doc.patientId.toString() === actor.userId) return;
  if (
    actor.role === 'doctor' &&
    actor.doctorProfileId &&
    doc.doctorId.toString() === actor.doctorProfileId
  ) {
    return;
  }
  throw new AppError('You are not authorized to access this appointment.', 403, 'FORBIDDEN');
}

export async function transitionAppointmentStatus(
  appointmentId: string,
  actor: AuthenticatedActor,
  action: 'approve' | 'complete' | 'cancel',
  options?: { reason?: string; doctorNotes?: string; ipAddress?: string }
): Promise<AppointmentDTO> {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw new AppError('Invalid appointment ID.', 400, 'INVALID_ID');
  }

  const existing = await Appointment.findById(appointmentId);
  if (!existing) {
    throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');
  }

  // Ensure doctorProfileId resolved even if token was issued right after profile creation
  let resolvedDoctorProfileId = actor.doctorProfileId;
  if (actor.role === 'doctor' && !resolvedDoctorProfileId) {
    const dp = await DoctorProfile.findOne({ userId: actor.userId }).select('_id').lean();
    resolvedDoctorProfileId = dp?._id.toString();
  }
  const effectiveActor: AuthenticatedActor = {
    ...actor,
    doctorProfileId: resolvedDoctorProfileId,
  };

  assertActorCanAccessAppointment(existing, effectiveActor);

  if ((action === 'approve' || action === 'complete') && actor.role === 'patient') {
    throw new AppError('Patients cannot approve or complete clinical appointments.', 403, 'FORBIDDEN');
  }

  const allowedFrom: Record<'approve' | 'complete' | 'cancel', AppointmentStatus[]> = {
    approve: ['pending'],
    complete: ['confirmed', 'pending'],
    cancel: ['held', 'pending', 'confirmed'],
  };

  const nextStatusMap: Record<'approve' | 'complete' | 'cancel', AppointmentStatus> = {
    approve: 'confirmed',
    complete: 'completed',
    cancel: 'cancelled',
  };

  const nextStatus = nextStatusMap[action];
  const updateFields: Record<string, unknown> = { status: nextStatus };
  const updateOps: Record<string, unknown> = { $set: updateFields };
  if (options?.doctorNotes) updateFields.doctorNotes = options.doctorNotes;
  if (action === 'complete' || action === 'cancel') {
    if (existing.meetingLink) {
      updateFields.meetingRemovedAt = new Date();
    }
    updateOps.$unset = VIDEO_LINK_UNSET_FIELDS;
  }
  if (action === 'cancel') {
    updateFields.cancellationReason = options?.reason || `Cancelled by ${actor.role}`;
    updateFields.cancelledBy = actor.role as UserRole;
    if (existing.paymentStatus === 'paid' && existing.paymentIntentId) {
      await refundPaymentIntentForAppointment(
        existing.paymentIntentId,
        effectiveActor,
        String(updateFields.cancellationReason)
      );
      updateFields.paymentStatus = 'refunded';
    }
  }

  const updated = await Appointment.findOneAndUpdate(
    {
      _id: appointmentId,
      status: { $in: allowedFrom[action] },
    },
    updateOps,
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      `Cannot ${action} an appointment currently in '${existing.status}' state.`,
      409,
      'INVALID_STATE_TRANSITION'
    );
  }

  await recordAuditLog({
    actorId: actor.userId,
    actorRole: actor.role,
    actorEmail: actor.email,
    action: `appointment.${action}d`,
    resourceType: 'Appointment',
    resourceId: updated._id.toString(),
    ipAddress: options?.ipAddress,
    metadata: { from: existing.status, to: nextStatus },
  });

  await invalidateDoctorScheduleCache(updated.doctorId.toString(), updated.date);
  const [dto] = await hydrateAppointments([updated]);
  return dto;
}

export async function rescheduleAppointment(
  appointmentId: string,
  actor: AuthenticatedActor,
  input: { newDate: string; newTimeSlot: string; patientTimezone?: string; ipAddress?: string }
): Promise<AppointmentDTO> {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw new AppError('Invalid appointment ID.', 400, 'INVALID_ID');
  }

  const existing = await Appointment.findById(appointmentId);
  if (!existing) {
    throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');
  }

  assertActorCanAccessAppointment(existing, actor);

  if (!['pending', 'confirmed'].includes(existing.status)) {
    throw new AppError(
      `Cannot reschedule an appointment in '${existing.status}' state.`,
      409,
      'INVALID_STATE_TRANSITION'
    );
  }

  if (existing.date === input.newDate && existing.timeSlot === input.newTimeSlot) {
    const [dto] = await hydrateAppointments([existing]);
    return dto;
  }

  const doctorIdStr = existing.doctorId.toString();
  const oldKey = `slot:lock:${doctorIdStr}:${existing.date}:${existing.timeSlot}`;
  const newKey = `slot:lock:${doctorIdStr}:${input.newDate}:${input.newTimeSlot}`;
  const orderedKeys = oldKey < newKey ? [oldKey, newKey] : [newKey, oldKey];
  const lockToken = crypto.randomUUID();

  const acquiredFirst = await cacheManager.acquireLock(orderedKeys[0], lockToken, 8000);
  if (!acquiredFirst) {
    throw new AppError('Slot contention during reschedule. Please retry.', 409, 'SLOT_CONTENTION');
  }
  const acquiredSecond = await cacheManager.acquireLock(orderedKeys[1], lockToken, 8000);
  if (!acquiredSecond) {
    await cacheManager.releaseLock(orderedKeys[0], lockToken);
    throw new AppError('Target slot is locked by another request. Please retry.', 409, 'SLOT_CONTENTION');
  }

  try {
    await sweepExpiredHolds(doctorIdStr);
    const { doctor, slot } = await verifySlotEligible(
      doctorIdStr,
      input.newDate,
      input.newTimeSlot,
      existing.patientId.toString()
    );

    const newAppointment = await runInTransaction(async (session) => {
      const rescheduledCode = generateAppointmentCode(input.newDate);
      const nextStartDate = new Date(slot.isoStartUtc);
      const nextEndDate = new Date(slot.isoEndUtc);
      const nextVideoFields =
        existing.paymentStatus === 'paid' &&
        existing.visitType === 'video' &&
        nextEndDate.getTime() > Date.now()
          ? buildVideoRoomFields({
              appointmentCode: rescheduledCode,
              scheduledStartUtc: nextStartDate,
              scheduledEndUtc: nextEndDate,
            })
          : {};

      // Create new appointment first so unique index protects target slot before touching old one
      const [created] = await Appointment.create(
        [
          {
            appointmentCode: rescheduledCode,
            patientId: existing.patientId,
            doctorId: existing.doctorId,
            date: input.newDate,
            timeSlot: input.newTimeSlot,
            endTime: slot.endTime,
            doctorTimezone: doctor.timezone,
            patientTimezone: input.patientTimezone || existing.patientTimezone,
            scheduledStartUtc: nextStartDate,
            scheduledEndUtc: nextEndDate,
            visitType: existing.visitType,
            status: 'pending',
            consultationFee: existing.consultationFee,
            paymentIntentId: existing.paymentIntentId,
            paymentStatus: existing.paymentStatus,
            paymentMethodType: existing.paymentMethodType,
            transactionReference: existing.transactionReference,
            ...nextVideoFields,
            intake: existing.intake,
          },
        ],
        session ? { session } : undefined
      );

      if (existing.paymentIntentId) {
        await PaymentIntent.updateOne(
          { intentId: existing.paymentIntentId },
          { $set: { appointmentId: created._id } },
          session ? { session } : undefined
        );
      }

      try {
        const cancelledOld = await Appointment.findOneAndUpdate(
          { _id: existing._id, status: { $in: ['pending', 'confirmed'] } },
          {
            $set: {
              status: 'cancelled',
              cancellationReason: `Rescheduled to ${input.newDate} at ${input.newTimeSlot}`,
              cancelledBy: actor.role,
              paymentStatus: 'unpaid',
              ...(existing.meetingLink ? { meetingRemovedAt: new Date() } : {}),
            },
            $unset: {
              paymentIntentId: 1,
              ...VIDEO_LINK_UNSET_FIELDS,
            },
          },
          { new: true, session: session ?? undefined }
        );
        if (!cancelledOld) {
          throw new AppError('Original appointment state changed concurrently.', 409, 'RESCHEDULE_CONFLICT');
        }
      } catch (err) {
        // Explicit compensation if running in standalone mode without multi-doc rollback
        if (!session) {
          await Appointment.deleteOne({ _id: created._id }).catch(() => undefined);
        }
        throw err;
      }

      await recordAuditLog({
        actorId: actor.userId,
        actorRole: actor.role,
        actorEmail: actor.email,
        action: 'appointment.rescheduled',
        resourceType: 'Appointment',
        resourceId: created._id.toString(),
        ipAddress: input.ipAddress,
        metadata: {
          previousAppointmentId: existing._id.toString(),
          from: `${existing.date} ${existing.timeSlot}`,
          to: `${input.newDate} ${input.newTimeSlot}`,
        },
        session,
      });

      return created;
    });

    await Promise.all([
      invalidateDoctorScheduleCache(doctorIdStr, existing.date),
      invalidateDoctorScheduleCache(doctorIdStr, input.newDate),
    ]);

    const [dto] = await hydrateAppointments([newAppointment]);
    return dto;
  } finally {
    await cacheManager.releaseLock(orderedKeys[1], lockToken);
    await cacheManager.releaseLock(orderedKeys[0], lockToken);
  }
}

export function serializeUtcStart(dateStr: string, timeSlot: string, timezone: string): string {
  return zonedDateTimeToUtc(dateStr, timeSlot, timezone).toISOString();
}

export async function submitAppointmentReview(
  appointmentId: string,
  actor: AuthenticatedActor,
  input: { rating: number; comment?: string; ipAddress?: string }
): Promise<AppointmentDTO> {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw new AppError('Invalid appointment ID.', 400, 'INVALID_ID');
  }

  const existing = await Appointment.findById(appointmentId);
  if (!existing) {
    throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');
  }

  if (actor.role !== 'patient' || existing.patientId.toString() !== actor.userId) {
    throw new AppError('Only the patient of this visit can submit a review.', 403, 'FORBIDDEN');
  }

  if (existing.status !== 'completed') {
    throw new AppError(
      'Reviews can only be submitted after the consultation is completed.',
      409,
      'APPOINTMENT_NOT_COMPLETED'
    );
  }

  if (existing.review) {
    throw new AppError('You have already reviewed this consultation.', 409, 'REVIEW_ALREADY_SUBMITTED');
  }

  const reviewEntry = {
    rating: Math.max(1, Math.min(5, Math.round(input.rating))),
    comment: input.comment?.trim() || undefined,
    submittedAt: new Date().toISOString(),
  };

  const updated = await runInTransaction(async (session) => {
    const updatedAppt = await Appointment.findOneAndUpdate(
      { _id: appointmentId, status: 'completed', review: { $exists: false } },
      { $set: { review: reviewEntry } },
      { new: true, session: session ?? undefined }
    );

    if (!updatedAppt) {
      throw new AppError('Consultation already reviewed.', 409, 'REVIEW_ALREADY_SUBMITTED');
    }

    const doctor = await DoctorProfile.findById(existing.doctorId).session(session ?? null);
    if (doctor) {
      const prevCount = doctor.reviewCount || 0;
      const prevTotal = (doctor.rating || 0) * prevCount;
      const nextCount = prevCount + 1;
      const nextRating = Number(((prevTotal + reviewEntry.rating) / nextCount).toFixed(2));
      doctor.reviewCount = nextCount;
      doctor.rating = nextRating;
      await doctor.save(session ? { session } : undefined);
    }

    await recordAuditLog({
      actorId: actor.userId,
      actorRole: actor.role,
      actorEmail: actor.email,
      action: 'appointment.reviewed',
      resourceType: 'Appointment',
      resourceId: appointmentId,
      ipAddress: input.ipAddress,
      metadata: { doctorId: existing.doctorId.toString(), rating: reviewEntry.rating },
      session,
    });

    return updatedAppt;
  });

  await invalidateDoctorScheduleCache(existing.doctorId.toString());
  const [dto] = await hydrateAppointments([updated]);
  return dto;
}

export async function updateAppointmentMeetingLink(
  appointmentId: string,
  actor: AuthenticatedActor,
  input: { meetingLink?: string; resetToAuto?: boolean; ipAddress?: string }
): Promise<AppointmentDTO> {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw new AppError('Invalid appointment ID.', 400, 'INVALID_ID');
  }

  if (actor.role !== 'doctor' && actor.role !== 'admin') {
    throw new AppError('Only clinicians can update video call links.', 403, 'FORBIDDEN');
  }

  const existing = await Appointment.findById(appointmentId);
  if (!existing) {
    throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');
  }

  let resolvedDoctorProfileId = actor.doctorProfileId;
  if (actor.role === 'doctor' && !resolvedDoctorProfileId) {
    const dp = await DoctorProfile.findOne({ userId: actor.userId }).select('_id').lean();
    resolvedDoctorProfileId = dp?._id.toString();
  }
  assertActorCanAccessAppointment(existing, {
    ...actor,
    doctorProfileId: resolvedDoctorProfileId,
  });

  if (existing.visitType !== 'video') {
    throw new AppError(
      'In-person clinic visits do not support video consultation links.',
      400,
      'IN_PERSON_NO_VIDEO_LINK'
    );
  }

  if (existing.paymentStatus !== 'paid') {
    throw new AppError(
      'Video call link cannot be activated until consultation payment succeeds.',
      402,
      'PAYMENT_REQUIRED'
    );
  }

  const now = new Date();
  if (
    !['pending', 'confirmed'].includes(existing.status) ||
    existing.scheduledEndUtc.getTime() <= now.getTime()
  ) {
    throw new AppError(
      'Cannot attach or modify a video link after the consultation window has ended.',
      409,
      'MEETING_WINDOW_ENDED'
    );
  }

  const nextVideoFields = buildVideoRoomFields({
    appointmentCode: existing.appointmentCode,
    scheduledStartUtc: existing.scheduledStartUtc,
    scheduledEndUtc: existing.scheduledEndUtc,
    customUrl: input.resetToAuto ? undefined : input.meetingLink,
  });

  const updated = await Appointment.findByIdAndUpdate(
    appointmentId,
    {
      $set: nextVideoFields,
      $unset: { meetingRemovedAt: 1 },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError('Appointment not found.', 404, 'APPOINTMENT_NOT_FOUND');
  }

  await recordAuditLog({
    actorId: actor.userId,
    actorRole: actor.role,
    actorEmail: actor.email,
    action: 'appointment.meeting_link_updated',
    resourceType: 'Appointment',
    resourceId: updated._id.toString(),
    ipAddress: input.ipAddress,
    metadata: {
      provider: nextVideoFields.meetingProvider,
      resetToAuto: Boolean(input.resetToAuto),
    },
  });

  const [dto] = await hydrateAppointments([updated]);
  return dto;
}
