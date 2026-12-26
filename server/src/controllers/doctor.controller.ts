import type { Response } from 'express';
import type { SortOrder } from 'mongoose';
import { AppError } from '../config/db.js';
import { cacheManager } from '../config/redis.js';
import { DoctorProfile, User } from '../models/index.js';
import { recordAuditLog } from '../services/audit.service.js';
import { getDoctorAnalytics } from '../services/doctorAnalytics.service.js';
import {
  findNextAvailableSlotForDoctor,
  getDatePartsInTimezone,
  getDoctorScheduleForDate,
  invalidateDoctorScheduleCache,
  updateDoctorScheduleSettings,
} from '../services/scheduling.service.js';
import type { AuthenticatedRequest, DoctorProfileDTO } from '../types/contracts.js';
import { getParam, sendSuccess } from '../utils/http.js';
import { serializeDoctorProfile } from '../utils/serializers.js';
import type {
  ListDoctorsQuery,
  UpdateDoctorProfileBody,
  UpdateDoctorScheduleBody,
} from '../validators/schemas.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getDoctorSort(sortBy: ListDoctorsQuery['sortBy']): Record<string, SortOrder> {
  switch (sortBy) {
    case 'fee_asc':
      return { consultationFee: 1, rating: -1 };
    case 'fee_desc':
      return { consultationFee: -1, rating: -1 };
    case 'experience':
      return { yearsOfExperience: -1, rating: -1 };
    case 'rating':
    default:
      return { rating: -1, reviewCount: -1 };
  }
}

export async function listDoctors(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = req.query as unknown as ListDoctorsQuery;
  const verifiedOnly = query.verifiedOnly !== 'false';

  const cacheKey = `doctors:list:${JSON.stringify({
    search: query.search || '',
    specialty: query.specialty || '',
    minFee: query.minFee ?? null,
    maxFee: query.maxFee ?? null,
    minRating: query.minRating ?? null,
    verifiedOnly,
    sortBy: query.sortBy,
  })}`;

  const cached = await cacheManager.getJson<{
    doctors: DoctorProfileDTO[];
    specialties: string[];
  }>(cacheKey);

  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
    sendSuccess(res, cached.doctors, {
      meta: {
        specialties: cached.specialties,
        total: cached.doctors.length,
      },
    });
    return;
  }

  const filter: Record<string, unknown> = {};
  if (verifiedOnly) {
    filter.verificationStatus = 'verified';
  }
  if (query.specialty && query.specialty.toLowerCase() !== 'all') {
    filter.specialty = new RegExp(`^${escapeRegex(query.specialty)}$`, 'i');
  }
  if (query.minFee !== undefined || query.maxFee !== undefined) {
    const feeFilter: Record<string, number> = {};
    if (query.minFee !== undefined) feeFilter.$gte = query.minFee;
    if (query.maxFee !== undefined) feeFilter.$lte = query.maxFee;
    filter.consultationFee = feeFilter;
  }
  if (query.minRating !== undefined) {
    filter.rating = { $gte: query.minRating };
  }

  const [doctorDocs, rawSpecialties] = await Promise.all([
    DoctorProfile.find(filter).sort(getDoctorSort(query.sortBy)).lean(),
    DoctorProfile.distinct('specialty', verifiedOnly ? { verificationStatus: 'verified' } : {}),
  ]);

  const userIds = doctorDocs.map((d) => d.userId);
  const users = await User.find({ _id: { $in: userIds }, isActive: true })
    .select('firstName lastName email phone avatarUrl timezone role isActive')
    .lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  const searchTerm = query.search?.trim().toLowerCase();
  const matchedDocs = doctorDocs.filter((doc) => {
    const user = userMap.get(doc.userId.toString());
    if (!user) return false;
    if (!searchTerm) return true;

    const haystack = [
      user.firstName,
      user.lastName,
      `${user.firstName} ${user.lastName}`,
      `Dr. ${user.firstName} ${user.lastName}`,
      doc.specialty,
      ...doc.subSpecialties,
      ...doc.qualifications,
      ...doc.languages,
      doc.clinicAddress,
      doc.bio,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(searchTerm);
  });

  const doctors = await Promise.all(
    matchedDocs.map(async (doc) => {
      const user = userMap.get(doc.userId.toString()) ?? null;
      const nextAvailableSlot = await findNextAvailableSlotForDoctor(doc);
      return serializeDoctorProfile(doc, user, nextAvailableSlot);
    })
  );

  const specialties = rawSpecialties
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .sort((a, b) => a.localeCompare(b));

  await cacheManager.setJson(cacheKey, { doctors, specialties }, 20_000);
  res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');

  sendSuccess(res, doctors, {
    meta: {
      specialties,
      total: doctors.length,
    },
  });
}

export async function getDoctorById(req: AuthenticatedRequest, res: Response): Promise<void> {
  const doctorId = getParam(req, 'id');
  const doctor = await DoctorProfile.findById(doctorId).lean();
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
  }

  const [user, nextAvailableSlot] = await Promise.all([
    User.findById(doctor.userId)
      .select('firstName lastName email phone avatarUrl timezone role isActive')
      .lean(),
    findNextAvailableSlotForDoctor(doctor),
  ]);

  sendSuccess(res, serializeDoctorProfile(doctor, user, nextAvailableSlot));
}

export async function getDoctorSlots(req: AuthenticatedRequest, res: Response): Promise<void> {
  const doctorId = getParam(req, 'id');
  let dateStr = typeof req.query.date === 'string' ? req.query.date : undefined;
  let preloadedDoctor:
    | {
        _id: import('mongoose').Types.ObjectId;
        timezone: string;
        workingShifts: import('../types/contracts.js').WorkingShift[];
        blockedDates: string[];
        slotDurationMinutes: number;
        bufferMinutes: number;
      }
    | undefined;

  if (!dateStr) {
    const doctor = await DoctorProfile.findById(doctorId)
      .select('timezone workingShifts blockedDates slotDurationMinutes bufferMinutes')
      .lean();
    if (!doctor) {
      throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
    }
    preloadedDoctor = doctor;
    dateStr = getDatePartsInTimezone(new Date(), doctor.timezone).dateStr;
  }

  const schedule = await getDoctorScheduleForDate(doctorId, dateStr, req.auth?.userId, {
    preloadedDoctor,
  });
  sendSuccess(res, schedule);
}

async function resolveDoctorProfileIdForRequest(
  req: AuthenticatedRequest
): Promise<string> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }
  let doctorProfileId = req.auth.doctorProfileId;
  if (!doctorProfileId) {
    const dp = await DoctorProfile.findOne({ userId: req.auth.userId }).select('_id').lean();
    doctorProfileId = dp?._id.toString();
  }
  if (!doctorProfileId) {
    throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
  }
  return doctorProfileId;
}

export async function getMyAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
  const doctorProfileId = await resolveDoctorProfileIdForRequest(req);
  const analytics = await getDoctorAnalytics(doctorProfileId);
  sendSuccess(res, analytics);
}

export async function updateMySchedule(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const doctorProfileId = await resolveDoctorProfileIdForRequest(req);

  const body = req.body as UpdateDoctorScheduleBody;
  const updated = await updateDoctorScheduleSettings(doctorProfileId, body);
  const [user, nextAvailableSlot] = await Promise.all([
    User.findById(req.auth.userId).lean(),
    findNextAvailableSlotForDoctor(updated),
  ]);

  await recordAuditLog({
    actorId: req.auth.userId,
    actorRole: req.auth.role,
    actorEmail: req.auth.email,
    action: 'doctor.schedule_updated',
    resourceType: 'DoctorProfile',
    resourceId: updated._id.toString(),
    ipAddress: req.ip,
    metadata: {
      timezone: updated.timezone,
      slotDurationMinutes: updated.slotDurationMinutes,
      blockedDatesCount: updated.blockedDates.length,
    },
  });

  sendSuccess(res, serializeDoctorProfile(updated, user, nextAvailableSlot), {
    message: 'Schedule settings updated.',
  });
}

export async function updateMyProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const [doctor, user] = await Promise.all([
    DoctorProfile.findOne({ userId: req.auth.userId }),
    User.findById(req.auth.userId),
  ]);

  if (!doctor || !user) {
    throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
  }

  const body = req.body as UpdateDoctorProfileBody;

  if (body.specialty !== undefined) doctor.specialty = body.specialty;
  if (body.subSpecialties !== undefined) doctor.subSpecialties = body.subSpecialties;
  if (body.qualifications !== undefined) doctor.qualifications = body.qualifications;
  if (body.yearsOfExperience !== undefined) doctor.yearsOfExperience = body.yearsOfExperience;
  if (body.consultationFee !== undefined) doctor.consultationFee = body.consultationFee;
  if (body.bio !== undefined) doctor.bio = body.bio;
  if (body.languages !== undefined) doctor.languages = body.languages;
  if (body.clinicAddress !== undefined) doctor.clinicAddress = body.clinicAddress;
  if (body.timezone !== undefined) {
    doctor.timezone = body.timezone;
    user.timezone = body.timezone;
  }
  if (body.phone !== undefined) {
    user.phone = body.phone;
  }

  await Promise.all([doctor.save(), user.save()]);
  await invalidateDoctorScheduleCache(doctor._id.toString());

  const nextAvailableSlot = await findNextAvailableSlotForDoctor(doctor);

  await recordAuditLog({
    actorId: req.auth.userId,
    actorRole: req.auth.role,
    actorEmail: req.auth.email,
    action: 'doctor.profile_updated',
    resourceType: 'DoctorProfile',
    resourceId: doctor._id.toString(),
    ipAddress: req.ip,
  });

  sendSuccess(res, serializeDoctorProfile(doctor, user, nextAvailableSlot), {
    message: 'Doctor profile updated.',
  });
}
