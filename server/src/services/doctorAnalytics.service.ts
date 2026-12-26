import { AppError } from '../config/db.js';
import { cacheManager } from '../config/redis.js';
import { Appointment, DoctorProfile, User } from '../models/index.js';
import type {
  AppointmentPaymentStatus,
  AppointmentStatus,
  DoctorAnalyticsDTO,
  DoctorAnalyticsDailyPointDTO,
  DoctorAnalyticsWindowDTO,
  DoctorPayoutLedgerEntryDTO,
} from '../types/contracts.js';
import { calculatePlatformFeeBreakdown, PLATFORM_FEE_RATE } from './payment.service.js';
import { addDaysToDateStr, getDatePartsInTimezone } from './scheduling.service.js';

interface AnalyticsAppointmentRow {
  status: AppointmentStatus;
  paymentStatus?: AppointmentPaymentStatus;
  consultationFee: number;
  date: string;
}

function formatShortClinicDay(dateStr: string): string {
  const noonUtc = new Date(`${dateStr}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(noonUtc);
}

function accumulateAnalyticsWindow(
  appointments: ReadonlyArray<AnalyticsAppointmentRow>
): DoctorAnalyticsWindowDTO {
  let totalBookings = 0;
  let completedCount = 0;
  let confirmedCount = 0;
  let pendingCount = 0;
  let cancelledCount = 0;
  let paidBookingsCount = 0;
  let grossEarnings = 0;
  let platformFeeDeducted = 0;
  let netEarnings = 0;
  let refundedAmount = 0;

  for (const appt of appointments) {
    totalBookings += 1;

    if (appt.status === 'completed') completedCount += 1;
    else if (appt.status === 'confirmed') confirmedCount += 1;
    else if (appt.status === 'pending') pendingCount += 1;
    else if (appt.status === 'cancelled') cancelledCount += 1;

    if (appt.paymentStatus === 'paid') {
      paidBookingsCount += 1;
      const breakdown = calculatePlatformFeeBreakdown(appt.consultationFee);
      grossEarnings += appt.consultationFee;
      platformFeeDeducted += breakdown.platformFeeAmount;
      netEarnings += breakdown.doctorNetAmount;
    } else if (appt.paymentStatus === 'refunded') {
      refundedAmount += appt.consultationFee;
    }
  }

  return {
    totalBookings,
    completedCount,
    confirmedCount,
    pendingCount,
    cancelledCount,
    paidBookingsCount,
    grossEarnings,
    platformFeeDeducted,
    netEarnings,
    refundedAmount,
  };
}

/**
 * Computes time-windowed consultation volume, gross revenue, platform fee deductions (12%),
 * net doctor payout, 7-day trend series, and recent settlement ledger in the doctor's clinic timezone.
 */
export async function getDoctorAnalytics(doctorProfileId: string): Promise<DoctorAnalyticsDTO> {
  const cacheKey = `doctor:analytics:${doctorProfileId}`;
  const cached = await cacheManager.getJson<DoctorAnalyticsDTO>(cacheKey);
  if (cached) {
    return cached;
  }

  const doctor = await DoctorProfile.findById(doctorProfileId)
    .select('timezone currency consultationFee')
    .lean();
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
  }

  const clinicTimezone = doctor.timezone || 'Asia/Kolkata';
  const todayStr = getDatePartsInTimezone(new Date(), clinicTimezone).dateStr;
  const last7StartStr = addDaysToDateStr(todayStr, -6);
  const currentMonthPrefix = todayStr.slice(0, 7);

  const allAppointments = await Appointment.find({
    doctorId: doctor._id,
    status: { $ne: 'held' },
  })
    .select(
      'appointmentCode status paymentStatus paymentMethodType consultationFee date timeSlot scheduledStartUtc visitType patientId'
    )
    .sort({ scheduledStartUtc: -1 })
    .lean();

  const todayList: AnalyticsAppointmentRow[] = [];
  const last7List: AnalyticsAppointmentRow[] = [];
  const thisMonthList: AnalyticsAppointmentRow[] = [];
  const byDateMap = new Map<string, AnalyticsAppointmentRow[]>();

  for (const appt of allAppointments) {
    if (appt.date === todayStr) {
      todayList.push(appt);
    }
    if (appt.date >= last7StartStr && appt.date <= todayStr) {
      last7List.push(appt);
      const dayBucket = byDateMap.get(appt.date);
      if (dayBucket) {
        dayBucket.push(appt);
      } else {
        byDateMap.set(appt.date, [appt]);
      }
    }
    if (appt.date.startsWith(currentMonthPrefix)) {
      thisMonthList.push(appt);
    }
  }

  const today = accumulateAnalyticsWindow(todayList);
  const last7Days = accumulateAnalyticsWindow(last7List);
  const thisMonth = accumulateAnalyticsWindow(thisMonthList);
  const allTime = accumulateAnalyticsWindow(allAppointments);

  const nonCancelledCount = allTime.totalBookings - allTime.cancelledCount;
  const completionRatePercent =
    nonCancelledCount > 0 ? Math.round((allTime.completedCount / nonCancelledCount) * 100) : 0;

  const averageConsultationFee =
    allTime.paidBookingsCount > 0
      ? Math.round(allTime.grossEarnings / allTime.paidBookingsCount)
      : doctor.consultationFee;

  // Build 7-day ascending trend series in O(1) lookup per day
  const dailyTrend: DoctorAnalyticsDailyPointDTO[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dayDate = addDaysToDateStr(todayStr, offset);
    const dayAppts = byDateMap.get(dayDate) ?? [];
    const dayWindow = accumulateAnalyticsWindow(dayAppts);
    dailyTrend.push({
      date: dayDate,
      label: formatShortClinicDay(dayDate),
      totalBookings: dayWindow.totalBookings,
      completedCount: dayWindow.completedCount,
      grossEarnings: dayWindow.grossEarnings,
      platformFeeDeducted: dayWindow.platformFeeDeducted,
      netEarnings: dayWindow.netEarnings,
    });
  }

  const ledgerSlice = allAppointments.slice(0, 50);
  const patientIds = [...new Set(ledgerSlice.map((a) => a.patientId.toString()))];
  const patients =
    patientIds.length > 0
      ? await User.find({ _id: { $in: patientIds } })
          .select('firstName lastName')
          .lean()
      : [];
  const patientNameMap = new Map(
    patients.map((u) => [u._id.toString(), `${u.firstName} ${u.lastName}`.trim()])
  );

  const recentLedger: DoctorPayoutLedgerEntryDTO[] = ledgerSlice.map((appt) => {
    const isPaid = appt.paymentStatus === 'paid';
    const breakdown = isPaid
      ? calculatePlatformFeeBreakdown(appt.consultationFee)
      : { platformFeeRate: PLATFORM_FEE_RATE, platformFeeAmount: 0, doctorNetAmount: 0 };

    return {
      appointmentId: appt._id.toString(),
      appointmentCode: appt.appointmentCode,
      date: appt.date,
      timeSlot: appt.timeSlot,
      scheduledStartUtc: appt.scheduledStartUtc.toISOString(),
      patientName: patientNameMap.get(appt.patientId.toString()) || 'Patient',
      visitType: appt.visitType,
      appointmentStatus: appt.status,
      paymentStatus: appt.paymentStatus ?? 'unpaid',
      paymentMethodType: appt.paymentMethodType,
      paymentIntentId: appt.paymentIntentId,
      receiptPdfUrl: appt.paymentIntentId
        ? `/api/payments/${appt.paymentIntentId}/receipt/pdf`
        : undefined,
      grossAmount: isPaid ? appt.consultationFee : 0,
      platformFeeRate: PLATFORM_FEE_RATE,
      platformFeeDeducted: breakdown.platformFeeAmount,
      netEarnings: breakdown.doctorNetAmount,
    };
  });

  const analyticsPayload: DoctorAnalyticsDTO = {
    doctorId: doctor._id.toString(),
    clinicTimezone,
    currency: doctor.currency || 'INR',
    platformFeeRate: PLATFORM_FEE_RATE,
    today,
    last7Days,
    thisMonth,
    allTime,
    completionRatePercent,
    averageConsultationFee,
    dailyTrend,
    recentLedger,
  };

  await cacheManager.setJson(cacheKey, analyticsPayload, 15_000);
  return analyticsPayload;
}
