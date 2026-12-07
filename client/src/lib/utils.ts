import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { MedicationFrequency, MedicationScheduleItem } from '@/types/contracts';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const COMMON_TIMEZONES = [
  { value: 'America/New_York', label: 'New York (EST/EDT)' },
  { value: 'America/Chicago', label: 'Chicago (CST/CDT)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (PST/PDT)' },
  { value: 'Europe/London', label: 'London (GMT/BST)' },
  { value: 'Europe/Berlin', label: 'Berlin (CET/CEST)' },
  { value: 'Asia/Dubai', label: 'Dubai (GST)' },
  { value: 'Asia/Kolkata', label: 'India (IST)' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { value: 'UTC', label: 'UTC' },
] as const;

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatUtcInTimezone(
  isoUtc: string,
  timezone: string,
  options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }
): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      ...options,
      timeZone: timezone,
    }).format(new Date(isoUtc));
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      ...options,
      timeZone: 'UTC',
    }).format(new Date(isoUtc));
  }
}

export function formatDateLong(dateInput: string | Date, timezone = 'UTC'): string {
  try {
    const d = typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
      ? new Date(`${dateInput}T12:00:00Z`)
      : new Date(dateInput);
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: timezone,
    }).format(d);
  } catch {
    return String(dateInput);
  }
}

export function formatCurrency(amount: number, currency = 'INR'): string {
  const locale = currency.toUpperCase() === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface FrequencyPreset {
  label: string;
  dosesPerDay: number;
  doseTimes: string[];
  description: string;
}

export const FREQUENCY_PRESETS: Record<MedicationFrequency, FrequencyPreset> = {
  QD: {
    label: 'QD (Once Daily)',
    dosesPerDay: 1,
    doseTimes: ['08:00'],
    description: '1 dose every morning',
  },
  BID: {
    label: 'BID (Twice Daily)',
    dosesPerDay: 2,
    doseTimes: ['08:00', '20:00'],
    description: 'Every 12 hours',
  },
  TID: {
    label: 'TID (Three Times Daily)',
    dosesPerDay: 3,
    doseTimes: ['08:00', '14:00', '20:00'],
    description: 'Morning, afternoon & night',
  },
  QID: {
    label: 'QID (Four Times Daily)',
    dosesPerDay: 4,
    doseTimes: ['08:00', '12:00', '17:00', '21:00'],
    description: '4 evenly spaced doses',
  },
  QHS: {
    label: 'QHS (At Bedtime)',
    dosesPerDay: 1,
    doseTimes: ['22:00'],
    description: '1 dose before sleep',
  },
  PRN: {
    label: 'PRN (As Needed)',
    dosesPerDay: 1,
    doseTimes: ['PRN'],
    description: 'Max 1-2 doses/day as needed',
  },
  '1-0-1': {
    label: '1-0-1 (Morning & Night)',
    dosesPerDay: 2,
    doseTimes: ['08:00', '20:00'],
    description: 'Morning + Evening',
  },
  '1-1-1': {
    label: '1-1-1 (Morning, Noon & Night)',
    dosesPerDay: 3,
    doseTimes: ['08:00', '13:00', '20:00'],
    description: 'With three main meals',
  },
  '1-0-0': {
    label: '1-0-0 (Morning Only)',
    dosesPerDay: 1,
    doseTimes: ['08:00'],
    description: 'Morning only',
  },
  '0-0-1': {
    label: '0-0-1 (Night Only)',
    dosesPerDay: 1,
    doseTimes: ['21:00'],
    description: 'Night only',
  },
};

export function calculateMedicationSchedule(
  frequency: MedicationFrequency,
  durationDays: number
): Pick<MedicationScheduleItem, 'dosesPerDay' | 'doseTimes' | 'totalQuantity'> {
  const preset = FREQUENCY_PRESETS[frequency] ?? FREQUENCY_PRESETS.QD;
  const safeDays = Math.max(1, Math.min(365, Math.floor(durationDays || 1)));
  return {
    dosesPerDay: preset.dosesPerDay,
    doseTimes: preset.doseTimes,
    totalQuantity: preset.dosesPerDay * safeDays,
  };
}

export function getInitials(name?: string): string {
  if (!name) return 'PH';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}
