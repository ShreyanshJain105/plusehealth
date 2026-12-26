import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  FileText,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Video,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  useAdminMetricsQuery,
  useAppointmentsQuery,
  useDoctorAnalyticsQuery,
  usePrescriptionsQuery,
} from '@/hooks/usePulseHealthQueries';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';

interface NotificationEntry {
  id: string;
  title: string;
  detail: string;
  to: string;
  tone: 'info' | 'success' | 'warning';
  icon: typeof Bell;
}

/**
 * Role-scoped clinical notification bell synced directly from cached PulseHealth API state.
 */
export function NotificationsCenterMenu() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const doctorProfile = useAuthStore((s) => s.doctorProfile);

  const isPatient = user?.role === 'patient';
  const isDoctor = user?.role === 'doctor';
  const isAdmin = user?.role === 'admin';

  const appointmentsQuery = useAppointmentsQuery({}, isPatient || isDoctor);
  const prescriptionsQuery = usePrescriptionsQuery(undefined, isPatient);
  const analyticsQuery = useDoctorAnalyticsQuery(isDoctor);
  const adminMetricsQuery = useAdminMetricsQuery(isAdmin);

  if (!user) return null;

  const entries: NotificationEntry[] = [];
  const appointments = appointmentsQuery.data ?? [];

  if (isPatient) {
    const liveCalls = appointments.filter((a) => a.videoCall?.status === 'live');
    for (const appt of liveCalls.slice(0, 2)) {
      entries.push({
        id: `live-${appt.id}`,
        title: `Video Room Active (${appt.appointmentCode})`,
        detail: `${appt.doctor?.user?.fullName ?? 'Physician'} is ready for your consultation.`,
        to: '/patient',
        tone: 'success',
        icon: Video,
      });
    }

    const pendingApprovals = appointments.filter((a) => a.status === 'pending');
    if (pendingApprovals.length > 0) {
      entries.push({
        id: 'pending-visits',
        title: `${pendingApprovals.length} Visit(s) Awaiting Doctor Approval`,
        detail: 'Paid slot reserved — you will receive instant video access once confirmed.',
        to: '/patient',
        tone: 'info',
        icon: CalendarClock,
      });
    }

    const rxList = prescriptionsQuery.data ?? [];
    if (rxList.length > 0) {
      entries.push({
        id: 'latest-rx',
        title: `Digital Rx Available (${rxList[0].prescriptionNumber})`,
        detail: `Diagnosis: ${rxList[0].diagnosis} · Download SHA-256 PDF anytime.`,
        to: '/patient?tab=records',
        tone: 'success',
        icon: FileText,
      });
    }
  }

  if (isDoctor) {
    const liveCalls = appointments.filter((a) => a.videoCall?.status === 'live');
    if (liveCalls.length > 0) {
      entries.push({
        id: 'doc-live-call',
        title: `${liveCalls.length} Live Video Consultation(s)`,
        detail: 'Active time-scoped consultation window open in your queue.',
        to: '/doctor',
        tone: 'success',
        icon: Video,
      });
    }

    const pendingQueue = appointments.filter((a) => a.status === 'pending');
    if (pendingQueue.length > 0) {
      entries.push({
        id: 'doc-pending',
        title: `${pendingQueue.length} Booking(s) Need Approval`,
        detail: 'Review patient intake symptoms and confirm queue slots.',
        to: '/doctor',
        tone: 'warning',
        icon: Stethoscope,
      });
    }

    if (analyticsQuery.data) {
      entries.push({
        id: 'doc-earnings',
        title: `Month Net Settlement: ${formatCurrency(analyticsQuery.data.thisMonth.netEarnings, analyticsQuery.data.currency)}`,
        detail: `${analyticsQuery.data.today.totalBookings} booking(s) scheduled today after 12% platform fee.`,
        to: '/doctor?tab=earnings',
        tone: 'info',
        icon: Wallet,
      });
    }

    if (doctorProfile?.verificationStatus === 'verified') {
      entries.push({
        id: 'doc-verified',
        title: 'Credential Status: Verified',
        detail: 'Your practice profile is active on the specialist directory.',
        to: '/profile',
        tone: 'success',
        icon: CheckCircle2,
      });
    }
  }

  if (isAdmin && adminMetricsQuery.data) {
    if (adminMetricsQuery.data.pendingDoctors > 0) {
      entries.push({
        id: 'admin-pending',
        title: `${adminMetricsQuery.data.pendingDoctors} Doctor(s) Awaiting Review`,
        detail: 'Audit state medical credentials and update verification status.',
        to: '/admin',
        tone: 'warning',
        icon: ShieldCheck,
      });
    }

    if (adminMetricsQuery.data.recentAuditFailures > 0) {
      entries.push({
        id: 'admin-audit',
        title: `${adminMetricsQuery.data.recentAuditFailures} Audit Alert(s) (24h)`,
        detail: 'Blocked or failed auth/concurrency events logged in compliance explorer.',
        to: '/admin?tab=audit',
        tone: 'warning',
        icon: ShieldAlert,
      });
    }

    entries.push({
      id: 'admin-ledger',
      title: `Projected Revenue: ${formatCurrency(adminMetricsQuery.data.revenueProjected)}`,
      detail: 'Inspect PulsePay INR gateway settlements and 12% fee breakdown.',
      to: '/admin?tab=payments',
      tone: 'info',
      icon: Receipt,
    });
  }

  const actionableCount = entries.filter((e) => e.tone === 'warning' || e.id.startsWith('live-') || e.id.startsWith('doc-live')).length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Clinical alerts and notifications"
          className="relative size-8 bg-background/80"
        >
          <Bell className="size-4" />
          {entries.length > 0 && (
            <span
              className={`absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full text-[9px] font-bold text-white ${
                actionableCount > 0 ? 'bg-amber-500' : 'bg-primary'
              }`}
            >
              {entries.length}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold">Clinical Activity Feed</span>
          <Badge variant="outline" className="capitalize text-[10px]">
            {user.role}
          </Badge>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {entries.length === 0 ? (
          <div className="text-muted-foreground px-3 py-5 text-center text-xs">
            All caught up — no pending clinical notifications right now.
          </div>
        ) : (
          <DropdownMenuGroup>
            {entries.map((entry) => {
              const Icon = entry.icon;
              return (
                <DropdownMenuItem
                  key={entry.id}
                  onSelect={() => navigate(entry.to)}
                  className="flex items-start gap-2.5 py-2.5"
                >
                  <div
                    className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md ${
                      entry.tone === 'success'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : entry.tone === 'warning'
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : 'bg-primary/12 text-primary'
                    }`}
                  >
                    <Icon className="size-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-foreground">
                      {entry.title}
                    </div>
                    <div className="text-muted-foreground line-clamp-2 text-[11px] leading-snug">
                      {entry.detail}
                    </div>
                  </div>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
