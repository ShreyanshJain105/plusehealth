import { CalendarCheck, CheckCircle2, Globe2, GraduationCap, MapPin, Scale, Star, X } from 'lucide-react';
import { UserAvatar } from '@/components/UserAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatShortDateInTimezone } from '@/lib/date';
import { formatCurrency, formatUtcInTimezone } from '@/lib/utils';
import type { DoctorProfileDTO } from '@/types/contracts';

interface DoctorCompareDialogProps {
  doctors: DoctorProfileDTO[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  displayTimezone: string;
  onRemoveDoctor: (doctorId: string) => void;
  onBookDoctor: (doctor: DoctorProfileDTO) => void;
}

export function DoctorCompareDialog({
  doctors,
  open,
  onOpenChange,
  displayTimezone,
  onRemoveDoctor,
  onBookDoctor,
}: DoctorCompareDialogProps) {
  if (doctors.length === 0) return null;

  const lowestFee = Math.min(...doctors.map((d) => d.consultationFee));
  const highestRating = Math.max(...doctors.map((d) => d.rating));
  const maxExp = Math.max(...doctors.map((d) => d.yearsOfExperience));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={
          doctors.length <= 2
            ? 'max-h-[90vh] overflow-y-auto sm:max-w-3xl'
            : 'max-h-[90vh] overflow-y-auto sm:max-w-5xl'
        }
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Scale className="text-primary size-4" />
            Side-by-Side Specialist Comparison ({doctors.length})
          </DialogTitle>
          <DialogDescription>
            Compare verified qualifications, consultation fees in INR, patient ratings, and next
            available booking windows before locking a slot.
          </DialogDescription>
        </DialogHeader>

        <div
          className={
            doctors.length === 1
              ? 'grid grid-cols-1 gap-4'
              : doctors.length === 2
                ? 'grid grid-cols-1 gap-4 md:grid-cols-2'
                : 'grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'
          }
        >
          {doctors.map((doc) => {
            const doctorName = doc.user?.fullName
              ? `Dr. ${doc.user.fullName.replace(/^Dr\.?\s*/i, '')}`
              : 'Attending Clinician';
            const isBestFee = doctors.length > 1 && doc.consultationFee === lowestFee;
            const isTopRated = doctors.length > 1 && doc.rating === highestRating;
            const isMostExp = doctors.length > 1 && doc.yearsOfExperience === maxExp;
            const nextSlot = doc.nextAvailableSlot
              ? `${formatShortDateInTimezone(doc.nextAvailableSlot.isoStartUtc, displayTimezone)}, ${formatUtcInTimezone(doc.nextAvailableSlot.isoStartUtc, displayTimezone)}`
              : 'Check clinic calendar';

            return (
              <div
                key={doc.id}
                className="bg-muted/35 relative flex flex-col justify-between gap-4 rounded-xl border p-4"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar
                        name={doctorName}
                        avatarUrl={doc.user?.avatarUrl}
                        className="size-10 shrink-0 border"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold">{doctorName}</div>
                        <div className="text-primary truncate text-xs font-semibold">
                          {doc.specialty}
                        </div>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${doctorName} from comparison`}
                      onClick={() => onRemoveDoctor(doc.id)}
                      className="size-7 shrink-0"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>

                  {/* Key Metric Comparison Grid */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-background rounded-lg border p-2.5">
                      <div className="text-muted-foreground text-[11px]">Consultation Fee</div>
                      <div className="tabular-nums text-base font-extrabold">
                        {formatCurrency(doc.consultationFee, doc.currency)}
                      </div>
                      {isBestFee && (
                        <Badge variant="success" className="mt-1 text-[10px]">
                          Lowest Fee
                        </Badge>
                      )}
                    </div>

                    <div className="bg-background rounded-lg border p-2.5">
                      <div className="text-muted-foreground text-[11px]">Patient Rating</div>
                      <div className="flex items-center gap-1 text-base font-extrabold">
                        <Star className="size-3.5 fill-amber-400 text-amber-400" />
                        <span className="tabular-nums">{doc.rating.toFixed(1)}</span>
                        <span className="text-muted-foreground text-[11px] font-normal">
                          ({doc.reviewCount})
                        </span>
                      </div>
                      {isTopRated && (
                        <Badge variant="info" className="mt-1 text-[10px]">
                          Top Rated
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground flex items-center gap-1.5">
                        <GraduationCap className="size-3.5" />
                        Experience
                      </span>
                      <span className="font-semibold tabular-nums">
                        {doc.yearsOfExperience} yrs {isMostExp ? '· Most Exp' : ''}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <span className="text-muted-foreground flex shrink-0 items-center gap-1.5">
                        <CheckCircle2 className="size-3.5" />
                        Credentials
                      </span>
                      <span className="text-right font-medium">
                        {doc.qualifications.join(', ')}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <span className="text-muted-foreground flex shrink-0 items-center gap-1.5">
                        <Globe2 className="size-3.5" />
                        Languages
                      </span>
                      <span className="text-right">{doc.languages.join(', ')}</span>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <span className="text-muted-foreground flex shrink-0 items-center gap-1.5">
                        <MapPin className="size-3.5" />
                        Clinic
                      </span>
                      <span className="text-right text-muted-foreground">{doc.clinicAddress}</span>
                    </div>
                  </div>

                  <div className="bg-background rounded-lg border px-3 py-2 text-xs">
                    <span className="text-muted-foreground block text-[11px]">Next Available</span>
                    <span className="font-semibold text-primary tabular-nums">{nextSlot}</span>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    onOpenChange(false);
                    onBookDoctor(doc);
                  }}
                >
                  <CalendarCheck className="size-4" />
                  Book {doctorName.split(' ')[1] ?? 'Clinician'}
                </Button>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
