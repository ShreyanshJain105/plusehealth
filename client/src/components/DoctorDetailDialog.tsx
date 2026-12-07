import {
  CalendarCheck,
  Clock,
  Globe2,
  GraduationCap,
  MapPin,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { UserAvatar } from '@/components/UserAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { formatShortDateInTimezone } from '@/lib/date';
import { formatCurrency, formatUtcInTimezone } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import type { DoctorProfileDTO } from '@/types/contracts';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface DoctorDetailDialogProps {
  doctor: DoctorProfileDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBook: (doctor: DoctorProfileDTO) => void;
}

export function DoctorDetailDialog({
  doctor,
  open,
  onOpenChange,
  onBook,
}: DoctorDetailDialogProps) {
  const displayTimezone = useUiStore((s) => s.displayTimezone);

  if (!doctor) return null;

  const doctorName = doctor.user?.fullName
    ? `Dr. ${doctor.user.fullName.replace(/^Dr\.?\s*/i, '')}`
    : 'Attending Clinician';

  const nextSlotLabel = doctor.nextAvailableSlot
    ? `${formatShortDateInTimezone(doctor.nextAvailableSlot.isoStartUtc, displayTimezone)}, ${formatUtcInTimezone(doctor.nextAvailableSlot.isoStartUtc, displayTimezone)}`
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-start gap-3 pr-6">
            <UserAvatar
              name={doctorName}
              avatarUrl={doctor.user?.avatarUrl}
              className="size-14 border"
            />
            <div className="flex flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle>{doctorName}</DialogTitle>
                {doctor.verificationStatus === 'verified' && (
                  <Badge variant="success">
                    <ShieldCheck className="size-3" />
                    Board Verified
                  </Badge>
                )}
              </div>
              <DialogDescription className="flex flex-wrap items-center gap-2">
                <span className="text-primary font-semibold">{doctor.specialty}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Star className="size-3.5 fill-amber-400 text-amber-400" />
                  <span className="font-semibold text-foreground">{doctor.rating.toFixed(1)}</span>
                  <span>({doctor.reviewCount} reviews)</span>
                </span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {doctor.bio && (
            <p className="text-muted-foreground text-sm leading-relaxed">{doctor.bio}</p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="bg-muted/35 rounded-xl border p-3">
              <span className="text-muted-foreground text-xs">Consultation Fee</span>
              <div className="tabular-nums text-lg font-bold">
                {formatCurrency(doctor.consultationFee, doctor.currency)}
              </div>
            </div>
            <div className="bg-muted/35 rounded-xl border p-3">
              <span className="text-muted-foreground text-xs">Experience</span>
              <div className="tabular-nums text-lg font-bold">{doctor.yearsOfExperience} years</div>
            </div>
            <div className="bg-muted/35 rounded-xl border p-3">
              <span className="text-muted-foreground text-xs">Visit Duration</span>
              <div className="tabular-nums text-lg font-bold">
                {doctor.slotDurationMinutes} mins
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {doctor.qualifications.map((q) => (
              <Badge key={q} variant="secondary">
                <GraduationCap className="size-3" />
                {q}
              </Badge>
            ))}
            {doctor.subSpecialties.map((sub) => (
              <Badge key={sub} variant="outline">
                {sub}
              </Badge>
            ))}
          </div>

          <Separator />

          <div className="text-muted-foreground grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <MapPin className="text-primary size-4 shrink-0" />
              <span>{doctor.clinicAddress}</span>
            </div>
            <div className="flex items-center gap-2">
              <Globe2 className="text-primary size-4 shrink-0" />
              <span>
                Languages: {doctor.languages.join(', ')} ({doctor.timezone})
              </span>
            </div>
            <div className="flex items-center gap-2 sm:col-span-2">
              <ShieldCheck className="text-primary size-4 shrink-0" />
              <span className="font-mono">License #: {doctor.licenseNumber}</span>
            </div>
          </div>

          <div className="bg-muted/30 flex flex-col gap-2 rounded-xl border p-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <Clock className="text-primary size-3.5" />
                Weekly Clinic Hours ({doctor.timezone})
              </span>
              {nextSlotLabel && <Badge variant="success">Next: {nextSlotLabel}</Badge>}
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {doctor.workingShifts
                .slice()
                .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
                .map((shift) => (
                  <div
                    key={shift.dayOfWeek}
                    className="bg-background flex flex-col rounded-md border px-2 py-1 text-[11px]"
                  >
                    <span className="font-semibold">{DAY_NAMES[shift.dayOfWeek]}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {shift.isAvailable ? `${shift.startTime}–${shift.endTime}` : 'Off'}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onBook(doctor);
            }}
          >
            <CalendarCheck className="size-4" />
            Book Consultation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
