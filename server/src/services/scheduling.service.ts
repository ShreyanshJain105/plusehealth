import { AppError } from '../config/db.js';
import { cacheManager } from '../config/redis.js';
import { Appointment, DoctorProfile, type IDoctorProfile } from '../models/index.js';
import type {
  DoctorScheduleDayDTO,
  SlotAvailabilityState,
  TimeSlotDTO,
  WorkingShift,
} from '../types/contracts.js';

function timeToMinutes(hhmm: string): number {
  const [hh, mm] = hhmm.split(':').map(Number);
  return hh * 60 + mm;
}

function minutesToTime(totalMinutes: number): string {
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function getDatePartsInTimezone(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateStr: string;
  weekday: number;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  const hour = Number(map.hour) === 24 ? 0 : Number(map.hour);
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);

  return {
    year,
    month,
    day,
    hour,
    minute: Number(map.minute),
    second: Number(map.second),
    dateStr: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    weekday: weekdayMap[map.weekday] ?? 0,
  };
}

/**
 * Converts a wall-clock YYYY-MM-DD + HH:mm in a given IANA timezone to exact UTC Date.
 */
export function zonedDateTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = timeStr.split(':').map(Number);

  const utcGuessMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let candidate = new Date(utcGuessMs);

  // Two-pass fixed-point adjustment handles DST transitions cleanly
  for (let i = 0; i < 2; i += 1) {
    const tzParts = getDatePartsInTimezone(candidate, timeZone);
    const asUtcMs = Date.UTC(
      tzParts.year,
      tzParts.month - 1,
      tzParts.day,
      tzParts.hour,
      tzParts.minute,
      0,
      0
    );
    const diffMs = utcGuessMs - asUtcMs;
    if (diffMs === 0) break;
    candidate = new Date(candidate.getTime() + diffMs);
  }

  return candidate;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return d.toISOString().slice(0, 10);
}

export async function sweepExpiredHolds(doctorId?: string): Promise<number> {
  const now = new Date();
  const filter: Record<string, unknown> = {
    status: 'held',
    holdExpiresAt: { $lte: now },
  };
  if (doctorId) {
    filter.doctorId = doctorId;
  }

  const expiredDocs = await Appointment.find(filter).select('doctorId date').lean();
  if (expiredDocs.length === 0) return 0;

  const result = await Appointment.updateMany(filter, {
    $set: {
      status: 'cancelled',
      cancellationReason: 'Temporary slot hold expired before confirmation.',
    },
  });

  const uniqueKeys = new Set(expiredDocs.map((d) => `schedule:${d.doctorId.toString()}:${d.date}`));
  await Promise.all([...uniqueKeys].map((key) => cacheManager.del(key)));

  return result.modifiedCount;
}

export async function invalidateDoctorScheduleCache(doctorId: string, date?: string): Promise<void> {
  if (date) {
    await cacheManager.del(`schedule:${doctorId}:${date}`);
  } else {
    await cacheManager.delByPrefix(`schedule:${doctorId}:`);
  }
  await Promise.all([
    cacheManager.delByPrefix('doctors:list:'),
    cacheManager.del(`doctor:analytics:${doctorId}`),
    cacheManager.del('admin:metrics'),
  ]);
}

export function buildRawSlotsForShift(
  shift: WorkingShift | undefined,
  slotDurationMinutes: number,
  bufferMinutes: number
): Array<{ timeSlot: string; endTime: string; isBreak: boolean }> {
  if (!shift || !shift.isAvailable) return [];

  const startMin = timeToMinutes(shift.startTime);
  const endMin = timeToMinutes(shift.endTime);
  const breakStartMin = shift.breakStart ? timeToMinutes(shift.breakStart) : null;
  const breakEndMin = shift.breakEnd ? timeToMinutes(shift.breakEnd) : null;
  const step = slotDurationMinutes + bufferMinutes;

  const results: Array<{ timeSlot: string; endTime: string; isBreak: boolean }> = [];
  for (let cursor = startMin; cursor + slotDurationMinutes <= endMin; cursor += step) {
    const slotEnd = cursor + slotDurationMinutes;
    const overlapsBreak =
      breakStartMin !== null &&
      breakEndMin !== null &&
      cursor < breakEndMin &&
      slotEnd > breakStartMin;

    results.push({
      timeSlot: minutesToTime(cursor),
      endTime: minutesToTime(slotEnd),
      isBreak: overlapsBreak,
    });
  }
  return results;
}

export async function getDoctorScheduleForDate(
  doctorId: string,
  dateStr: string,
  currentUserId?: string,
  options?: {
    preloadedDoctor?: Pick<
      IDoctorProfile,
      '_id' | 'timezone' | 'workingShifts' | 'blockedDates' | 'slotDurationMinutes' | 'bufferMinutes'
    >;
    skipHoldSweep?: boolean;
  }
): Promise<DoctorScheduleDayDTO> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new AppError('Date must be formatted as YYYY-MM-DD.', 400, 'INVALID_DATE');
  }

  if (!options?.skipHoldSweep) {
    await sweepExpiredHolds(doctorId);
  }

  const doctor =
    options?.preloadedDoctor ??
    (await DoctorProfile.findById(doctorId)
      .select('timezone workingShifts blockedDates slotDurationMinutes bufferMinutes')
      .lean());
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
  }

  if (doctor.blockedDates?.includes(dateStr)) {
    return {
      doctorId,
      date: dateStr,
      doctorTimezone: doctor.timezone,
      slots: [],
      summary: { totalSlots: 0, availableCount: 0, fastFilling: false },
    };
  }

  const noonUtc = zonedDateTimeToUtc(dateStr, '12:00', doctor.timezone);
  const { weekday } = getDatePartsInTimezone(noonUtc, doctor.timezone);
  const shift = doctor.workingShifts.find((s) => s.dayOfWeek === weekday);

  const rawSlots = buildRawSlotsForShift(
    shift,
    doctor.slotDurationMinutes || 30,
    doctor.bufferMinutes || 0
  );

  if (rawSlots.length === 0) {
    return {
      doctorId,
      date: dateStr,
      doctorTimezone: doctor.timezone,
      slots: [],
      summary: { totalSlots: 0, availableCount: 0, fastFilling: false },
    };
  }

  const cacheKey = `schedule:${doctorId}:${dateStr}`;
  type CachedAppointmentSlot = {
    timeSlot: string;
    status: string;
    patientId: string;
    holdExpiresAt?: string;
  };

  let activeSlots = await cacheManager.getJson<CachedAppointmentSlot[]>(cacheKey);
  if (!activeSlots) {
    const docs = await Appointment.find({
      doctorId,
      date: dateStr,
      status: { $in: ['held', 'pending', 'confirmed', 'completed'] },
    })
      .select('timeSlot status patientId holdExpiresAt')
      .lean();

    activeSlots = docs.map((d) => ({
      timeSlot: d.timeSlot,
      status: d.status,
      patientId: d.patientId.toString(),
      holdExpiresAt: d.holdExpiresAt?.toISOString(),
    }));
    await cacheManager.setJson(cacheKey, activeSlots, 15_000);
  }

  const activeBySlot = new Map(activeSlots.map((a) => [a.timeSlot, a]));
  const nowMs = Date.now();

  const preliminary = rawSlots
    .filter((s) => !s.isBreak)
    .map((slot) => {
      const startUtc = zonedDateTimeToUtc(dateStr, slot.timeSlot, doctor.timezone);
      const endUtc = zonedDateTimeToUtc(dateStr, slot.endTime, doctor.timezone);
      const occupied = activeBySlot.get(slot.timeSlot);

      let state: SlotAvailabilityState = 'available';
      let heldByCurrentUser = false;
      let holdExpiresAt: string | undefined;

      if (startUtc.getTime() <= nowMs + 60_000) {
        state = 'past';
      } else if (occupied) {
        if (occupied.status === 'held') {
          state = 'held';
          heldByCurrentUser = Boolean(currentUserId && occupied.patientId === currentUserId);
          holdExpiresAt = occupied.holdExpiresAt;
        } else {
          state = 'booked';
        }
      }

      return {
        timeSlot: slot.timeSlot,
        endTime: slot.endTime,
        isoStartUtc: startUtc.toISOString(),
        isoEndUtc: endUtc.toISOString(),
        status: state,
        heldByCurrentUser,
        holdExpiresAt,
      };
    });

  const bookableCount = preliminary.filter((s) => s.status !== 'past').length;
  const availableCount = preliminary.filter((s) => s.status === 'available').length;
  const isFastFilling =
    availableCount > 0 && (availableCount <= 3 || (bookableCount > 0 && availableCount / bookableCount <= 0.35));

  const slots: TimeSlotDTO[] = preliminary.map((slot) => ({
    ...slot,
    status: slot.status === 'available' && isFastFilling ? 'fast-filling' : slot.status,
    remainingInDayWindow: availableCount,
  }));

  return {
    doctorId,
    date: dateStr,
    doctorTimezone: doctor.timezone,
    slots,
    summary: {
      totalSlots: bookableCount,
      availableCount,
      fastFilling: isFastFilling,
    },
  };
}

export async function findNextAvailableSlotForDoctor(
  doctor: Pick<
    IDoctorProfile,
    '_id' | 'timezone' | 'workingShifts' | 'blockedDates' | 'slotDurationMinutes' | 'bufferMinutes'
  >,
  horizonDays = 10
): Promise<{ date: string; timeSlot: string; isoStartUtc: string } | null> {
  const doctorId = doctor._id.toString();
  const todayInClinic = getDatePartsInTimezone(new Date(), doctor.timezone).dateStr;
  const blockedSet = new Set(doctor.blockedDates ?? []);
  const shiftByWeekday = new Map(doctor.workingShifts.map((s) => [s.dayOfWeek, s]));

  // Pre-filter candidate working dates before touching MongoDB
  const candidateDays: Array<{
    date: string;
    rawSlots: Array<{ timeSlot: string; endTime: string; isBreak: boolean }>;
  }> = [];

  for (let offset = 0; offset < horizonDays; offset += 1) {
    const candidateDate = addDaysToDateStr(todayInClinic, offset);
    if (blockedSet.has(candidateDate)) continue;

    const noonUtc = zonedDateTimeToUtc(candidateDate, '12:00', doctor.timezone);
    const { weekday } = getDatePartsInTimezone(noonUtc, doctor.timezone);
    const shift = shiftByWeekday.get(weekday);
    const rawSlots = buildRawSlotsForShift(
      shift,
      doctor.slotDurationMinutes || 30,
      doctor.bufferMinutes || 0
    );
    if (rawSlots.some((s) => !s.isBreak)) {
      candidateDays.push({ date: candidateDate, rawSlots });
    }
  }

  if (candidateDays.length === 0) return null;

  await sweepExpiredHolds(doctorId);

  // Batch-check which candidate dates aren't yet cached, and load all uncached days in ONE query
  const candidateDates = candidateDays.map((d) => d.date);
  const cachedByDate = new Map<string, Set<string>>();
  const missingDates: string[] = [];

  await Promise.all(
    candidateDates.map(async (date) => {
      const cached = await cacheManager.getJson<Array<{ timeSlot: string }>>(
        `schedule:${doctorId}:${date}`
      );
      if (cached) {
        cachedByDate.set(date, new Set(cached.map((c) => c.timeSlot)));
      } else {
        missingDates.push(date);
      }
    })
  );

  if (missingDates.length > 0) {
    const activeDocs = await Appointment.find({
      doctorId,
      date: { $in: missingDates },
      status: { $in: ['held', 'pending', 'confirmed', 'completed'] },
    })
      .select('date timeSlot status patientId holdExpiresAt')
      .lean();

    const grouped = new Map<
      string,
      Array<{ timeSlot: string; status: string; patientId: string; holdExpiresAt?: string }>
    >();
    for (const date of missingDates) {
      grouped.set(date, []);
    }
    for (const doc of activeDocs) {
      grouped.get(doc.date)?.push({
        timeSlot: doc.timeSlot,
        status: doc.status,
        patientId: doc.patientId.toString(),
        holdExpiresAt: doc.holdExpiresAt?.toISOString(),
      });
    }

    await Promise.all(
      missingDates.map(async (date) => {
        const list = grouped.get(date) ?? [];
        cachedByDate.set(date, new Set(list.map((c) => c.timeSlot)));
        await cacheManager.setJson(`schedule:${doctorId}:${date}`, list, 15_000);
      })
    );
  }

  const nowMs = Date.now();
  for (const day of candidateDays) {
    const occupiedSet = cachedByDate.get(day.date) ?? new Set<string>();
    for (const slot of day.rawSlots) {
      if (slot.isBreak || occupiedSet.has(slot.timeSlot)) continue;
      const startUtc = zonedDateTimeToUtc(day.date, slot.timeSlot, doctor.timezone);
      if (startUtc.getTime() > nowMs + 60_000) {
        return {
          date: day.date,
          timeSlot: slot.timeSlot,
          isoStartUtc: startUtc.toISOString(),
        };
      }
    }
  }

  return null;
}

export async function updateDoctorScheduleSettings(
  doctorProfileId: string,
  payload: {
    timezone?: string;
    slotDurationMinutes?: number;
    bufferMinutes?: number;
    workingShifts?: WorkingShift[];
    blockedDates?: string[];
  }
) {
  const doctor = await DoctorProfile.findById(doctorProfileId);
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
  }

  if (payload.timezone) doctor.timezone = payload.timezone;
  if (payload.slotDurationMinutes !== undefined) {
    doctor.slotDurationMinutes = payload.slotDurationMinutes;
  }
  if (payload.bufferMinutes !== undefined) {
    doctor.bufferMinutes = payload.bufferMinutes;
  }
  if (payload.workingShifts) {
    doctor.workingShifts = payload.workingShifts;
  }
  if (payload.blockedDates) {
    doctor.blockedDates = payload.blockedDates;
  }

  await doctor.save();
  await invalidateDoctorScheduleCache(doctorProfileId);
  return doctor;
}
