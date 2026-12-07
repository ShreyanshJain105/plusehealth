import type { Response } from 'express';
import { AppError } from '../config/db.js';
import { DoctorProfile } from '../models/index.js';
import {
  bookAppointment,
  getAppointmentByIdForActor,
  holdAppointmentSlot,
  listAppointmentsForActor,
  rescheduleAppointment,
  submitAppointmentReview,
  transitionAppointmentStatus,
  updateAppointmentMeetingLink,
} from '../services/appointment.service.js';
import type { AuthenticatedActor, AuthenticatedRequest } from '../types/contracts.js';
import { getParam, sendSuccess } from '../utils/http.js';
import type {
  BookAppointmentBody,
  HoldAppointmentBody,
  ListAppointmentsQuery,
} from '../validators/schemas.js';

async function resolveDoctorActor(actor: AuthenticatedActor): Promise<AuthenticatedActor> {
  if (actor.role !== 'doctor' || actor.doctorProfileId) {
    return actor;
  }
  const dp = await DoctorProfile.findOne({ userId: actor.userId }).select('_id').lean();
  return {
    ...actor,
    doctorProfileId: dp?._id.toString(),
  };
}

export async function holdSlot(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }
  const body = req.body as HoldAppointmentBody;

  const held = await holdAppointmentSlot({
    patientId: req.auth.userId,
    doctorId: body.doctorId,
    date: body.date,
    timeSlot: body.timeSlot,
    patientTimezone: body.patientTimezone,
    visitType: body.visitType,
    ipAddress: req.ip,
  });

  sendSuccess(res, held, {
    statusCode: 201,
    message: 'Appointment slot held temporarily.',
  });
}

export interface BookAppointmentBodyWithPayment extends BookAppointmentBody {
  paymentIntentId?: string;
}

export async function createAppointment(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }
  const body = req.body as BookAppointmentBodyWithPayment;

  const appointment = await bookAppointment({
    patientId: req.auth.userId,
    doctorId: body.doctorId,
    date: body.date,
    timeSlot: body.timeSlot,
    patientTimezone: body.patientTimezone,
    visitType: body.visitType,
    intake: body.intake,
    holdAppointmentId: body.holdAppointmentId,
    paymentIntentId: body.paymentIntentId,
    ipAddress: req.ip,
  });

  sendSuccess(res, appointment, {
    statusCode: 201,
    message: 'Appointment booked successfully.',
  });
}

export async function listAppointments(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const query = req.query as unknown as ListAppointmentsQuery;
  const actor = await resolveDoctorActor(req.auth);
  const appointments = await listAppointmentsForActor(actor, {
    status: query.status,
    date: query.date,
  });

  sendSuccess(res, appointments);
}

export async function getAppointment(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const actor = await resolveDoctorActor(req.auth);
  const appointment = await getAppointmentByIdForActor(getParam(req, 'id'), actor);
  sendSuccess(res, appointment);
}

export async function approveAppointment(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const { doctorNotes } = (req.body || {}) as { doctorNotes?: string };
  const actor = await resolveDoctorActor(req.auth);
  const appointment = await transitionAppointmentStatus(getParam(req, 'id'), actor, 'approve', {
    doctorNotes,
    ipAddress: req.ip,
  });

  sendSuccess(res, appointment, { message: 'Appointment approved.' });
}

export async function completeAppointment(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const { doctorNotes } = (req.body || {}) as { doctorNotes?: string };
  const actor = await resolveDoctorActor(req.auth);
  const appointment = await transitionAppointmentStatus(getParam(req, 'id'), actor, 'complete', {
    doctorNotes,
    ipAddress: req.ip,
  });

  sendSuccess(res, appointment, { message: 'Appointment marked as completed.' });
}

export async function cancelAppointment(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const { reason } = (req.body || {}) as { reason?: string };
  const actor = await resolveDoctorActor(req.auth);
  const appointment = await transitionAppointmentStatus(getParam(req, 'id'), actor, 'cancel', {
    reason,
    ipAddress: req.ip,
  });

  sendSuccess(res, appointment, { message: 'Appointment cancelled.' });
}

export async function rescheduleAppointmentHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const { newDate, newTimeSlot, patientTimezone } = req.body as {
    newDate: string;
    newTimeSlot: string;
    patientTimezone?: string;
  };

  const actor = await resolveDoctorActor(req.auth);
  const appointment = await rescheduleAppointment(getParam(req, 'id'), actor, {
    newDate,
    newTimeSlot,
    patientTimezone,
    ipAddress: req.ip,
  });

  sendSuccess(res, appointment, { message: 'Appointment rescheduled.' });
}

export async function reviewAppointmentHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const { rating, comment } = req.body as { rating: number; comment?: string };
  const appointment = await submitAppointmentReview(getParam(req, 'id'), req.auth, {
    rating,
    comment,
    ipAddress: req.ip,
  });

  sendSuccess(res, appointment, {
    statusCode: 201,
    message: 'Thank you for rating your consultation.',
  });
}

export async function updateMeetingLinkHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const { meetingLink, resetToAuto } = req.body as {
    meetingLink?: string;
    resetToAuto?: boolean;
  };

  const actor = await resolveDoctorActor(req.auth);
  const appointment = await updateAppointmentMeetingLink(getParam(req, 'id'), actor, {
    meetingLink,
    resetToAuto,
    ipAddress: req.ip,
  });

  sendSuccess(res, appointment, {
    message: resetToAuto
      ? 'Restored auto-generated Instant Meet room link.'
      : 'Updated time-scoped video consultation link.',
  });
}
