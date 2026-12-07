import type { Response } from 'express';
import mongoose from 'mongoose';
import { AppError } from '../config/db.js';
import {
  Appointment,
  AuditLog,
  DoctorProfile,
  Prescription,
  User,
} from '../models/index.js';
import { recordAuditLog, serializeAuditLog } from '../services/audit.service.js';
import { invalidateDoctorScheduleCache } from '../services/scheduling.service.js';
import type {
  AdminMetricsDTO,
  AppointmentStatus,
  AuthenticatedRequest,
  VerificationStatus,
} from '../types/contracts.js';
import { getParam, sendSuccess } from '../utils/http.js';
import { serializeDoctorProfile } from '../utils/serializers.js';
import type { AuditLogsQuery, VerifyDoctorBody } from '../validators/schemas.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function getAdminMetrics(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const todayUtc = new Date().toISOString().slice(0, 10);
  const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [
    totalUsers,
    totalPatients,
    totalDoctors,
    verifiedDoctors,
    pendingDoctors,
    statusAgg,
    totalPrescriptions,
    todayAppointments,
    revenueAgg,
    recentAuditFailures,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'patient' }),
    DoctorProfile.countDocuments(),
    DoctorProfile.countDocuments({ verificationStatus: 'verified' }),
    DoctorProfile.countDocuments({ verificationStatus: 'pending' }),
    Appointment.aggregate<{ _id: AppointmentStatus; count: number }>([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Prescription.countDocuments(),
    Appointment.countDocuments({
      date: todayUtc,
      status: { $in: ['pending', 'confirmed', 'completed'] },
    }),
    Appointment.aggregate<{ total: number }>([
      { $match: { status: { $in: ['pending', 'confirmed', 'completed'] } } },
      { $group: { _id: null, total: { $sum: '$consultationFee' } } },
    ]),
    AuditLog.countDocuments({
      outcome: { $in: ['failure', 'blocked'] },
      createdAt: { $gte: last24h },
    }),
  ]);

  const appointmentsByStatus: Record<AppointmentStatus, number> = {
    held: 0,
    pending: 0,
    confirmed: 0,
    completed: 0,
    cancelled: 0,
  };

  for (const row of statusAgg) {
    if (row._id in appointmentsByStatus) {
      appointmentsByStatus[row._id] = row.count;
    }
  }

  const metrics: AdminMetricsDTO = {
    totalUsers,
    totalPatients,
    totalDoctors,
    verifiedDoctors,
    pendingDoctors,
    appointmentsByStatus,
    totalPrescriptions,
    todayAppointments,
    revenueProjected: revenueAgg[0]?.total ?? 0,
    recentAuditFailures,
  };

  sendSuccess(res, metrics);
}

export async function listAdminDoctors(req: AuthenticatedRequest, res: Response): Promise<void> {
  const status = req.query.status as VerificationStatus | undefined;
  const filter: Record<string, unknown> = {};
  if (status) {
    filter.verificationStatus = status;
  }

  const doctors = await DoctorProfile.find(filter).sort({ createdAt: -1 }).lean();
  const userIds = doctors.map((d) => d.userId);
  const users = await User.find({ _id: { $in: userIds } }).lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  const payload = doctors.map((doc) =>
    serializeDoctorProfile(doc, userMap.get(doc.userId.toString()) ?? null)
  );

  sendSuccess(res, payload);
}

export async function verifyDoctor(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const doctor = await DoctorProfile.findById(getParam(req, 'id'));
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
  }

  const body = req.body as VerifyDoctorBody;
  const previousStatus = doctor.verificationStatus;

  doctor.verificationStatus = body.status;
  if (body.notes !== undefined) {
    doctor.verificationNotes = body.notes;
  }

  if (body.status === 'verified') {
    doctor.verifiedAt = new Date();
    doctor.verifiedBy = new mongoose.Types.ObjectId(req.auth.userId);
  } else {
    doctor.verifiedAt = undefined;
    doctor.verifiedBy = undefined;
  }

  await doctor.save();
  await invalidateDoctorScheduleCache(doctor._id.toString());

  const user = await User.findById(doctor.userId).lean();

  await recordAuditLog({
    actorId: req.auth.userId,
    actorRole: req.auth.role,
    actorEmail: req.auth.email,
    action: `admin.doctor_${body.status}`,
    resourceType: 'DoctorProfile',
    resourceId: doctor._id.toString(),
    ipAddress: req.ip,
    metadata: {
      previousStatus,
      newStatus: body.status,
      notes: body.notes,
    },
  });

  sendSuccess(res, serializeDoctorProfile(doctor, user), {
    message: `Doctor verification status updated to '${body.status}'.`,
  });
}

export async function listAuditLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = req.query as unknown as AuditLogsQuery;
  const filter: Record<string, unknown> = {};

  if (query.action) {
    filter.action = new RegExp(escapeRegex(query.action), 'i');
  }
  if (query.outcome) {
    filter.outcome = query.outcome;
  }

  const logs = await AuditLog.find(filter)
    .sort({ createdAt: -1 })
    .limit(Number(query.limit) || 50)
    .lean();

  sendSuccess(
    res,
    logs.map((log) => serializeAuditLog(log))
  );
}
