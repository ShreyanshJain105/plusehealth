import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CalendarOff,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  FileText,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Video,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { DoctorEarningsPanel, DoctorExecutiveSummary } from '@/components/DoctorEarningsPanel';
import { PatientEhrInspectorDialog } from '@/components/PatientEhrInspectorDialog';
import { PrescriptionBuilderDialog } from '@/components/PrescriptionBuilderDialog';
import { PrescriptionViewerDialog } from '@/components/PrescriptionViewerDialog';
import { AppointmentStatusBadge, VerificationStatusBadge } from '@/components/StatusBadge';
import { VideoCallCard } from '@/components/VideoCallCard';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useAppointmentsQuery,
  useApproveAppointmentMutation,
  useCancelAppointmentMutation,
  useCompleteAppointmentMutation,
  useDoctorAnalyticsQuery,
  usePaymentsQuery,
  useUpdateDoctorScheduleMutation,
} from '@/hooks/usePulseHealthQueries';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatFullDateTimeInTimezone, getTodayDateStr } from '@/lib/date';
import { COMMON_TIMEZONES, formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import type {
  ApiSuccessResponse,
  AppointmentDTO,
  AppointmentStatus,
  PrescriptionDTO,
  WorkingShift,
} from '@/types/contracts';

const WEEKDAYS = [
  { dayOfWeek: 0, label: 'Sunday' },
  { dayOfWeek: 1, label: 'Monday' },
  { dayOfWeek: 2, label: 'Tuesday' },
  { dayOfWeek: 3, label: 'Wednesday' },
  { dayOfWeek: 4, label: 'Thursday' },
  { dayOfWeek: 5, label: 'Friday' },
  { dayOfWeek: 6, label: 'Saturday' },
];

function buildNormalizedShifts(existing?: WorkingShift[]): WorkingShift[] {
  const byDay = new Map((existing ?? []).map((s) => [s.dayOfWeek, s]));
  return WEEKDAYS.map(({ dayOfWeek }) => {
    const found = byDay.get(dayOfWeek);
    if (found) {
      return {
        dayOfWeek,
        startTime: found.startTime || '09:00',
        endTime: found.endTime || '17:00',
        breakStart: found.breakStart || '',
        breakEnd: found.breakEnd || '',
        isAvailable: found.isAvailable,
      };
    }
    return {
      dayOfWeek,
      startTime: '09:00',
      endTime: '17:00',
      breakStart: '13:00',
      breakEnd: '14:00',
      isAvailable: dayOfWeek >= 1 && dayOfWeek <= 5,
    };
  });
}

export function DoctorStationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam === 'earnings' || tabParam === 'schedule' ? tabParam : 'queue';

  const doctorProfile = useAuthStore((s) => s.doctorProfile);
  const user = useAuthStore((s) => s.user);
  const displayTimezone = useUiStore((s) => s.displayTimezone);

  const [statusFilter, setStatusFilter] = React.useState<AppointmentStatus | 'all'>('all');
  const [dateFilter, setDateFilter] = React.useState<string>('');
  const [queueSearch, setQueueSearch] = React.useState<string>('');
  const [liveVideoOnly, setLiveVideoOnly] = React.useState(false);

  const appointmentsQuery = useAppointmentsQuery({
    status: statusFilter === 'all' ? undefined : statusFilter,
    date: dateFilter || undefined,
  });
  const analyticsQuery = useDoctorAnalyticsQuery(Boolean(user));
  const paymentsQuery = usePaymentsQuery(Boolean(user));

  const approveMutation = useApproveAppointmentMutation();
  const completeMutation = useCompleteAppointmentMutation();
  const cancelMutation = useCancelAppointmentMutation();
  const updateScheduleMutation = useUpdateDoctorScheduleMutation();

  const [ehrTarget, setEhrTarget] = React.useState<{
    patientId: string;
    patientName?: string;
  } | null>(null);
  const [rxBuilderAppointment, setRxBuilderAppointment] = React.useState<AppointmentDTO | null>(
    null
  );
  const [viewerRx, setViewerRx] = React.useState<PrescriptionDTO | null>(null);
  const [loadingRxId, setLoadingRxId] = React.useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<AppointmentDTO | null>(null);
  const [cancelReason, setCancelReason] = React.useState('');

  // Shift & Schedule Settings State
  const [clinicTimezone, setClinicTimezone] = React.useState('America/New_York');
  const [slotDurationMinutes, setSlotDurationMinutes] = React.useState('30');
  const [bufferMinutes, setBufferMinutes] = React.useState('5');
  const [workingShifts, setWorkingShifts] = React.useState<WorkingShift[]>(() =>
    buildNormalizedShifts()
  );
  const [blockedDates, setBlockedDates] = React.useState<string[]>([]);
  const [newBlockedDate, setNewBlockedDate] = React.useState('');

  React.useEffect(() => {
    if (!doctorProfile) return;
    setClinicTimezone(doctorProfile.timezone || 'America/New_York');
    setSlotDurationMinutes(String(doctorProfile.slotDurationMinutes || 30));
    setBufferMinutes(String(doctorProfile.bufferMinutes ?? 5));
    setWorkingShifts(buildNormalizedShifts(doctorProfile.workingShifts));
    setBlockedDates(doctorProfile.blockedDates ?? []);
  }, [doctorProfile]);

  const appointments = React.useMemo(
    () => appointmentsQuery.data ?? [],
    [appointmentsQuery.data]
  );
  const analytics = analyticsQuery.data;
  const payments = paymentsQuery.data ?? [];

  const filteredAppointments = React.useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return appointments.filter((appt) => {
      if (liveVideoOnly && appt.videoCall?.status !== 'live') {
        return false;
      }
      if (!q) return true;
      const haystack = [
        appt.appointmentCode,
        appt.patient?.fullName ?? '',
        appt.patient?.email ?? '',
        appt.intake.chiefComplaint,
        ...appt.intake.symptoms,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [appointments, queueSearch, liveVideoOnly]);

  const ledgerByApptId = React.useMemo(
    () => new Map((analytics?.recentLedger ?? []).map((entry) => [entry.appointmentId, entry])),
    [analytics?.recentLedger]
  );

  const pendingCount = appointments.filter((a) => a.status === 'pending').length;
  const confirmedCount = appointments.filter((a) => a.status === 'confirmed').length;
  const completedCount = appointments.filter((a) => a.status === 'completed').length;
  const liveVideoCount = appointments.filter((a) => a.videoCall?.status === 'live').length;

  async function handleApprove(appt: AppointmentDTO) {
    try {
      await approveMutation.mutateAsync({ appointmentId: appt.id });
      toast.success(`Approved consultation ${appt.appointmentCode}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to approve appointment.'));
    }
  }

  async function handleComplete(appt: AppointmentDTO) {
    try {
      await completeMutation.mutateAsync({ appointmentId: appt.id });
      toast.success(`Marked ${appt.appointmentCode} as completed`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to complete appointment.'));
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    try {
      await cancelMutation.mutateAsync({
        appointmentId: cancelTarget.id,
        reason: cancelReason.trim() || 'Cancelled by physician',
      });
      toast.success(`Cancelled ${cancelTarget.appointmentCode}`);
      setCancelTarget(null);
      setCancelReason('');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to cancel appointment.'));
    }
  }

  async function openPrescriptionById(prescriptionId: string) {
    setLoadingRxId(prescriptionId);
    try {
      const res = await api.get<ApiSuccessResponse<PrescriptionDTO>>(
        `/prescriptions/${prescriptionId}`
      );
      setViewerRx(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to fetch prescription.'));
    } finally {
      setLoadingRxId(null);
    }
  }

  function updateShift(dayOfWeek: number, patch: Partial<WorkingShift>) {
    setWorkingShifts((prev) =>
      prev.map((s) => (s.dayOfWeek === dayOfWeek ? { ...s, ...patch } : s))
    );
  }

  function handleAddBlockedDate() {
    if (!newBlockedDate) return;
    if (!blockedDates.includes(newBlockedDate)) {
      setBlockedDates((prev) => [...prev, newBlockedDate].sort());
    }
    setNewBlockedDate('');
  }

  async function handleSaveSchedule(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const formattedShifts: WorkingShift[] = workingShifts.map((s) => ({
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      breakStart: s.breakStart ? s.breakStart : undefined,
      breakEnd: s.breakEnd ? s.breakEnd : undefined,
      isAvailable: s.isAvailable,
    }));

    try {
      await updateScheduleMutation.mutateAsync({
        timezone: clinicTimezone,
        slotDurationMinutes: Number(slotDurationMinutes),
        bufferMinutes: Number(bufferMinutes),
        workingShifts: formattedShifts,
        blockedDates,
      });
      toast.success('Clinic shifts and slot schedule saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update schedule settings.'));
    }
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Doctor Consultation Station
            </h1>
            {doctorProfile && (
              <VerificationStatusBadge status={doctorProfile.verificationStatus} />
            )}
          </div>
          <p className="text-muted-foreground text-sm">
            {user?.fullName}
            {doctorProfile
              ? ` — ${doctorProfile.specialty} (License ${doctorProfile.licenseNumber})`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="warning" className="tabular-nums">
            Pending: {pendingCount}
          </Badge>
          <Badge variant="info" className="tabular-nums">
            Confirmed: {confirmedCount}
          </Badge>
          <Badge variant="success" className="tabular-nums">
            Completed: {completedCount}
          </Badge>
        </div>
      </div>

      {/* Verification Status Alert */}
      {doctorProfile && doctorProfile.verificationStatus !== 'verified' && (
        <Alert
          variant={doctorProfile.verificationStatus === 'rejected' ? 'destructive' : 'warning'}
        >
          <ShieldAlert className="size-4" />
          <AlertTitle>
            {doctorProfile.verificationStatus === 'rejected'
              ? 'Credential Verification Rejected'
              : 'Credential Verification Pending'}
          </AlertTitle>
          <AlertDescription>
            {doctorProfile.verificationStatus === 'rejected'
              ? doctorProfile.verificationNotes ||
                'Your license review requires updates. Contact administration.'
              : 'Your clinician profile is awaiting Admin verification before appearing in public patient discovery.'}
          </AlertDescription>
        </Alert>
      )}

      {/* Executive Practice & Earnings KPI Strip */}
      <DoctorExecutiveSummary analytics={analytics} isLoading={analyticsQuery.isLoading} />

      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          setSearchParams(next === 'queue' ? {} : { tab: next });
        }}
        className="gap-4"
      >
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="queue">
            <Stethoscope className="size-4" />
            Consultation Queue ({filteredAppointments.length})
          </TabsTrigger>
          <TabsTrigger value="earnings">
            <Wallet className="size-4" />
            Earnings &amp; Analytics
            {analytics && (
              <Badge variant="success" className="ml-1 text-[10px] tabular-nums">
                {formatCurrency(analytics.allTime.netEarnings, analytics.currency)}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="schedule">
            <Clock className="size-4" />
            Shift &amp; Schedule Settings
          </TabsTrigger>
        </TabsList>

        {/* CONSULTATION QUEUE TAB */}
        <TabsContent value="queue" className="flex flex-col gap-4">
          {analytics && (
            <Card className="border-primary/20 bg-gradient-to-r from-primary/6 via-card to-emerald-500/5">
              <CardContent className="flex flex-col justify-between gap-4 pt-5 md:flex-row md:items-center">
                <div className="flex flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-foreground">
                      Today&apos;s Practice Completion Progress
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {analytics.today.completedCount} of {analytics.today.totalBookings} completed
                      {' · '}
                      Net Today:{' '}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(analytics.today.netEarnings, analytics.currency)}
                      </strong>
                    </span>
                  </div>
                  <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
                    <div
                      className="bg-primary h-full transition-all duration-300"
                      style={{
                        width: `${
                          analytics.today.totalBookings > 0
                            ? Math.round(
                                (analytics.today.completedCount / analytics.today.totalBookings) *
                                  100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={statusFilter === 'pending' ? 'default' : 'outline'}
                    onClick={() =>
                      setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')
                    }
                    className="h-7 px-2.5 text-xs"
                  >
                    Needs Approval ({pendingCount})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={liveVideoOnly ? 'default' : 'outline'}
                    onClick={() => setLiveVideoOnly((prev) => !prev)}
                    className="h-7 px-2.5 text-xs"
                  >
                    <Video className="size-3" />
                    Video Ready ({liveVideoCount})
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="pt-1">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-end gap-3">
                  <Field className="w-full sm:w-56">
                    <FieldLabel htmlFor="queue-search">Search Queue</FieldLabel>
                    <div className="relative">
                      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                      <Input
                        id="queue-search"
                        value={queueSearch}
                        onChange={(e) => setQueueSearch(e.target.value)}
                        placeholder="Patient, APT code, complaint..."
                        className="pl-8"
                      />
                    </div>
                  </Field>

                  <Field className="w-40">
                    <FieldLabel htmlFor="queue-status">Status Filter</FieldLabel>
                    <Select
                      value={statusFilter}
                      onValueChange={(v) => setStatusFilter(v as AppointmentStatus | 'all')}
                    >
                      <SelectTrigger id="queue-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="all">All Encounters</SelectItem>
                          <SelectItem value="pending">Pending Review</SelectItem>
                          <SelectItem value="confirmed">Confirmed</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="cancelled">Cancelled</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field className="w-40">
                    <FieldLabel htmlFor="queue-date">Date Filter</FieldLabel>
                    <Input
                      id="queue-date"
                      type="date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                    />
                  </Field>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDateFilter(getTodayDateStr(doctorProfile?.timezone))}
                    >
                      Today
                    </Button>
                    <Button
                      type="button"
                      variant={liveVideoOnly ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setLiveVideoOnly((prev) => !prev)}
                    >
                      <Video className="size-3.5" />
                      Live Video ({liveVideoCount})
                    </Button>
                    {(dateFilter || queueSearch || liveVideoOnly) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDateFilter('');
                          setQueueSearch('');
                          setLiveVideoOnly(false);
                        }}
                      >
                        Reset
                      </Button>
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void appointmentsQuery.refetch();
                    void analyticsQuery.refetch();
                    void paymentsQuery.refetch();
                  }}
                  disabled={appointmentsQuery.isFetching || analyticsQuery.isFetching}
                >
                  <RefreshCw
                    className={
                      appointmentsQuery.isFetching || analyticsQuery.isFetching
                        ? 'size-3.5 animate-spin'
                        : 'size-3.5'
                    }
                  />
                  Sync Practice
                </Button>
              </div>
            </CardContent>
          </Card>

          {appointmentsQuery.isLoading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Skeleton key={idx} className="h-44 w-full rounded-xl" />
              ))}
            </div>
          ) : appointmentsQuery.isError ? (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertTitle>Failed to load consultation queue</AlertTitle>
              <AlertDescription>
                {getApiErrorMessage(appointmentsQuery.error, 'Please retry.')}
              </AlertDescription>
            </Alert>
          ) : filteredAppointments.length === 0 ? (
            <Empty className="py-12">
              <EmptyHeader>
                <EmptyMedia>
                  <Stethoscope />
                </EmptyMedia>
                <EmptyTitle>No consultations match this filter</EmptyTitle>
                <EmptyDescription>
                  Switch to All Dates or clear your search/status filters to inspect other encounters.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="flex flex-col gap-4">
              {filteredAppointments.map((appt) => {
                const allergies = appt.patientProfile?.allergies ?? [];
                const isActionable = appt.status === 'pending' || appt.status === 'confirmed';
                const ledgerEntry = ledgerByApptId.get(appt.id);

                return (
                  <Card key={appt.id}>
                    <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            {appt.appointmentCode}
                          </span>
                          <AppointmentStatusBadge status={appt.status} />
                          <Badge variant="outline" className="capitalize">
                            {appt.visitType === 'video' ? (
                              <Video className="size-3" />
                            ) : (
                              <Building2 className="size-3" />
                            )}
                            {appt.visitType}
                          </Badge>
                          {ledgerEntry && ledgerEntry.netEarnings > 0 && (
                            <Badge variant="success" className="tabular-nums text-[11px]">
                              You earn {formatCurrency(ledgerEntry.netEarnings, analytics?.currency ?? 'INR')} (after −{Math.round(ledgerEntry.platformFeeRate * 100)}% fee)
                            </Badge>
                          )}
                          {appt.paymentStatus === 'refunded' && (
                            <Badge variant="warning" className="text-[11px]">
                              Refunded
                            </Badge>
                          )}
                          {allergies.length > 0 && (
                            <Badge variant="destructive">
                              <AlertTriangle className="size-3" />
                              Allergies: {allergies.join(', ')}
                            </Badge>
                          )}
                        </div>

                        <CardTitle className="text-lg">
                          {appt.patient?.fullName ?? 'Patient'}
                        </CardTitle>

                        <CardDescription className="flex flex-wrap items-center gap-2">
                          <span className="flex items-center gap-1 font-medium text-foreground">
                            <Clock className="text-primary size-3.5" />
                            Clinic: {appt.date} {appt.timeSlot}–{appt.endTime} ({appt.doctorTimezone})
                          </span>
                          <span className="text-xs">
                            | Local:{' '}
                            {formatFullDateTimeInTimezone(appt.scheduledStartUtc, displayTimezone)}
                          </span>
                        </CardDescription>
                      </div>

                      {appt.patientProfile && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary">
                            Blood: {appt.patientProfile.bloodGroup}
                          </Badge>
                          <Badge variant="outline" className="capitalize">
                            {appt.patientProfile.gender}
                          </Badge>
                          <Badge variant="outline">DOB: {appt.patientProfile.dateOfBirth}</Badge>
                        </div>
                      )}
                    </CardHeader>

                    <CardContent className="flex flex-col gap-3">
                      <VideoCallCard
                        appointment={appt}
                        viewerRole="doctor"
                        displayTimezone={displayTimezone}
                      />

                      <div className="bg-muted/35 flex flex-col gap-1.5 rounded-lg border p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold">
                            Chief Complaint: {appt.intake.chiefComplaint}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {appt.intake.severity && (
                              <Badge
                                variant={
                                  appt.intake.severity === 'severe'
                                    ? 'destructive'
                                    : appt.intake.severity === 'moderate'
                                      ? 'warning'
                                      : 'secondary'
                                }
                                className="capitalize"
                              >
                                {appt.intake.severity}
                              </Badge>
                            )}
                            {appt.intake.duration && (
                              <Badge variant="outline">Duration: {appt.intake.duration}</Badge>
                            )}
                          </div>
                        </div>

                        {appt.intake.symptoms.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {appt.intake.symptoms.map((sym) => (
                              <Badge key={sym} variant="secondary" className="text-[11px]">
                                {sym}
                              </Badge>
                            ))}
                          </div>
                        )}

                        {appt.intake.additionalNotes && (
                          <p className="text-muted-foreground pt-1 text-xs">
                            Patient note: {appt.intake.additionalNotes}
                          </p>
                        )}
                      </div>
                    </CardContent>

                    <CardFooter className="flex flex-wrap gap-2">
                      {appt.status === 'pending' && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={approveMutation.isPending}
                          onClick={() => handleApprove(appt)}
                        >
                          <Check className="size-4" />
                          Approve Visit
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setEhrTarget({
                            patientId: appt.patientId,
                            patientName: appt.patient?.fullName,
                          })
                        }
                      >
                        <ClipboardList className="size-4" />
                        Inspect Patient EHR
                      </Button>

                      {appt.status !== 'cancelled' && !appt.prescriptionId && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setRxBuilderAppointment(appt)}
                        >
                          <FilePlus2 className="size-4" />
                          Write Digital Rx
                        </Button>
                      )}

                      {appt.prescriptionId && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={loadingRxId === appt.prescriptionId}
                          onClick={() => openPrescriptionById(appt.prescriptionId!)}
                        >
                          {loadingRxId === appt.prescriptionId ? (
                            <>
                              <Spinner className="size-3.5" />
                              Opening Rx...
                            </>
                          ) : (
                            <>
                              <FileText className="size-4" />
                              View Issued Rx
                            </>
                          )}
                        </Button>
                      )}

                      {isActionable && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={completeMutation.isPending}
                          onClick={() => handleComplete(appt)}
                        >
                          <CheckCircle2 className="size-4" />
                          Complete
                        </Button>
                      )}

                      {isActionable && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            setCancelTarget(appt);
                            setCancelReason('');
                          }}
                        >
                          <XCircle className="size-4" />
                          Cancel
                        </Button>
                      )}
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* EARNINGS & ANALYTICS TAB */}
        <TabsContent value="earnings">
          <DoctorEarningsPanel
            analytics={analytics}
            payments={payments}
            displayTimezone={displayTimezone}
          />
        </TabsContent>

        {/* SHIFT & SCHEDULE SETTINGS TAB */}
        <TabsContent value="schedule">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="text-primary size-5" />
                Clinic Schedule, Slot Cadence & Shifts
              </CardTitle>
              <CardDescription>
                Changes regenerate open booking windows immediately across patient discovery and
                slot calendars.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveSchedule} className="flex flex-col gap-6">
                <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Field>
                    <FieldLabel htmlFor="sched-tz">Clinic Timezone</FieldLabel>
                    <Select value={clinicTimezone} onValueChange={setClinicTimezone}>
                      <SelectTrigger id="sched-tz">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {COMMON_TIMEZONES.map((tz) => (
                            <SelectItem key={tz.value} value={tz.value}>
                              {tz.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="sched-duration">Slot Duration</FieldLabel>
                    <Select value={slotDurationMinutes} onValueChange={setSlotDurationMinutes}>
                      <SelectTrigger id="sched-duration">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="15">15 minutes</SelectItem>
                          <SelectItem value="20">20 minutes</SelectItem>
                          <SelectItem value="30">30 minutes</SelectItem>
                          <SelectItem value="45">45 minutes</SelectItem>
                          <SelectItem value="60">60 minutes</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="sched-buffer">Buffer Between Visits</FieldLabel>
                    <Select value={bufferMinutes} onValueChange={setBufferMinutes}>
                      <SelectTrigger id="sched-buffer">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="0">0 minutes</SelectItem>
                          <SelectItem value="5">5 minutes</SelectItem>
                          <SelectItem value="10">10 minutes</SelectItem>
                          <SelectItem value="15">15 minutes</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </FieldGroup>

                <FieldSet>
                  <FieldLegend>Weekly Shift Hours</FieldLegend>
                  <div className="flex flex-col gap-3">
                    {WEEKDAYS.map(({ dayOfWeek, label }) => {
                      const shift = workingShifts.find((s) => s.dayOfWeek === dayOfWeek);
                      if (!shift) return null;

                      return (
                        <div
                          key={dayOfWeek}
                          className="grid grid-cols-1 items-center gap-3 rounded-lg border p-3 md:grid-cols-12"
                        >
                          <div className="flex items-center justify-between gap-2 md:col-span-3">
                            <Label
                              htmlFor={`shift-toggle-${dayOfWeek}`}
                              className="font-semibold"
                            >
                              {label}
                            </Label>
                            <Switch
                              id={`shift-toggle-${dayOfWeek}`}
                              checked={shift.isAvailable}
                              onCheckedChange={(checked) =>
                                updateShift(dayOfWeek, { isAvailable: checked })
                              }
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:col-span-9">
                            <Field>
                              <FieldLabel className="text-[11px]">Start</FieldLabel>
                              <Input
                                type="time"
                                disabled={!shift.isAvailable}
                                value={shift.startTime}
                                onChange={(e) =>
                                  updateShift(dayOfWeek, { startTime: e.target.value })
                                }
                              />
                            </Field>
                            <Field>
                              <FieldLabel className="text-[11px]">End</FieldLabel>
                              <Input
                                type="time"
                                disabled={!shift.isAvailable}
                                value={shift.endTime}
                                onChange={(e) =>
                                  updateShift(dayOfWeek, { endTime: e.target.value })
                                }
                              />
                            </Field>
                            <Field>
                              <FieldLabel className="text-[11px]">Break Start</FieldLabel>
                              <Input
                                type="time"
                                disabled={!shift.isAvailable}
                                value={shift.breakStart ?? ''}
                                onChange={(e) =>
                                  updateShift(dayOfWeek, { breakStart: e.target.value })
                                }
                              />
                            </Field>
                            <Field>
                              <FieldLabel className="text-[11px]">Break End</FieldLabel>
                              <Input
                                type="time"
                                disabled={!shift.isAvailable}
                                value={shift.breakEnd ?? ''}
                                onChange={(e) =>
                                  updateShift(dayOfWeek, { breakEnd: e.target.value })
                                }
                              />
                            </Field>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </FieldSet>

                <FieldSet>
                  <FieldLegend className="flex items-center gap-1.5">
                    <CalendarOff className="size-4" />
                    Blocked Leave / Holiday Dates
                  </FieldLegend>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="date"
                      value={newBlockedDate}
                      onChange={(e) => setNewBlockedDate(e.target.value)}
                      className="w-48"
                    />
                    <Button type="button" variant="outline" onClick={handleAddBlockedDate}>
                      <Plus className="size-4" />
                      Block Date
                    </Button>
                  </div>
                  {blockedDates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {blockedDates.map((d) => (
                        <Badge key={d} variant="secondary" className="gap-1 font-mono">
                          <span>{d}</span>
                          <button
                            type="button"
                            aria-label={`Remove blocked date ${d}`}
                            onClick={() =>
                              setBlockedDates((prev) => prev.filter((item) => item !== d))
                            }
                            className="cursor-pointer rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                          >
                            <X className="size-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </FieldSet>

                <div className="flex justify-end">
                  <Button type="submit" disabled={updateScheduleMutation.isPending}>
                    {updateScheduleMutation.isPending ? (
                      <>
                        <Spinner />
                        Saving shifts...
                      </>
                    ) : (
                      <>
                        <Save className="size-4" />
                        Save Schedule Settings
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <PatientEhrInspectorDialog
        patientId={ehrTarget?.patientId ?? null}
        patientName={ehrTarget?.patientName}
        open={Boolean(ehrTarget)}
        onOpenChange={(open) => {
          if (!open) setEhrTarget(null);
        }}
      />

      <PrescriptionBuilderDialog
        appointment={rxBuilderAppointment}
        open={Boolean(rxBuilderAppointment)}
        onOpenChange={(open) => {
          if (!open) setRxBuilderAppointment(null);
        }}
        onIssued={(rx) => {
          setViewerRx(rx);
        }}
      />

      <PrescriptionViewerDialog
        prescription={viewerRx}
        open={Boolean(viewerRx)}
        onOpenChange={(open) => {
          if (!open) setViewerRx(null);
        }}
      />

      <AlertDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Cancel consultation {cancelTarget?.appointmentCode}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The patient will see this cancellation reason on their portal timeline.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="doc-cancel-reason">Cancellation Reason</FieldLabel>
            <Input
              id="doc-cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Clinician emergency reschedule required"
            />
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Visit</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmCancel}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {cancelMutation.isPending ? (
                <>
                  <Spinner />
                  Cancelling...
                </>
              ) : (
                'Confirm Cancel'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
