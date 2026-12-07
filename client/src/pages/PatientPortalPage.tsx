import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Building2,
  Calendar,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  HeartPulse,
  Pill,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  ShieldCheck,
  Star,
  UserCog,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { DoctorReviewDialog } from '@/components/DoctorReviewDialog';
import { PaymentReceiptDialog } from '@/components/PaymentReceiptDialog';
import { PrescriptionViewerDialog } from '@/components/PrescriptionViewerDialog';
import { RescheduleDialog } from '@/components/RescheduleDialog';
import { AppointmentStatusBadge } from '@/components/StatusBadge';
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
  EmptyContent,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  useAppointmentsQuery,
  useCancelAppointmentMutation,
  usePatientRecordsQuery,
  usePaymentsQuery,
  usePrescriptionsQuery,
  useUpdatePatientProfileMutation,
} from '@/hooks/usePulseHealthQueries';
import { api, getApiErrorMessage } from '@/lib/api';
import { downloadAppointmentIcs } from '@/lib/calendar';
import { formatFullDateTimeInTimezone } from '@/lib/date';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import type {
  ApiSuccessResponse,
  AppointmentDTO,
  PatientProfileDTO,
  PaymentIntentDTO,
  PrescriptionDTO,
} from '@/types/contracts';

function TagListEditor({
  id,
  label,
  placeholder,
  values,
  onChange,
  badgeVariant = 'secondary',
}: {
  id: string;
  label: string;
  placeholder: string;
  values: string[];
  onChange: (next: string[]) => void;
  badgeVariant?: 'secondary' | 'warning' | 'destructive';
}) {
  const [draft, setDraft] = React.useState('');

  function addItem() {
    const cleaned = draft.trim();
    if (!cleaned) return;
    if (!values.some((v) => v.toLowerCase() === cleaned.toLowerCase())) {
      onChange([...values, cleaned]);
    }
    setDraft('');
  }

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
        />
        <Button type="button" variant="outline" onClick={addItem}>
          <Plus className="size-4" />
          Add
        </Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {values.map((item) => (
            <Badge key={item} variant={badgeVariant} className="gap-1 pr-1.5">
              <span>{item}</span>
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => onChange(values.filter((v) => v !== item))}
                className="cursor-pointer rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </Field>
  );
}

export function PatientPortalPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam === 'records' || tabParam === 'payments' || tabParam === 'profile'
      ? tabParam
      : 'appointments';

  const user = useAuthStore((s) => s.user);
  const storeProfile = useAuthStore((s) => s.patientProfile);
  const displayTimezone = useUiStore((s) => s.displayTimezone);

  const appointmentsQuery = useAppointmentsQuery();
  const recordsQuery = usePatientRecordsQuery(user?.id);
  const prescriptionsQuery = usePrescriptionsQuery(user?.id);
  const paymentsQuery = usePaymentsQuery();

  const cancelMutation = useCancelAppointmentMutation();
  const updateProfileMutation = useUpdatePatientProfileMutation();

  const [apptFilter, setApptFilter] = React.useState<'all' | 'upcoming' | 'completed' | 'cancelled'>(
    'all'
  );
  const [cancelTarget, setCancelTarget] = React.useState<AppointmentDTO | null>(null);
  const [cancelReason, setCancelReason] = React.useState('');
  const [rescheduleTarget, setRescheduleTarget] = React.useState<AppointmentDTO | null>(null);
  const [reviewTarget, setReviewTarget] = React.useState<AppointmentDTO | null>(null);
  const [viewerRx, setViewerRx] = React.useState<PrescriptionDTO | null>(null);
  const [viewerPayment, setViewerPayment] = React.useState<PaymentIntentDTO | null>(null);
  const [loadingRxId, setLoadingRxId] = React.useState<string | null>(null);

  // Health Profile editor state
  const activeProfile: PatientProfileDTO | null = recordsQuery.data?.profile ?? storeProfile;
  const [dateOfBirth, setDateOfBirth] = React.useState('');
  const [gender, setGender] = React.useState<PatientProfileDTO['gender']>('prefer-not-to-say');
  const [bloodGroup, setBloodGroup] = React.useState<PatientProfileDTO['bloodGroup']>('Unknown');
  const [allergies, setAllergies] = React.useState<string[]>([]);
  const [chronicConditions, setChronicConditions] = React.useState<string[]>([]);
  const [currentMedications, setCurrentMedications] = React.useState<string[]>([]);
  const [insuranceProvider, setInsuranceProvider] = React.useState('');
  const [insurancePolicyNumber, setInsurancePolicyNumber] = React.useState('');
  const [emergencyName, setEmergencyName] = React.useState('');
  const [emergencyRelationship, setEmergencyRelationship] = React.useState('');
  const [emergencyPhone, setEmergencyPhone] = React.useState('');

  React.useEffect(() => {
    if (!activeProfile) return;
    setDateOfBirth(activeProfile.dateOfBirth || '1990-01-01');
    setGender(activeProfile.gender || 'prefer-not-to-say');
    setBloodGroup(activeProfile.bloodGroup || 'Unknown');
    setAllergies(activeProfile.allergies ?? []);
    setChronicConditions(activeProfile.chronicConditions ?? []);
    setCurrentMedications(activeProfile.currentMedications ?? []);
    setInsuranceProvider(activeProfile.insuranceProvider ?? '');
    setInsurancePolicyNumber(activeProfile.insurancePolicyNumber ?? '');
    setEmergencyName(activeProfile.emergencyContact?.name ?? '');
    setEmergencyRelationship(activeProfile.emergencyContact?.relationship ?? '');
    setEmergencyPhone(activeProfile.emergencyContact?.phone ?? '');
  }, [activeProfile]);

  const appointments = React.useMemo(
    () => appointmentsQuery.data ?? [],
    [appointmentsQuery.data]
  );
  const prescriptions = React.useMemo(
    () => prescriptionsQuery.data ?? recordsQuery.data?.prescriptions ?? [],
    [prescriptionsQuery.data, recordsQuery.data?.prescriptions]
  );
  const medicalRecords = recordsQuery.data?.records ?? [];
  const payments = paymentsQuery.data ?? [];

  const upcomingCount = appointments.filter(
    (a) => a.status === 'pending' || a.status === 'confirmed'
  ).length;
  const completedCount = appointments.filter((a) => a.status === 'completed').length;

  const filteredAppointments = appointments.filter((a) => {
    if (apptFilter === 'upcoming') return a.status === 'pending' || a.status === 'confirmed';
    if (apptFilter === 'completed') return a.status === 'completed';
    if (apptFilter === 'cancelled') return a.status === 'cancelled';
    return true;
  });

  async function openPrescriptionById(prescriptionId: string) {
    const cached = prescriptions.find((p) => p.id === prescriptionId);
    if (cached) {
      setViewerRx(cached);
      return;
    }

    setLoadingRxId(prescriptionId);
    try {
      const res = await api.get<ApiSuccessResponse<PrescriptionDTO>>(
        `/prescriptions/${prescriptionId}`
      );
      setViewerRx(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to load prescription document.'));
    } finally {
      setLoadingRxId(null);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    try {
      await cancelMutation.mutateAsync({
        appointmentId: cancelTarget.id,
        reason: cancelReason.trim() || 'Cancelled by patient',
      });
      toast.success(`Appointment ${cancelTarget.appointmentCode} cancelled`);
      setCancelTarget(null);
      setCancelReason('');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to cancel appointment.'));
    }
  }

  async function handleSaveHealthProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const hasEmergencyContact =
        emergencyName.trim() || emergencyRelationship.trim() || emergencyPhone.trim();

      await updateProfileMutation.mutateAsync({
        dateOfBirth,
        gender,
        bloodGroup,
        allergies,
        chronicConditions,
        currentMedications,
        insuranceProvider: insuranceProvider.trim() || undefined,
        insurancePolicyNumber: insurancePolicyNumber.trim() || undefined,
        emergencyContact: hasEmergencyContact
          ? {
              name: emergencyName.trim() || 'Primary Contact',
              relationship: emergencyRelationship.trim() || 'Family',
              phone: emergencyPhone.trim() || '',
            }
          : undefined,
      });
      toast.success('Health profile updated');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save health profile.'));
    }
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Patient Health Portal
          </h1>
          <p className="text-muted-foreground text-sm">
            Manage upcoming consultations, inspect longitudinal EHR timelines, and download verified
            prescriptions.
          </p>
        </div>

        <Button asChild>
          <Link to="/doctors">
            <CalendarPlus className="size-4" />
            Book New Consultation
          </Link>
        </Button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>Upcoming Visits</span>
              <CalendarClock className="text-primary size-4" />
            </CardDescription>
            <CardTitle className="tabular-nums text-2xl">{upcomingCount}</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs">
            Confirmed or awaiting clinician review
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>Completed Consultations</span>
              <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
            </CardDescription>
            <CardTitle className="tabular-nums text-2xl">{completedCount}</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs">
            Archived in clinical encounter history
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>Digital Prescriptions</span>
              <FileText className="text-primary size-4" />
            </CardDescription>
            <CardTitle className="tabular-nums text-2xl">{prescriptions.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs">
            SHA-256 signed & PDF verified
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>Recorded Allergies</span>
              <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400" />
            </CardDescription>
            <CardTitle className="tabular-nums text-2xl">{allergies.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground truncate text-xs">
            {allergies.length > 0 ? allergies.join(', ') : 'No allergies recorded'}
          </CardContent>
        </Card>
      </div>

      {/* Portal Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          setSearchParams(next === 'appointments' ? {} : { tab: next });
        }}
        className="gap-4"
      >
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="appointments">
            <CalendarClock className="size-4" />
            Appointments ({appointments.length})
          </TabsTrigger>
          <TabsTrigger value="records">
            <ClipboardList className="size-4" />
            Medical Records &amp; Rx ({prescriptions.length})
          </TabsTrigger>
          <TabsTrigger value="payments">
            <Receipt className="size-4" />
            Payments ({payments.length})
          </TabsTrigger>
          <TabsTrigger value="profile">
            <UserCog className="size-4" />
            Health Profile
          </TabsTrigger>
        </TabsList>

        {/* APPOINTMENTS TAB */}
        <TabsContent value="appointments" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ToggleGroup
              type="single"
              value={apptFilter}
              onValueChange={(val) => {
                if (val) setApptFilter(val as typeof apptFilter);
              }}
            >
              <ToggleGroupItem value="all" size="sm">
                All ({appointments.length})
              </ToggleGroupItem>
              <ToggleGroupItem value="upcoming" size="sm">
                Upcoming ({upcomingCount})
              </ToggleGroupItem>
              <ToggleGroupItem value="completed" size="sm">
                Completed ({completedCount})
              </ToggleGroupItem>
              <ToggleGroupItem value="cancelled" size="sm">
                Cancelled
              </ToggleGroupItem>
            </ToggleGroup>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => appointmentsQuery.refetch()}
              disabled={appointmentsQuery.isFetching}
            >
              <RefreshCw
                className={appointmentsQuery.isFetching ? 'size-3.5 animate-spin' : 'size-3.5'}
              />
              Refresh
            </Button>
          </div>

          {appointmentsQuery.isLoading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Skeleton key={idx} className="h-36 w-full rounded-xl" />
              ))}
            </div>
          ) : appointmentsQuery.isError ? (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertTitle>Unable to load appointments</AlertTitle>
              <AlertDescription>
                {getApiErrorMessage(appointmentsQuery.error, 'Please try refreshing.')}
              </AlertDescription>
            </Alert>
          ) : filteredAppointments.length === 0 ? (
            <Empty className="py-12">
              <EmptyHeader>
                <EmptyMedia>
                  <CalendarClock />
                </EmptyMedia>
                <EmptyTitle>No appointments in this view</EmptyTitle>
                <EmptyDescription>
                  Browse board-verified specialists to reserve a slot in your preferred timezone.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button asChild>
                  <Link to="/doctors">Find a Specialist</Link>
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredAppointments.map((appt) => {
                const docName = appt.doctor?.user?.fullName
                  ? `Dr. ${appt.doctor.user.fullName.replace(/^Dr\.?\s*/i, '')}`
                  : 'Attending Clinician';
                const canModify = appt.status === 'pending' || appt.status === 'confirmed';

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
                        </div>
                        <CardTitle className="text-base">
                          {docName}
                          {appt.doctor?.specialty ? ` — ${appt.doctor.specialty}` : ''}
                        </CardTitle>
                        <CardDescription className="flex flex-wrap items-center gap-2">
                          <span className="flex items-center gap-1 font-medium text-foreground">
                            <Clock className="text-primary size-3.5" />
                            {formatFullDateTimeInTimezone(appt.scheduledStartUtc, displayTimezone)}
                          </span>
                          <span className="text-xs">
                            (Clinic: {appt.date} {appt.timeSlot} {appt.doctorTimezone})
                          </span>
                        </CardDescription>
                      </div>

                      <div className="flex flex-col items-start sm:items-end">
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums text-base font-bold">
                            {formatCurrency(appt.consultationFee, appt.doctor?.currency ?? 'INR')}
                          </span>
                          {appt.paymentStatus === 'paid' && (
                            <Badge variant="success" className="text-[10px]">
                              Paid
                            </Badge>
                          )}
                          {appt.paymentStatus === 'refunded' && (
                            <Badge variant="warning" className="text-[10px]">
                              Refunded
                            </Badge>
                          )}
                        </div>
                        <span className="text-muted-foreground text-xs">
                          Severity: <span className="capitalize">{appt.intake.severity ?? 'moderate'}</span>
                        </span>
                      </div>
                    </CardHeader>

                    <CardContent className="flex flex-col gap-2.5">
                      <VideoCallCard
                        appointment={appt}
                        viewerRole="patient"
                        displayTimezone={displayTimezone}
                      />

                      <div className="bg-muted/35 rounded-lg border p-3 text-sm">
                        <span className="font-semibold">Chief complaint: </span>
                        <span>{appt.intake.chiefComplaint}</span>
                        {appt.intake.symptoms.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {appt.intake.symptoms.map((sym) => (
                              <Badge key={sym} variant="secondary" className="text-[11px]">
                                {sym}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      {appt.doctorNotes && (
                        <p className="text-muted-foreground text-xs">
                          <span className="font-semibold text-foreground">Clinician notes: </span>
                          {appt.doctorNotes}
                        </p>
                      )}
                      {appt.cancellationReason && (
                        <p className="text-destructive text-xs">
                          Cancellation note: {appt.cancellationReason}
                        </p>
                      )}
                    </CardContent>

                    <CardFooter className="flex flex-wrap gap-2">
                      {canModify && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              downloadAppointmentIcs(appt);
                              toast.success('Calendar invite (.ics) downloaded');
                            }}
                          >
                            <Calendar className="size-3.5" />
                            Add to Calendar
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setRescheduleTarget(appt)}
                          >
                            <CalendarClock className="size-3.5" />
                            Reschedule
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => {
                              setCancelTarget(appt);
                              setCancelReason('');
                            }}
                          >
                            <XCircle className="size-3.5" />
                            Cancel visit
                          </Button>
                        </>
                      )}

                      {appt.status === 'completed' && appt.prescriptionId && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={loadingRxId === appt.prescriptionId}
                          onClick={() => openPrescriptionById(appt.prescriptionId!)}
                        >
                          {loadingRxId === appt.prescriptionId ? (
                            <>
                              <Spinner className="size-3.5" />
                              Loading Rx...
                            </>
                          ) : (
                            <>
                              <FileText className="size-3.5" />
                              View Rx PDF
                            </>
                          )}
                        </Button>
                      )}

                      {appt.status === 'completed' && !appt.review && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setReviewTarget(appt)}
                        >
                          <Star className="size-3.5" />
                          Rate Physician
                        </Button>
                      )}

                      {appt.review && (
                        <Badge variant="warning" className="tabular-nums">
                          <Star className="size-3 fill-amber-400 text-amber-400" />
                          Rated {appt.review.rating}/5
                        </Badge>
                      )}
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* MEDICAL RECORDS & RX TAB */}
        <TabsContent value="records" className="flex flex-col gap-6">
          {/* Daily Medication Dosage Schedule Summary */}
          {prescriptions.length > 0 && (
            <Card className="bg-muted/20">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Clock className="text-primary size-4" />
                  Active Daily Medication Timing Guide
                </CardTitle>
                <CardDescription>
                  Consolidated dosage schedule derived from your signed digital prescriptions.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {prescriptions[0].medications.map((med, idx) => (
                  <div
                    key={`${med.drugName}-sched-${idx}`}
                    className="bg-card flex flex-col gap-1.5 rounded-xl border p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">
                        {med.drugName} {med.strength}
                      </span>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {med.frequency}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {med.doseTimes.map((time, tIdx) => (
                        <Badge key={`${time}-${tIdx}`} variant="info" className="font-mono text-[11px]">
                          {time}
                        </Badge>
                      ))}
                    </div>
                    <span className="text-muted-foreground text-xs">{med.instructions}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Verified Prescriptions Section */}
          <div className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Pill className="text-primary size-5" />
              Verified Digital Prescriptions
            </h2>

            {prescriptionsQuery.isLoading ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
              </div>
            ) : prescriptions.length === 0 ? (
              <Empty className="py-10">
                <EmptyHeader>
                  <EmptyMedia>
                    <FileText />
                  </EmptyMedia>
                  <EmptyTitle>No digital prescriptions yet</EmptyTitle>
                  <EmptyDescription>
                    Signed prescriptions issued after your consultations will appear here with PDF
                    download access.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {prescriptions.map((rx) => (
                  <Card key={rx.id} className="justify-between">
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="outline" className="font-mono text-xs">
                          {rx.prescriptionNumber}
                        </Badge>
                        <Badge variant="success">
                          <ShieldCheck className="size-3" />
                          SHA-256 Verified
                        </Badge>
                      </div>
                      <CardTitle className="text-base">{rx.diagnosis}</CardTitle>
                      <CardDescription>
                        {rx.doctor?.fullName ?? 'Physician'} —{' '}
                        {formatFullDateTimeInTimezone(rx.issuedAt, displayTimezone)}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-1.5">
                      {rx.medications.map((med, idx) => (
                        <Badge key={`${med.drugName}-${idx}`} variant="secondary">
                          {med.drugName} {med.strength} ({med.frequency})
                        </Badge>
                      ))}
                    </CardContent>
                    <CardFooter>
                      <Button
                        type="button"
                        size="sm"
                        className="w-full"
                        onClick={() => setViewerRx(rx)}
                      >
                        <FileText className="size-4" />
                        Inspect & Download Rx PDF
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Longitudinal EHR Timeline */}
          <div className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Activity className="text-primary size-5" />
              Electronic Health Record (EHR) Timeline
            </h2>

            {recordsQuery.isLoading ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
            ) : medicalRecords.length === 0 ? (
              <Empty className="py-10">
                <EmptyHeader>
                  <EmptyMedia>
                    <ClipboardList />
                  </EmptyMedia>
                  <EmptyTitle>No clinical records recorded yet</EmptyTitle>
                  <EmptyDescription>
                    Your consultation notes, vitals, and diagnostic entries appear here
                    automatically.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="flex flex-col gap-3">
                {medicalRecords.map((rec) => (
                  <Card key={rec.id}>
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="info" className="capitalize">
                            {rec.recordType.replace(/_/g, ' ')}
                          </Badge>
                          <CardTitle className="text-base">{rec.title}</CardTitle>
                        </div>
                        <span className="text-muted-foreground text-xs">
                          {formatFullDateTimeInTimezone(rec.recordedAt, displayTimezone)}
                        </span>
                      </div>
                      {rec.doctorName && (
                        <CardDescription>
                          {rec.doctorName}
                          {rec.doctorSpecialty ? ` (${rec.doctorSpecialty})` : ''}
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardContent className="flex flex-col gap-2">
                      <p className="text-muted-foreground text-sm leading-relaxed">{rec.summary}</p>
                      {rec.vitals && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <HeartPulse className="text-primary size-3.5" />
                          {rec.vitals.bloodPressure && (
                            <Badge variant="outline" className="tabular-nums">
                              BP {rec.vitals.bloodPressure}
                            </Badge>
                          )}
                          {rec.vitals.heartRateBpm && (
                            <Badge variant="outline" className="tabular-nums">
                              HR {rec.vitals.heartRateBpm} bpm
                            </Badge>
                          )}
                          {rec.vitals.spo2Percent && (
                            <Badge variant="outline" className="tabular-nums">
                              SpO2 {rec.vitals.spo2Percent}%
                            </Badge>
                          )}
                        </div>
                      )}
                    </CardContent>
                    {rec.prescriptionId && (
                      <CardFooter>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openPrescriptionById(rec.prescriptionId!)}
                        >
                          <FileText className="size-3.5" />
                          Open Linked Rx PDF
                        </Button>
                      </CardFooter>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        {/* BILLING & PULSEPAY RECEIPTS TAB */}
        <TabsContent value="payments" className="flex flex-col gap-4">
          {paymentsQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Skeleton className="h-36 w-full rounded-xl" />
              <Skeleton className="h-36 w-full rounded-xl" />
            </div>
          ) : payments.length === 0 ? (
            <Empty className="py-12">
              <EmptyHeader>
                <EmptyMedia>
                  <Receipt />
                </EmptyMedia>
                <EmptyTitle>No PulsePay transactions yet</EmptyTitle>
                <EmptyDescription>
                  Receipts and downloadable GST/INR invoices for paid consultations appear here.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {payments.map((pi) => (
                <Card key={pi.id} className="justify-between">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline" className="font-mono text-xs">
                        {pi.receiptNumber || pi.intentId}
                      </Badge>
                      <Badge
                        variant={
                          pi.status === 'succeeded'
                            ? 'success'
                            : pi.status === 'refunded'
                              ? 'warning'
                              : pi.status === 'failed'
                                ? 'destructive'
                                : 'secondary'
                        }
                        className="capitalize"
                      >
                        {pi.status === 'succeeded' ? 'Paid' : pi.status}
                      </Badge>
                    </div>
                    <CardTitle className="flex items-center justify-between gap-2 text-base">
                      <span>{pi.doctorName || 'Consultation'}</span>
                      <span className="tabular-nums font-bold">
                        {formatCurrency(pi.amount, pi.currency)}
                      </span>
                    </CardTitle>
                    <CardDescription>
                      {pi.doctorSpecialty ? `${pi.doctorSpecialty} · ` : ''}
                      {pi.paidAt
                        ? formatFullDateTimeInTimezone(pi.paidAt, displayTimezone)
                        : formatFullDateTimeInTimezone(pi.createdAt, displayTimezone)}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="text-muted-foreground flex flex-col gap-1 text-xs">
                    <div>
                      Method:{' '}
                      <span className="font-semibold uppercase text-foreground">
                        {pi.paymentMethodType?.replace('_', ' ') || 'Pending'}
                      </span>
                    </div>
                    {pi.transactionReference && (
                      <div className="font-mono">Txn Ref: {pi.transactionReference}</div>
                    )}
                    {pi.refundReference && (
                      <div className="text-amber-600 dark:text-amber-400 font-mono">
                        Refund Ref: {pi.refundReference}
                      </div>
                    )}
                  </CardContent>
                  <CardFooter>
                    {(pi.status === 'succeeded' || pi.status === 'refunded') && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => setViewerPayment(pi)}
                      >
                        <Receipt className="size-4" />
                        View &amp; Download Invoice PDF
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* HEALTH PROFILE TAB */}
        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>Personal Health & Allergy Profile</CardTitle>
              <CardDescription>
                Physicians review these allergies and chronic conditions before signing digital
                prescriptions.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveHealthProfile} className="flex flex-col gap-5">
                <FieldGroup>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field>
                      <FieldLabel htmlFor="prof-dob">Date of Birth</FieldLabel>
                      <Input
                        id="prof-dob"
                        type="date"
                        required
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                      />
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="prof-gender">Gender</FieldLabel>
                      <Select
                        value={gender}
                        onValueChange={(v) => setGender(v as PatientProfileDTO['gender'])}
                      >
                        <SelectTrigger id="prof-gender">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="female">Female</SelectItem>
                            <SelectItem value="male">Male</SelectItem>
                            <SelectItem value="non-binary">Non-binary</SelectItem>
                            <SelectItem value="prefer-not-to-say">Prefer not to say</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="prof-blood">Blood Group</FieldLabel>
                      <Select
                        value={bloodGroup}
                        onValueChange={(v) => setBloodGroup(v as PatientProfileDTO['bloodGroup'])}
                      >
                        <SelectTrigger id="prof-blood">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'] as const).map(
                              (bg) => (
                                <SelectItem key={bg} value={bg}>
                                  {bg}
                                </SelectItem>
                              )
                            )}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>

                  <TagListEditor
                    id="prof-allergies"
                    label="Recorded Allergies"
                    placeholder="Add allergy (e.g., Penicillin, Latex, Peanuts)"
                    values={allergies}
                    onChange={setAllergies}
                    badgeVariant="destructive"
                  />

                  <TagListEditor
                    id="prof-conditions"
                    label="Chronic Conditions"
                    placeholder="Add chronic condition (e.g., Asthma, Hypertension)"
                    values={chronicConditions}
                    onChange={setChronicConditions}
                    badgeVariant="warning"
                  />

                  <TagListEditor
                    id="prof-meds"
                    label="Current Ongoing Medications"
                    placeholder="Add medication (e.g., Lisinopril 10mg)"
                    values={currentMedications}
                    onChange={setCurrentMedications}
                    badgeVariant="secondary"
                  />

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="prof-ins-provider">Insurance Provider</FieldLabel>
                      <Input
                        id="prof-ins-provider"
                        value={insuranceProvider}
                        onChange={(e) => setInsuranceProvider(e.target.value)}
                        placeholder="e.g., BlueCross BlueShield"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="prof-ins-policy">Policy Number</FieldLabel>
                      <Input
                        id="prof-ins-policy"
                        value={insurancePolicyNumber}
                        onChange={(e) => setInsurancePolicyNumber(e.target.value)}
                        placeholder="e.g., POL-8829104"
                        className="font-mono"
                      />
                    </Field>
                  </div>

                  <FieldSet>
                    <FieldLegend>Emergency Contact</FieldLegend>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <Field>
                        <FieldLabel htmlFor="emerg-name">Full Name</FieldLabel>
                        <Input
                          id="emerg-name"
                          value={emergencyName}
                          onChange={(e) => setEmergencyName(e.target.value)}
                          placeholder="Jordan Carter"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="emerg-rel">Relationship</FieldLabel>
                        <Input
                          id="emerg-rel"
                          value={emergencyRelationship}
                          onChange={(e) => setEmergencyRelationship(e.target.value)}
                          placeholder="Spouse / Parent"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="emerg-phone">Phone</FieldLabel>
                        <Input
                          id="emerg-phone"
                          value={emergencyPhone}
                          onChange={(e) => setEmergencyPhone(e.target.value)}
                          placeholder="+1-555-0148"
                        />
                      </Field>
                    </div>
                  </FieldSet>
                </FieldGroup>

                <div className="flex justify-end">
                  <Button type="submit" disabled={updateProfileMutation.isPending}>
                    {updateProfileMutation.isPending ? (
                      <>
                        <Spinner />
                        Saving profile...
                      </>
                    ) : (
                      <>
                        <Save className="size-4" />
                        Save Health Profile
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Cancel Appointment AlertDialog */}
      <AlertDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Cancel appointment {cancelTarget?.appointmentCode}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This immediately releases the time slot back to the clinic schedule so other patients
              can book it.
              {cancelTarget?.paymentStatus === 'paid' && (
                <span className="text-foreground mt-2 block font-medium">
                  Cancelling will trigger an automatic full PulsePay refund of{' '}
                  {formatCurrency(
                    cancelTarget.consultationFee,
                    cancelTarget.doctor?.currency ?? 'INR'
                  )}{' '}
                  back to your original payment method.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="cancel-reason-input">Reason (Optional)</FieldLabel>
            <Input
              id="cancel-reason-input"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Schedule conflict, symptoms resolved"
            />
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Appointment</AlertDialogCancel>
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

      <RescheduleDialog
        appointment={rescheduleTarget}
        open={Boolean(rescheduleTarget)}
        onOpenChange={(open) => {
          if (!open) setRescheduleTarget(null);
        }}
      />

      <PrescriptionViewerDialog
        prescription={viewerRx}
        open={Boolean(viewerRx)}
        onOpenChange={(open) => {
          if (!open) setViewerRx(null);
        }}
      />

      <DoctorReviewDialog
        appointment={reviewTarget}
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => {
          if (!open) setReviewTarget(null);
        }}
      />

      <PaymentReceiptDialog
        payment={viewerPayment}
        open={Boolean(viewerPayment)}
        onOpenChange={(open) => {
          if (!open) setViewerPayment(null);
        }}
      />
    </div>
  );
}
