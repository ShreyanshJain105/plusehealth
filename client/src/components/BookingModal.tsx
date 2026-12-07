import * as React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  Timer,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { PulsePayCheckout } from '@/components/PulsePayCheckout';
import { SlotSchedulePicker } from '@/components/SlotSchedulePicker';
import { UserAvatar } from '@/components/UserAvatar';
import { VideoCallCard } from '@/components/VideoCallCard';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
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
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  useBookAppointmentMutation,
  useCreatePaymentIntentMutation,
  useDoctorSlotsQuery,
  useHoldSlotMutation,
} from '@/hooks/usePulseHealthQueries';
import { getApiErrorCode, getApiErrorMessage, getApiHttpStatus } from '@/lib/api';
import { downloadAppointmentIcs } from '@/lib/calendar';
import {
  formatFullDateTimeInTimezone,
  formatHoldCountdown,
  getTodayDateStr,
} from '@/lib/date';
import { formatCurrency } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import type {
  AppointmentDTO,
  DoctorProfileDTO,
  PaymentIntentDTO,
  TimeSlotDTO,
} from '@/types/contracts';

interface BookingModalProps {
  doctor: DoctorProfileDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBooked?: (appointment: AppointmentDTO) => void;
}

export function BookingModal({ doctor, open, onOpenChange, onBooked }: BookingModalProps) {
  const displayTimezone = useUiStore((s) => s.displayTimezone);
  const [selectedDate, setSelectedDate] = React.useState<string>('');
  const [heldAppointment, setHeldAppointment] = React.useState<AppointmentDTO | null>(null);
  const [pendingHoldSlot, setPendingHoldSlot] = React.useState<string | undefined>(undefined);
  const [conflictMessage, setConflictMessage] = React.useState<string | null>(null);
  const [nowMs, setNowMs] = React.useState<number>(() => Date.now());

  const [step, setStep] = React.useState<'intake' | 'payment' | 'confirmed'>('intake');
  const [paymentIntent, setPaymentIntent] = React.useState<PaymentIntentDTO | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] = React.useState<AppointmentDTO | null>(
    null
  );

  const [visitType, setVisitType] = React.useState<'video' | 'in-person'>('video');
  const [chiefComplaint, setChiefComplaint] = React.useState('');
  const [symptomsRaw, setSymptomsRaw] = React.useState('');
  const [severity, setSeverity] = React.useState<'mild' | 'moderate' | 'severe'>('moderate');
  const [duration, setDuration] = React.useState('');
  const [additionalNotes, setAdditionalNotes] = React.useState('');

  const intakeRef = React.useRef<HTMLDivElement>(null);

  const holdMutation = useHoldSlotMutation();
  const createIntentMutation = useCreatePaymentIntentMutation();
  const bookMutation = useBookAppointmentMutation();
  const slotsQuery = useDoctorSlotsQuery(doctor?.id, selectedDate);

  React.useEffect(() => {
    if (open && doctor) {
      const initialDate = doctor.nextAvailableSlot?.date ?? getTodayDateStr(doctor.timezone);
      setSelectedDate(initialDate);
      setHeldAppointment(null);
      setPendingHoldSlot(undefined);
      setConflictMessage(null);
      setStep('intake');
      setPaymentIntent(null);
      setConfirmedAppointment(null);
      setVisitType('video');
      setChiefComplaint('');
      setSymptomsRaw('');
      setSeverity('moderate');
      setDuration('');
      setAdditionalNotes('');
    }
  }, [open, doctor]);

  React.useEffect(() => {
    if (!heldAppointment?.holdExpiresAt) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [heldAppointment?.holdExpiresAt]);

  const holdCountdown = heldAppointment?.holdExpiresAt
    ? formatHoldCountdown(heldAppointment.holdExpiresAt, nowMs)
    : null;

  React.useEffect(() => {
    if (holdCountdown?.expired && heldAppointment && step !== 'confirmed') {
      setHeldAppointment(null);
      setStep('intake');
      toast.warning('Your temporary slot hold expired. Please select a slot again.');
      void slotsQuery.refetch();
    }
  }, [holdCountdown?.expired, heldAppointment, step, slotsQuery]);

  if (!doctor) return null;

  const doctorName = doctor.user?.fullName
    ? `Dr. ${doctor.user.fullName.replace(/^Dr\.?\s*/i, '')}`
    : 'Attending Clinician';

  async function handleSelectSlot(slot: TimeSlotDTO) {
    if (!doctor) return;
    setConflictMessage(null);
    setPendingHoldSlot(slot.timeSlot);

    try {
      const held = await holdMutation.mutateAsync({
        doctorId: doctor.id,
        date: selectedDate,
        timeSlot: slot.timeSlot,
        patientTimezone: displayTimezone,
        visitType,
      });
      setHeldAppointment(held);
      setNowMs(Date.now());
      if (window.innerWidth < 1024) {
        window.setTimeout(() => {
          intakeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 120);
      }
    } catch (err) {
      const status = getApiHttpStatus(err);
      const code = getApiErrorCode(err);
      const message = getApiErrorMessage(err, 'Could not hold the selected slot.');
      if (status === 409 || code?.startsWith('SLOT_')) {
        setConflictMessage(`${message} Live availability has been refreshed below.`);
        setHeldAppointment(null);
        await slotsQuery.refetch();
      }
      toast.error(message);
    } finally {
      setPendingHoldSlot(undefined);
    }
  }

  async function finalizeBookedAppointment(paidIntent: PaymentIntentDTO) {
    if (!doctor || !heldAppointment) return;
    const symptoms = symptomsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const booked = await bookMutation.mutateAsync({
        doctorId: doctor.id,
        date: heldAppointment.date,
        timeSlot: heldAppointment.timeSlot,
        patientTimezone: displayTimezone,
        visitType,
        holdAppointmentId: heldAppointment.id,
        paymentIntentId: paidIntent.intentId,
        intake: {
          chiefComplaint: chiefComplaint.trim(),
          symptoms,
          severity,
          duration: duration.trim() || undefined,
          additionalNotes: additionalNotes.trim() || undefined,
        },
      });
      toast.success(
        `Paid ${formatCurrency(paidIntent.amount, paidIntent.currency)} · Booking ${booked.appointmentCode} confirmed!`
      );
      setHeldAppointment(null);
      setConfirmedAppointment(booked);
      setStep('confirmed');
    } catch (err) {
      const status = getApiHttpStatus(err);
      const code = getApiErrorCode(err);
      const message = getApiErrorMessage(err, 'Unable to finalize appointment booking.');
      if (status === 409 || code?.startsWith('SLOT_')) {
        setConflictMessage(
          `${message} Your PulsePay payment (${paidIntent.intentId}) is safe — pick another open slot and finalize.`
        );
        setHeldAppointment(null);
        await slotsQuery.refetch();
      }
      toast.error(message);
    }
  }

  async function handleProceedToCheckout(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!doctor) return;

    if (!heldAppointment) {
      toast.error('Please select an available time slot first to lock your hold.');
      return;
    }

    if (chiefComplaint.trim().length < 3) {
      toast.error('Please enter your chief complaint (at least 3 characters).');
      return;
    }

    // If user already paid and needed to pick a new slot after a 409, finalize directly
    if (paymentIntent && paymentIntent.status === 'succeeded') {
      await finalizeBookedAppointment(paymentIntent);
      return;
    }

    try {
      const intent = await createIntentMutation.mutateAsync({
        doctorId: doctor.id,
        idempotencyKey: `hold_${heldAppointment.id}`,
      });
      setPaymentIntent(intent);
      setStep('payment');
      if (window.innerWidth < 1024) {
        window.setTimeout(() => {
          intakeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to initialize PulsePay checkout.'));
    }
  }

  const feeLabel = formatCurrency(doctor.consultationFee, doctor.currency || 'INR');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="canvas">
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="bg-muted-foreground/30 h-1 w-10 rounded-full" />
        </div>

        {/* Sticky Canvas Header */}
        <div className="bg-card/95 shrink-0 border-b px-4 pt-3 pb-3.5 pr-12 sm:px-6 sm:pt-5 sm:pb-4">
          <DialogHeader className="text-left">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar
                  name={doctorName}
                  avatarUrl={doctor.user?.avatarUrl}
                  className="size-11 shrink-0 border"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <DialogTitle className="truncate text-base sm:text-lg">
                      {doctorName}
                    </DialogTitle>
                    {doctor.verificationStatus === 'verified' && (
                      <Badge variant="success">
                        <ShieldCheck className="size-3" />
                        Verified
                      </Badge>
                    )}
                  </div>
                  <DialogDescription className="truncate text-xs">
                    {doctor.specialty} · {doctor.clinicAddress}
                  </DialogDescription>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:flex-col sm:items-end sm:gap-0.5">
                <Badge variant="outline" className="tabular-nums text-sm font-bold">
                  {feeLabel}
                </Badge>
                <span className="text-muted-foreground text-[11px]">
                  {doctor.slotDurationMinutes} min visit
                </span>
              </div>
            </div>
          </DialogHeader>
        </div>

        {/* Scrollable Two-Column Responsive Canvas Body */}
        <form
          id="booking-canvas-form"
          onSubmit={handleProceedToCheckout}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {conflictMessage && (
              <Alert variant="destructive" className="mb-4">
                <AlertTriangle className="size-4" />
                <AlertTitle>Slot availability changed</AlertTitle>
                <AlertDescription>{conflictMessage}</AlertDescription>
              </Alert>
            )}

            {step === 'confirmed' && confirmedAppointment ? (
              <div className="mx-auto flex max-w-2xl flex-col gap-5 py-2">
                <Alert variant="success">
                  <CheckCircle2 className="size-4" />
                  <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
                    <span>Booking &amp; Payment Confirmed ({confirmedAppointment.appointmentCode})</span>
                    {paymentIntent && (
                      <Badge variant="success" className="tabular-nums">
                        Paid {formatCurrency(paymentIntent.amount, paymentIntent.currency)}
                      </Badge>
                    )}
                  </AlertTitle>
                  <AlertDescription>
                    Scheduled for{' '}
                    <span className="font-semibold text-foreground">
                      {formatFullDateTimeInTimezone(
                        confirmedAppointment.scheduledStartUtc,
                        displayTimezone
                      )}
                    </span>{' '}
                    with {doctorName}.
                  </AlertDescription>
                </Alert>

                <VideoCallCard
                  appointment={confirmedAppointment}
                  viewerRole="patient"
                  displayTimezone={displayTimezone}
                />

                {confirmedAppointment.visitType === 'in-person' && (
                  <div className="bg-muted/35 flex items-center gap-2 rounded-xl border p-3.5 text-xs">
                    <Building2 className="text-primary size-4 shrink-0" />
                    <span>
                      In-person consultation at{' '}
                      <span className="font-semibold text-foreground">{doctor.clinicAddress}</span>.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      downloadAppointmentIcs(confirmedAppointment);
                      toast.success('Calendar invite (.ics) downloaded');
                    }}
                  >
                    <Calendar className="size-4" />
                    Add to Calendar (.ics)
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Canvas Pane: Date & Slot Matrix */}
              <div className="flex flex-col gap-4 lg:col-span-7">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-full text-xs font-bold">
                      1
                    </span>
                    <span className="text-sm font-bold">Select Date &amp; Lock Time Slot</span>
                  </div>
                  <Badge variant="secondary" className="text-[11px]">
                    Zero race-condition hold
                  </Badge>
                </div>

                <div className="bg-muted/20 rounded-xl border p-3 sm:p-4">
                  <SlotSchedulePicker
                    doctorId={doctor.id}
                    doctorTimezone={doctor.timezone}
                    displayTimezone={displayTimezone}
                    selectedDate={selectedDate}
                    onSelectDate={(d) => {
                      setSelectedDate(d);
                      setConflictMessage(null);
                    }}
                    selectedSlotTime={
                      heldAppointment?.date === selectedDate ? heldAppointment.timeSlot : undefined
                    }
                    holdPendingSlotTime={pendingHoldSlot}
                    onSelectSlot={handleSelectSlot}
                  />
                </div>

                {heldAppointment && holdCountdown && (
                  <Alert variant={holdCountdown.secondsLeft <= 60 ? 'warning' : 'success'}>
                    <Timer className="size-4" />
                    <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Locked:{' '}
                        {formatFullDateTimeInTimezone(
                          heldAppointment.scheduledStartUtc,
                          displayTimezone
                        )}
                      </span>
                      <Badge variant={holdCountdown.secondsLeft <= 60 ? 'warning' : 'success'}>
                        <span className="tabular-nums font-mono">Hold {holdCountdown.label}</span>
                      </Badge>
                    </AlertTitle>
                    <AlertDescription>
                      Slot exclusively reserved while you complete intake &amp; PulsePay checkout.
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {/* Right Canvas Pane: Step 2 (Intake) or Step 3 (PulsePay Checkout) */}
              <div ref={intakeRef} className="flex flex-col gap-4 lg:col-span-5">
                {step === 'intake' ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-full text-xs font-bold">
                          2
                        </span>
                        <span className="text-sm font-bold">Visit Mode &amp; Clinical Intake</span>
                      </div>
                      {paymentIntent && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setStep('payment')}
                          className="h-7 px-2 text-xs"
                        >
                          Back to Payment
                        </Button>
                      )}
                    </div>

                    <div className="bg-card flex flex-col gap-4 rounded-xl border p-3.5 sm:p-4">
                      <FieldGroup>
                        <Field>
                          <FieldLabel>Consultation Modality</FieldLabel>
                          <ToggleGroup
                            type="single"
                            value={visitType}
                            onValueChange={(val) => {
                              if (val === 'video' || val === 'in-person') {
                                setVisitType(val);
                              }
                            }}
                            className="grid w-full grid-cols-2"
                          >
                            <ToggleGroupItem
                              value="video"
                              aria-label="Video consultation"
                              className="h-10 w-full justify-center text-xs sm:text-sm"
                            >
                              <Video className="size-4" />
                              Video Visit
                            </ToggleGroupItem>
                            <ToggleGroupItem
                              value="in-person"
                              aria-label="In-person clinic visit"
                              className="h-10 w-full justify-center text-xs sm:text-sm"
                            >
                              <Building2 className="size-4" />
                              In-Person
                            </ToggleGroupItem>
                          </ToggleGroup>
                          <FieldDescription>
                            {visitType === 'video'
                              ? 'Generates a shared Meet video link upon payment — active only during your booked window and auto-removed when complete.'
                              : 'Physical clinic visit at the specialist location (no video link created).'}
                          </FieldDescription>
                        </Field>

                        <Field>
                          <FieldLabel htmlFor="booking-chief-complaint">Chief Complaint</FieldLabel>
                          <Input
                            id="booking-chief-complaint"
                            required
                            minLength={3}
                            maxLength={300}
                            value={chiefComplaint}
                            onChange={(e) => setChiefComplaint(e.target.value)}
                            placeholder="e.g., Persistent migraine & visual aura"
                          />
                        </Field>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor="booking-duration">Duration</FieldLabel>
                            <Input
                              id="booking-duration"
                              value={duration}
                              onChange={(e) => setDuration(e.target.value)}
                              placeholder="e.g., 4 days"
                            />
                          </Field>

                          <Field>
                            <FieldLabel htmlFor="booking-severity">Clinical Severity</FieldLabel>
                            <Select
                              value={severity}
                              onValueChange={(val) => {
                                if (val === 'mild' || val === 'moderate' || val === 'severe') {
                                  setSeverity(val);
                                }
                              }}
                            >
                              <SelectTrigger id="booking-severity">
                                <SelectValue placeholder="Select severity" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  <SelectItem value="mild">Mild — Manageable</SelectItem>
                                  <SelectItem value="moderate">Moderate — Interferes daily</SelectItem>
                                  <SelectItem value="severe">Severe — Urgent review</SelectItem>
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          </Field>
                        </div>

                        <Field>
                          <FieldLabel htmlFor="booking-symptoms">Symptoms</FieldLabel>
                          <Input
                            id="booking-symptoms"
                            value={symptomsRaw}
                            onChange={(e) => setSymptomsRaw(e.target.value)}
                            placeholder="Comma-separated (e.g., Headache, Nausea)"
                          />
                          <FieldDescription>Separate multiple symptoms with commas.</FieldDescription>
                        </Field>

                        <Field>
                          <FieldLabel htmlFor="booking-notes">Additional Clinical Context</FieldLabel>
                          <Textarea
                            id="booking-notes"
                            rows={2}
                            value={additionalNotes}
                            onChange={(e) => setAdditionalNotes(e.target.value)}
                            placeholder="Recent medications tried, triggers, or questions..."
                          />
                        </Field>
                      </FieldGroup>

                      <div className="bg-muted/40 flex flex-col gap-1.5 rounded-lg border p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Selected Slot</span>
                          <span className="font-semibold">
                            {heldAppointment ? (
                              formatFullDateTimeInTimezone(
                                heldAppointment.scheduledStartUtc,
                                displayTimezone
                              )
                            ) : (
                              <span className="text-muted-foreground font-normal">
                                Pick a slot on left
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Payable via PulsePay</span>
                          <span className="tabular-nums text-sm font-bold">{feeLabel}</span>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-full text-xs font-bold">
                          3
                        </span>
                        <span className="text-sm font-bold">PulsePay Checkout</span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setStep('intake')}
                        className="h-7 px-2 text-xs"
                      >
                        <ArrowLeft className="size-3.5" />
                        Edit Intake
                      </Button>
                    </div>

                    {paymentIntent && (
                      <PulsePayCheckout
                        intent={paymentIntent}
                        disabled={bookMutation.isPending}
                        onPaymentSucceeded={(paidIntent) => {
                          setPaymentIntent(paidIntent);
                          void finalizeBookedAppointment(paidIntent);
                        }}
                      />
                    )}
                  </>
                )}
              </div>
            </div>
            )}
          </div>

          {/* Sticky Bottom Action Bar */}
          {step === 'confirmed' && confirmedAppointment ? (
            <div className="bg-card/95 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-4 py-3 backdrop-blur-xs sm:px-6">
              <span className="text-muted-foreground text-xs">
                Booking Reference:{' '}
                <span className="font-mono font-semibold text-foreground">
                  {confirmedAppointment.appointmentCode}
                </span>
              </span>
              <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  className="flex-1 sm:flex-initial"
                >
                  Done
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    onBooked?.(confirmedAppointment);
                  }}
                  className="flex-1 sm:flex-initial"
                >
                  <CalendarCheck className="size-4" />
                  Open Patient Portal
                </Button>
              </div>
            </div>
          ) : (
            <div className="bg-card/95 flex shrink-0 flex-col gap-2 border-t px-4 py-3 backdrop-blur-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="text-muted-foreground flex items-center gap-2 text-xs">
              {heldAppointment ? (
                <>
                  <CalendarCheck className="text-primary size-4 shrink-0" />
                  <span className="truncate font-medium text-foreground">
                    {formatFullDateTimeInTimezone(
                      heldAppointment.scheduledStartUtc,
                      displayTimezone
                    )}
                  </span>
                </>
              ) : (
                <>
                  <Clock className="size-4 shrink-0" />
                  <span>Select an available time slot to enable checkout</span>
                </>
              )}
            </div>

            <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="flex-1 sm:flex-initial"
              >
                Cancel
              </Button>
              {step === 'intake' ? (
                <Button
                  type="submit"
                  disabled={
                    !heldAppointment ||
                    createIntentMutation.isPending ||
                    bookMutation.isPending ||
                    holdMutation.isPending
                  }
                  className="flex-1 sm:flex-initial"
                >
                  {createIntentMutation.isPending || bookMutation.isPending ? (
                    <>
                      <Spinner />
                      Preparing PulsePay...
                    </>
                  ) : paymentIntent?.status === 'succeeded' ? (
                    <>
                      <CheckCircle2 className="size-4" />
                      Finalize Paid Booking
                    </>
                  ) : (
                    <>
                      <Lock className="size-4" />
                      Proceed to Pay ({feeLabel})
                      <ArrowRight className="size-4" />
                    </>
                  )}
                </Button>
              ) : (
                paymentIntent?.status === 'succeeded' && (
                  <Button
                    type="button"
                    disabled={!heldAppointment || bookMutation.isPending}
                    onClick={() => void finalizeBookedAppointment(paymentIntent)}
                    className="flex-1 sm:flex-initial"
                  >
                    {bookMutation.isPending ? (
                      <>
                        <Spinner />
                        Confirming...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="size-4" />
                        Complete Booking
                      </>
                    )}
                  </Button>
                )
              )}
            </div>
          </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
