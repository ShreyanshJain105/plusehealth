import type { ComponentType } from 'react';
import {
  Activity,
  Award,
  HeartPulse,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';

export interface AvatarPresetOption {
  id: string;
  label: string;
  bgClass: string;
  icon: ComponentType<{ className?: string }>;
}

export const AVATAR_PRESETS: AvatarPresetOption[] = [
  {
    id: 'preset:pulse-teal',
    label: 'Clinical Pulse',
    bgClass: 'bg-teal-600 text-white',
    icon: Activity,
  },
  {
    id: 'preset:stethoscope-blue',
    label: 'Physician Blue',
    bgClass: 'bg-sky-600 text-white',
    icon: Stethoscope,
  },
  {
    id: 'preset:shield-emerald',
    label: 'Care Shield',
    bgClass: 'bg-emerald-600 text-white',
    icon: ShieldCheck,
  },
  {
    id: 'preset:heart-rose',
    label: 'Cardio Rose',
    bgClass: 'bg-rose-600 text-white',
    icon: HeartPulse,
  },
  {
    id: 'preset:spark-amber',
    label: 'Wellness Gold',
    bgClass: 'bg-amber-600 text-white',
    icon: Sparkles,
  },
  {
    id: 'preset:clinic-indigo',
    label: 'Clinical Lead',
    bgClass: 'bg-indigo-600 text-white',
    icon: Award,
  },
];
