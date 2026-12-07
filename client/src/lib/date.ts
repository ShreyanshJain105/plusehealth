import { formatUtcInTimezone } from '@/lib/utils';

export function getTodayDateStr(timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || undefined,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return d.toISOString().slice(0, 10);
}

export interface UpcomingDayOption {
  dateStr: string;
  weekdayShort: string;
  dayNum: string;
  monthShort: string;
  isToday: boolean;
}

export function buildUpcomingDays(startDateStr: string, count = 14): UpcomingDayOption[] {
  const days: UpcomingDayOption[] = [];
  for (let i = 0; i < count; i += 1) {
    const dateStr = addDaysToDateString(startDateStr, i);
    const noonUtc = new Date(`${dateStr}T12:00:00Z`);
    days.push({
      dateStr,
      weekdayShort: new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(
        noonUtc
      ),
      dayNum: new Intl.DateTimeFormat('en-US', { day: '2-digit', timeZone: 'UTC' }).format(noonUtc),
      monthShort: new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(
        noonUtc
      ),
      isToday: i === 0,
    });
  }
  return days;
}

export function formatShortDateInTimezone(isoUtc: string, timezone: string): string {
  return formatUtcInTimezone(isoUtc, timezone, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDateTimeInTimezone(isoUtc: string, timezone: string): string {
  return formatUtcInTimezone(isoUtc, timezone, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatHoldCountdown(expiresAtIso: string, nowMs: number): {
  secondsLeft: number;
  label: string;
  expired: boolean;
} {
  const diffMs = new Date(expiresAtIso).getTime() - nowMs;
  if (diffMs <= 0) {
    return { secondsLeft: 0, label: '00:00', expired: true };
  }
  const totalSeconds = Math.ceil(diffMs / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return {
    secondsLeft: totalSeconds,
    label: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    expired: false,
  };
}
