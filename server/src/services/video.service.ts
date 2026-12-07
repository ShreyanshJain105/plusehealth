import crypto from 'node:crypto';
import { Appointment, type IAppointment } from '../models/index.js';
import type { AppointmentVideoCallDTO, MeetingProvider } from '../types/contracts.js';

export const EARLY_CHECKIN_BUFFER_MS = 10 * 60 * 1000;

export const VIDEO_LINK_UNSET_FIELDS = {
  meetingLink: 1,
  meetingRoomCode: 1,
  meetingActiveFrom: 1,
  meetingExpiresAt: 1,
} as const;

const PROVIDER_LABELS: Record<MeetingProvider, string> = {
  jitsi: 'Instant Meet (Jitsi HD)',
  meet: 'Google Meet',
  zoom: 'Zoom Meeting',
  custom: 'Video Consultation Room',
};

export function detectMeetingProvider(urlStr: string): MeetingProvider {
  try {
    const hostname = new URL(urlStr).hostname.toLowerCase();
    if (hostname === 'zoom.us' || hostname.endsWith('.zoom.us')) return 'zoom';
    if (hostname === 'meet.google.com') return 'meet';
    if (hostname === 'meet.jit.si' || hostname.endsWith('.jit.si')) return 'jitsi';
    return 'custom';
  } catch {
    return 'custom';
  }
}

export function getProviderLabel(provider: MeetingProvider): string {
  return PROVIDER_LABELS[provider] ?? PROVIDER_LABELS.custom;
}

export interface VideoRoomPersistenceFields {
  meetingProvider: MeetingProvider;
  meetingRoomCode: string;
  meetingLink: string;
  meetingActiveFrom: Date;
  meetingExpiresAt: Date;
}

/**
 * Generates a unique, time-bounded meeting room URL shared identically by doctor and patient.
 * Defaults to Instant Jitsi Meet so links open live WebRTC rooms with zero external API keys,
 * while supporting custom Zoom/Google Meet URLs when configured by the clinician.
 */
export function buildVideoRoomFields(options: {
  appointmentCode: string;
  scheduledStartUtc: Date;
  scheduledEndUtc: Date;
  customUrl?: string;
}): VideoRoomPersistenceFields {
  const cleanCustomUrl = options.customUrl?.trim();

  if (cleanCustomUrl) {
    const provider = detectMeetingProvider(cleanCustomUrl);
    let roomCode = options.appointmentCode;
    try {
      const parsed = new URL(cleanCustomUrl);
      const lastSegment = parsed.pathname.split('/').filter(Boolean).pop();
      if (lastSegment) {
        roomCode = decodeURIComponent(lastSegment).slice(0, 80);
      }
    } catch {
      // Keep appointment code fallback
    }
    return {
      meetingProvider: provider,
      meetingRoomCode: roomCode,
      meetingLink: cleanCustomUrl,
      meetingActiveFrom: options.scheduledStartUtc,
      meetingExpiresAt: options.scheduledEndUtc,
    };
  }

  const safeCode = options.appointmentCode.replace(/[^A-Z0-9-]/gi, '');
  const entropy = crypto.randomBytes(3).toString('hex').toUpperCase();
  const roomCode = `PulseHealth-${safeCode}-${entropy}`;

  return {
    meetingProvider: 'jitsi',
    meetingRoomCode: roomCode,
    meetingLink: `https://meet.jit.si/${roomCode}`,
    meetingActiveFrom: options.scheduledStartUtc,
    meetingExpiresAt: options.scheduledEndUtc,
  };
}

/**
 * Removes expired, completed, or cancelled appointment video call links from MongoDB.
 */
export async function sweepExpiredMeetingLinks(doctorId?: string): Promise<number> {
  const now = new Date();
  const filter: Record<string, unknown> = {
    meetingLink: { $exists: true, $nin: [null, ''] },
    $or: [
      { scheduledEndUtc: { $lte: now } },
      { meetingExpiresAt: { $lte: now } },
      { status: { $in: ['completed', 'cancelled', 'held'] } },
    ],
  };

  if (doctorId) {
    filter.doctorId = doctorId;
  }

  const result = await Appointment.updateMany(filter, {
    $unset: VIDEO_LINK_UNSET_FIELDS,
    $set: { meetingRemovedAt: now },
  });

  return result.modifiedCount ?? 0;
}

/**
 * Computes time-aware video call metadata for API DTOs.
 * Never exposes `joinUrl` after booking end time or once completed/cancelled.
 */
export function buildAppointmentVideoCallDTO(
  appt: IAppointment,
  now: Date = new Date()
): AppointmentVideoCallDTO | undefined {
  if (appt.visitType !== 'video') {
    return undefined;
  }

  const activeFrom = appt.meetingActiveFrom ?? appt.scheduledStartUtc;
  const expiresAt = appt.meetingExpiresAt ?? appt.scheduledEndUtc;
  const isBookedAndPaid =
    appt.paymentStatus === 'paid' && (appt.status === 'pending' || appt.status === 'confirmed');

  if (appt.meetingLink && isBookedAndPaid && expiresAt.getTime() > now.getTime()) {
    const provider = appt.meetingProvider ?? detectMeetingProvider(appt.meetingLink);
    const isLive = now.getTime() >= activeFrom.getTime() - EARLY_CHECKIN_BUFFER_MS;

    return {
      provider,
      providerLabel: getProviderLabel(provider),
      roomCode: appt.meetingRoomCode || appt.appointmentCode,
      joinUrl: appt.meetingLink,
      activeFrom: activeFrom.toISOString(),
      expiresAt: expiresAt.toISOString(),
      status: isLive ? 'live' : 'scheduled',
    };
  }

  if (
    appt.meetingRemovedAt ||
    (appt.meetingLink &&
      (expiresAt.getTime() <= now.getTime() ||
        appt.status === 'completed' ||
        appt.status === 'cancelled'))
  ) {
    const provider = appt.meetingProvider ?? 'jitsi';
    return {
      provider,
      providerLabel: getProviderLabel(provider),
      roomCode: appt.appointmentCode,
      activeFrom: activeFrom.toISOString(),
      expiresAt: expiresAt.toISOString(),
      status: 'removed',
      removedAt: (appt.meetingRemovedAt ?? now).toISOString(),
    };
  }

  return undefined;
}
