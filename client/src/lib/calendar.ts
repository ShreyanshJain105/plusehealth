import type { AppointmentDTO } from '@/types/contracts';

function toIcsUtcTimestamp(isoStr: string): string {
  const d = new Date(isoStr);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function downloadAppointmentIcs(appointment: AppointmentDTO): void {
  const doctorName = appointment.doctor?.user?.fullName
    ? `Dr. ${appointment.doctor.user.fullName.replace(/^Dr\.?\s*/i, '')}`
    : 'PulseHealth Clinician';

  const summary = `PulseHealth Consultation — ${doctorName} (${appointment.doctor?.specialty ?? 'Care'})`;
  const activeJoinUrl = appointment.videoCall?.joinUrl;
  const description = [
    `Appointment Code: ${appointment.appointmentCode}`,
    `Visit Type: ${appointment.visitType === 'video' ? 'Video Telehealth' : 'In-Person Clinic'}`,
    activeJoinUrl ? `Video Call Link (Active during slot only): ${activeJoinUrl}` : '',
    `Chief Complaint: ${appointment.intake.chiefComplaint}`,
    appointment.doctorNotes ? `Clinician Notes: ${appointment.doctorNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const location =
    appointment.visitType === 'video'
      ? activeJoinUrl || 'PulseHealth Secure Telehealth Room'
      : appointment.doctor?.clinicAddress || 'PulseHealth Clinic';

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PulseHealth Care Platform//Appointments//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${appointment.id}@pulsehealth.io`,
    `DTSTAMP:${toIcsUtcTimestamp(new Date().toISOString())}`,
    `DTSTART:${toIcsUtcTimestamp(appointment.scheduledStartUtc)}`,
    `DTEND:${toIcsUtcTimestamp(appointment.scheduledEndUtc)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(location)}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${appointment.appointmentCode}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
