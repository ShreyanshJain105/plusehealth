import { Badge } from '@/components/ui/badge';
import type {
  AppointmentStatus,
  AuditLogDTO,
  VerificationStatus,
} from '@/types/contracts';

const APPOINTMENT_STATUS_CONFIG: Record<
  AppointmentStatus,
  { label: string; variant: 'warning' | 'info' | 'success' | 'destructive' | 'secondary' }
> = {
  held: { label: 'Slot Held', variant: 'secondary' },
  pending: { label: 'Pending Review', variant: 'warning' },
  confirmed: { label: 'Confirmed', variant: 'info' },
  completed: { label: 'Completed', variant: 'success' },
  cancelled: { label: 'Cancelled', variant: 'destructive' },
};

const VERIFICATION_STATUS_CONFIG: Record<
  VerificationStatus,
  { label: string; variant: 'warning' | 'success' | 'destructive' }
> = {
  pending: { label: 'Pending Review', variant: 'warning' },
  verified: { label: 'Verified', variant: 'success' },
  rejected: { label: 'Rejected', variant: 'destructive' },
};

const AUDIT_OUTCOME_CONFIG: Record<
  AuditLogDTO['outcome'],
  { label: string; variant: 'success' | 'warning' | 'destructive' }
> = {
  success: { label: 'Success', variant: 'success' },
  failure: { label: 'Failure', variant: 'warning' },
  blocked: { label: 'Blocked', variant: 'destructive' },
};

export function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  const cfg = APPOINTMENT_STATUS_CONFIG[status] ?? APPOINTMENT_STATUS_CONFIG.pending;
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function VerificationStatusBadge({ status }: { status: VerificationStatus }) {
  const cfg = VERIFICATION_STATUS_CONFIG[status] ?? VERIFICATION_STATUS_CONFIG.pending;
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function AuditOutcomeBadge({ outcome }: { outcome: AuditLogDTO['outcome'] }) {
  const cfg = AUDIT_OUTCOME_CONFIG[outcome] ?? AUDIT_OUTCOME_CONFIG.success;
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
