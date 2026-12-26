import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Eye,
  FileText,
  Receipt,
  RotateCcw,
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  useAdminMetricsQuery,
  useAppointmentsQuery,
  useDoctorAnalyticsQuery,
  usePaymentsQuery,
  usePrescriptionsQuery,
} from '@/hooks/usePulseHealthQueries';
import { formatShortDateInTimezone } from '@/lib/date';
import { cn, formatCurrency, formatUtcInTimezone } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';

interface NotificationEntry {
  id: string;
  title: string;
  detail: string;
  meta?: string;
  to: string;
  tone: 'info' | 'success' | 'warning';
  icon: typeof Bell;
}

function readViewedIds(storageKey: string): string[] {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeViewedIds(storageKey: string, ids: string[]): void {
  try {
    // Bound stored IDs to last 200 entries so localStorage stays lean
    localStorage.setItem(storageKey, JSON.stringify(ids.slice(-200)));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Dynamic, role-scoped clinical notifications inbox.
 * Clicking a specific notification navigates directly to its destination, moves it into the
 * Viewed Notifications section, and dynamically decrements the unread counter.
 */
export function NotificationsCenterMenu() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const doctorProfile = useAuthStore((s) => s.doctorProfile);
  const displayTimezone = useUiStore((s) => s.displayTimezone);

  const isPatient = user?.role === 'patient';
  const isDoctor = user?.role === 'doctor';
  const isAdmin = user?.role === 'admin';

  const appointmentsQuery = useAppointmentsQuery({}, isPatient || isDoctor);
  const prescriptionsQuery = usePrescriptionsQuery(undefined, isPatient);
  const paymentsQuery = usePaymentsQuery(isPatient);
  const analyticsQuery = useDoctorAnalyticsQuery(isDoctor);
  const adminMetricsQuery = useAdminMetricsQuery(isAdmin);

  const [open, setOpen] = React.useState(false);
  const [filterMode, setFilterMode] = React.useState<'all' | 'unread' | 'viewed'>('all');

  const storageKey = user
    ? `pulsehealth-viewed-notifications:${user.id}:${user.role}`
    : 'pulsehealth-viewed-notifications:guest';

  const [viewedIds, setViewedIds] = React.useState<string[]>(() => readViewedIds(storageKey));

  React.useEffect(() => {
    setViewedIds(readViewedIds(storageKey));
  }, [storageKey]);

  const entries = React.useMemo<NotificationEntry[]>(() => {
    if (!user) return [];
    const list: NotificationEntry[] = [];
    const appointments = appointmentsQuery.data ?? [];

    if (isPatient) {
      for (const appt of appointments) {
        const docLabel = appt.doctor?.user?.fullName
          ? `Dr. ${appt.doctor.user.fullName.replace(/^Dr\.?\s*/i, '')}`
          : 'Attending Physician';
        const timeLabel = `${formatShortDateInTimezone(appt.scheduledStartUtc, displayTimezone)}, ${formatUtcInTimezone(appt.scheduledStartUtc, displayTimezone)}`;

        if (appt.videoCall?.status === 'live') {
          list.push({
            id: `pat-live-${appt.id}-${appt.videoCall.activeFrom}`,
            title: `Video Consultation Live · ${appt.appointmentCode}`,
            detail: `${docLabel} room is active now. Join directly from your Appointments portal.`,
            meta: timeLabel,
            to: '/patient',
            tone: 'success',
            icon: Video,
          });
        } else if (appt.status === 'confirmed') {
          list.push({
            id: `pat-confirmed-${appt.id}-${appt.scheduledStartUtc}`,
            title: `Appointment Confirmed · ${appt.appointmentCode}`,
            detail: `Confirmed ${appt.visitType} visit with ${docLabel}.`,
            meta: timeLabel,
            to: '/patient',
            tone: 'success',
            icon: CheckCircle2,
          });
        } else if (appt.status === 'pending') {
          list.push({
            id: `pat-pending-${appt.id}`,
            title: `Awaiting Doctor Confirmation · ${appt.appointmentCode}`,
            detail: `${docLabel} will review and confirm your paid consultation slot.`,
            meta: timeLabel,
            to: '/patient',
            tone: 'info',
            icon: CalendarClock,
          });
        } else if (appt.status === 'cancelled' && appt.paymentStatus === 'refunded') {
          list.push({
            id: `pat-refund-${appt.id}`,
            title: `INR Refund Issued · ${appt.appointmentCode}`,
            detail: `${formatCurrency(appt.consultationFee, appt.doctor?.currency ?? 'INR')} refunded to your PulsePay receipt ledger.`,
            meta: timeLabel,
            to: '/patient?tab=payments',
            tone: 'warning',
            icon: Receipt,
          });
        }
      }

      for (const rx of prescriptionsQuery.data ?? []) {
        list.push({
          id: `pat-rx-${rx.id}`,
          title: `Signed Digital Rx · ${rx.prescriptionNumber}`,
          detail: `${rx.diagnosis} (${rx.medications.length} medication${rx.medications.length === 1 ? '' : 's'}) ready for PDF download.`,
          meta: `${formatShortDateInTimezone(rx.issuedAt, displayTimezone)}`,
          to: '/patient?tab=records',
          tone: 'success',
          icon: FileText,
        });
      }

      for (const pi of paymentsQuery.data ?? []) {
        if (pi.status === 'succeeded' || pi.status === 'refunded') {
          list.push({
            id: `pat-pay-${pi.intentId}-${pi.status}`,
            title:
              pi.status === 'refunded'
                ? `PulsePay Refund Settled · ${formatCurrency(pi.amount, pi.currency)}`
                : `PulsePay Invoice Receipt · ${formatCurrency(pi.amount, pi.currency)}`,
            detail: `${pi.doctorName ?? 'Clinician consultation'}${pi.receiptNumber ? ` · #${pi.receiptNumber}` : ''}`,
            meta: formatShortDateInTimezone(pi.createdAt, displayTimezone),
            to: '/patient?tab=payments',
            tone: pi.status === 'refunded' ? 'warning' : 'info',
            icon: Receipt,
          });
        }
      }
    }

    if (isDoctor) {
      for (const appt of appointments) {
        const patientName = appt.patient?.fullName ?? 'Patient';
        const timeLabel = `${formatShortDateInTimezone(appt.scheduledStartUtc, displayTimezone)}, ${formatUtcInTimezone(appt.scheduledStartUtc, displayTimezone)}`;

        if (appt.videoCall?.status === 'live') {
          list.push({
            id: `doc-live-${appt.id}-${appt.videoCall.activeFrom}`,
            title: `Live Video Room · ${appt.appointmentCode}`,
            detail: `${patientName} session is live now. Enter the room from your queue.`,
            meta: timeLabel,
            to: '/doctor',
            tone: 'success',
            icon: Video,
          });
        } else if (appt.status === 'pending') {
          list.push({
            id: `doc-pending-${appt.id}`,
            title: `Approval Needed · ${patientName} (${appt.appointmentCode})`,
            detail: `Complaint: ${appt.intake.chiefComplaint}`,
            meta: timeLabel,
            to: '/doctor',
            tone: 'warning',
            icon: Stethoscope,
          });
        } else if (appt.status === 'confirmed') {
          list.push({
            id: `doc-confirmed-${appt.id}-${appt.scheduledStartUtc}`,
            title: `Upcoming Confirmed Visit · ${patientName}`,
            detail: `${appt.appointmentCode} · ${appt.visitType} consultation scheduled.`,
            meta: timeLabel,
            to: '/doctor',
            tone: 'info',
            icon: CalendarClock,
          });
        }
      }

      if (analyticsQuery.data) {
        const a = analyticsQuery.data;
        list.push({
          id: `doc-analytics-${a.thisMonth.paidBookingsCount}-${a.thisMonth.netEarnings}`,
          title: `Month Net Settlement: ${formatCurrency(a.thisMonth.netEarnings, a.currency)}`,
          detail: `${a.today.totalBookings} booking(s) today · 88% payout after 12% platform fee.`,
          meta: 'Earnings & Ledger',
          to: '/doctor?tab=earnings',
          tone: 'success',
          icon: Wallet,
        });
      }

      if (doctorProfile) {
        list.push({
          id: `doc-verify-${doctorProfile.verificationStatus}`,
          title: `Credential Status: ${doctorProfile.verificationStatus === 'verified' ? 'Verified' : doctorProfile.verificationStatus}`,
          detail:
            doctorProfile.verificationStatus === 'verified'
              ? 'Your clinician license is verified and active.'
              : 'Review your practice credentials and governance status.',
          meta: doctorProfile.specialty,
          to: '/profile',
          tone: doctorProfile.verificationStatus === 'verified' ? 'success' : 'warning',
          icon: CheckCircle2,
        });
      }
    }

    if (isAdmin && adminMetricsQuery.data) {
      const m = adminMetricsQuery.data;
      if (m.pendingDoctors > 0) {
        list.push({
          id: `admin-pending-${m.pendingDoctors}`,
          title: `${m.pendingDoctors} Doctor(s) Awaiting Verification`,
          detail: 'Inspect submitted NMC/state medical licenses and update status.',
          meta: 'Clinician Review',
          to: '/admin',
          tone: 'warning',
          icon: ShieldCheck,
        });
      }

      if (m.recentAuditFailures > 0) {
        list.push({
          id: `admin-audit-${m.recentAuditFailures}`,
          title: `${m.recentAuditFailures} Audit Alert(s) in Last 24h`,
          detail: 'Blocked or failed auth and concurrency events recorded.',
          meta: 'HIPAA Audit Trail',
          to: '/admin?tab=audit',
          tone: 'warning',
          icon: ShieldAlert,
        });
      }

      list.push({
        id: `admin-today-${m.todayAppointments}`,
        title: `${m.todayAppointments} Active Appointment(s) Today`,
        detail: `${m.verifiedDoctors} verified physicians currently online across the network.`,
        meta: 'Operations',
        to: '/admin',
        tone: 'info',
        icon: CalendarClock,
      });

      list.push({
        id: `admin-rev-${m.revenueProjected}`,
        title: `Projected Platform Volume: ${formatCurrency(m.revenueProjected)}`,
        detail: 'Audit PulsePay INR gateway settlements and 12% commission totals.',
        meta: 'PulsePay Ledger',
        to: '/admin?tab=payments',
        tone: 'success',
        icon: Receipt,
      });
    }

    return list;
  }, [
    user,
    isPatient,
    isDoctor,
    isAdmin,
    appointmentsQuery.data,
    prescriptionsQuery.data,
    paymentsQuery.data,
    analyticsQuery.data,
    doctorProfile,
    adminMetricsQuery.data,
    displayTimezone,
  ]);

  if (!user) return null;

  const viewedSet = new Set(viewedIds);
  const unreadEntries = entries.filter((e) => !viewedSet.has(e.id));
  const viewedEntries = entries.filter((e) => viewedSet.has(e.id));
  const hasActionableUnread = unreadEntries.some((e) => e.tone === 'warning');

  function updateViewed(nextIds: string[]) {
    setViewedIds(nextIds);
    writeViewedIds(storageKey, nextIds);
  }

  function handleNotificationClick(entry: NotificationEntry) {
    if (!viewedSet.has(entry.id)) {
      updateViewed([...viewedIds, entry.id]);
    }
    setOpen(false);
    navigate(entry.to);
  }

  function handleMarkAllRead() {
    const allIds = Array.from(new Set([...viewedIds, ...entries.map((e) => e.id)]));
    updateViewed(allIds);
  }

  function handleMarkUnread(entryId: string, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    updateViewed(viewedIds.filter((id) => id !== entryId));
  }

  const showUnreadSection = filterMode === 'all' || filterMode === 'unread';
  const showViewedSection = filterMode === 'all' || filterMode === 'viewed';

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`Clinical alerts and notifications (${unreadEntries.length} unread)`}
          className="relative size-8 bg-background/80"
        >
          <Bell className="size-4" />
          {unreadEntries.length > 0 && (
            <span
              data-testid="notification-unread-count"
              className={cn(
                'absolute -top-1 -right-1 flex min-w-4 items-center justify-center rounded-full px-1 text-[9px] leading-4 font-bold text-white shadow-2xs',
                hasActionableUnread ? 'bg-amber-500' : 'bg-primary'
              )}
            >
              {unreadEntries.length > 99 ? '99+' : unreadEntries.length}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-[min(94vw,420px)] p-0">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
          <DropdownMenuLabel className="flex items-center gap-2 p-0">
            <span className="text-sm font-bold">Notifications</span>
            <Badge
              variant={unreadEntries.length > 0 ? 'info' : 'secondary'}
              className="tabular-nums text-[10px]"
            >
              {unreadEntries.length} unread
            </Badge>
          </DropdownMenuLabel>

          {unreadEntries.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleMarkAllRead}
              className="h-7 gap-1 px-2 text-xs text-primary"
            >
              <CheckCheck className="size-3.5" />
              Mark all read
            </Button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1 border-y bg-muted/35 px-3 py-1.5">
          {(
            [
              { key: 'all', label: `All (${entries.length})` },
              { key: 'unread', label: `Unread (${unreadEntries.length})` },
              { key: 'viewed', label: `Viewed (${viewedEntries.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterMode(tab.key)}
              className={cn(
                'rounded-md px-2 py-1 text-[11px] font-semibold transition-colors',
                filterMode === tab.key
                  ? 'bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Scrollable Dynamic Feed */}
        <div className="max-h-[380px] overflow-y-auto p-1.5">
          {entries.length === 0 ? (
            <div className="text-muted-foreground px-3 py-8 text-center text-xs">
              No clinical activity recorded yet.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {showUnreadSection && (
                <div className="flex flex-col gap-1">
                  <div className="text-muted-foreground flex items-center justify-between px-2 pt-1 text-[10px] font-bold tracking-wider uppercase">
                    <span>Unread Notifications ({unreadEntries.length})</span>
                  </div>
                  {unreadEntries.length === 0 ? (
                    <div className="text-muted-foreground rounded-lg border border-dashed px-3 py-3 text-center text-xs">
                      All notifications viewed.
                    </div>
                  ) : (
                    unreadEntries.map((entry) => {
                      const Icon = entry.icon;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => handleNotificationClick(entry)}
                          className="hover:bg-accent bg-primary/4 flex w-full items-start gap-2.5 rounded-lg border border-primary/15 p-2.5 text-left transition-colors"
                        >
                          <div
                            className={cn(
                              'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md',
                              entry.tone === 'success'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : entry.tone === 'warning'
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : 'bg-primary/12 text-primary'
                            )}
                          >
                            <Icon className="size-3.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <span className="truncate text-xs font-bold text-foreground">
                                {entry.title}
                              </span>
                              <span className="bg-primary mt-1 size-2 shrink-0 rounded-full" />
                            </div>
                            <div className="text-muted-foreground line-clamp-2 text-[11px] leading-snug">
                              {entry.detail}
                            </div>
                            {entry.meta && (
                              <div className="text-muted-foreground/80 mt-1 text-[10px] font-medium">
                                {entry.meta}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {showUnreadSection && showViewedSection && viewedEntries.length > 0 && (
                <DropdownMenuSeparator className="my-0.5" />
              )}

              {showViewedSection && (
                <div className="flex flex-col gap-1">
                  <div className="text-muted-foreground flex items-center justify-between px-2 pt-1 text-[10px] font-bold tracking-wider uppercase">
                    <span className="flex items-center gap-1">
                      <Eye className="size-3" />
                      Viewed Notifications ({viewedEntries.length})
                    </span>
                  </div>
                  {viewedEntries.length === 0 ? (
                    filterMode === 'viewed' && (
                      <div className="text-muted-foreground rounded-lg border border-dashed px-3 py-4 text-center text-xs">
                        Clicked notifications will appear here.
                      </div>
                    )
                  ) : (
                    viewedEntries.map((entry) => {
                      const Icon = entry.icon;
                      return (
                        <div
                          key={entry.id}
                          className="hover:bg-muted/60 bg-muted/25 flex w-full items-start gap-2.5 rounded-lg border border-transparent p-2 text-left opacity-80 transition-all hover:opacity-100"
                        >
                          <button
                            type="button"
                            onClick={() => handleNotificationClick(entry)}
                            className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                          >
                            <div className="bg-muted text-muted-foreground mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md">
                              <Icon className="size-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-medium text-foreground">
                                {entry.title}
                              </div>
                              <div className="text-muted-foreground line-clamp-1 text-[11px]">
                                {entry.detail}
                              </div>
                              {entry.meta && (
                                <div className="text-muted-foreground/75 mt-0.5 text-[10px]">
                                  {entry.meta}
                                </div>
                              )}
                            </div>
                          </button>

                          <button
                            type="button"
                            title="Mark as unread"
                            aria-label={`Mark ${entry.title} as unread`}
                            onClick={(e) => handleMarkUnread(entry.id, e)}
                            className="text-muted-foreground hover:text-foreground hover:bg-background mt-0.5 rounded p-1"
                          >
                            <RotateCcw className="size-3" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
