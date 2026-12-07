import * as React from 'react';
import { AlertTriangle, CalendarClock } from 'lucide-react';
import { toast } from 'sonner';
import { SlotSchedulePicker } from '@/components/SlotSchedulePicker';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { useDoctorSlotsQuery, useRescheduleAppointmentMutation } from '@/hooks/usePulseHealthQueries';
import { getApiErrorMessage, getApiHttpStatus } from '@/lib/api';
import { formatFullDateTimeInTimezone, getTodayDateStr } from '@/lib/date';
import { useUiStore } from '@/stores/uiStore';
import type { AppointmentDTO, TimeSlotDTO } from '@/types/contracts';

interface RescheduleDialogProps {
  appointment: AppointmentDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RescheduleDialog({ appointment, open, onOpenChange }: RescheduleDialogProps) {
  const displayTimezone = useUiStore((s) => s.displayTimezone);
  const [selectedDate, setSelectedDate] = React.useState('');
  const [selectedSlot, setSelectedSlot] = React.useState<TimeSlotDTO | null>(null);
  const [conflictMessage, setConflictMessage] = React.useState<string | null>(null);

  const rescheduleMutation = useRescheduleAppointmentMutation();
  const slotsQuery = useDoctorSlotsQuery(appointment?.doctorId, selectedDate);

  React.useEffect(() => {
    if (open && appointment) {
      setSelectedDate(appointment.date || getTodayDateStr(appointment.doctorTimezone));
      setSelectedSlot(null);
      setConflictMessage(null);
    }
  }, [open, appointment]);

  if (!appointment) return null;

  async function handleConfirmReschedule() {
    if (!appointment || !selectedSlot) return;
    setConflictMessage(null);

    try {
      await rescheduleMutation.mutateAsync({
        appointmentId: appointment.id,
        newDate: selectedDate,
        newTimeSlot: selectedSlot.timeSlot,
        patientTimezone: displayTimezone,
      });
      toast.success('Appointment rescheduled successfully');
      onOpenChange(false);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to reschedule appointment.');
      if (getApiHttpStatus(err) === 409) {
        setConflictMessage(`${msg} Availability refreshed.`);
        setSelectedSlot(null);
        await slotsQuery.refetch();
      }
      toast.error(msg);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="canvas" className="sm:max-w-3xl lg:max-w-3xl">
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="bg-muted-foreground/30 h-1 w-10 rounded-full" />
        </div>
        <div className="bg-card/95 shrink-0 border-b px-4 pt-3 pb-3.5 pr-12 sm:px-6 sm:pt-5 sm:pb-4">
          <DialogHeader className="text-left">
            <DialogTitle>Reschedule Appointment</DialogTitle>
            <DialogDescription>
              Current visit:{' '}
              <span className="font-medium text-foreground">
                {formatFullDateTimeInTimezone(appointment.scheduledStartUtc, displayTimezone)}
              </span>{' '}
              ({appointment.appointmentCode})
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-6">
          {conflictMessage && (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertTitle>Target slot unavailable</AlertTitle>
              <AlertDescription>{conflictMessage}</AlertDescription>
            </Alert>
          )}

          <SlotSchedulePicker
            doctorId={appointment.doctorId}
            doctorTimezone={appointment.doctorTimezone}
            displayTimezone={displayTimezone}
            selectedDate={selectedDate}
            onSelectDate={(d) => {
              setSelectedDate(d);
              setSelectedSlot(null);
              setConflictMessage(null);
            }}
            selectedSlotTime={selectedSlot?.timeSlot}
            onSelectSlot={(slot) => {
              setSelectedSlot(slot);
              setConflictMessage(null);
            }}
          />

          {selectedSlot && (
            <Alert variant="success">
              <CalendarClock className="size-4" />
              <AlertTitle>New slot selected</AlertTitle>
              <AlertDescription>
                Moving visit to{' '}
                <span className="font-semibold">
                  {formatFullDateTimeInTimezone(selectedSlot.isoStartUtc, displayTimezone)}
                </span>{' '}
                (clinic {selectedSlot.timeSlot}).
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="bg-card/95 shrink-0 border-t px-4 py-3 sm:px-6">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Keep current time
          </Button>
          <Button
            type="button"
            disabled={!selectedSlot || rescheduleMutation.isPending}
            onClick={handleConfirmReschedule}
          >
            {rescheduleMutation.isPending ? (
              <>
                <Spinner />
                Rescheduling...
              </>
            ) : (
              'Confirm reschedule'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
