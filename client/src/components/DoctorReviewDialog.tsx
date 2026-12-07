import * as React from 'react';
import { Star } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useSubmitAppointmentReviewMutation } from '@/hooks/usePulseHealthQueries';
import { getApiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { AppointmentDTO } from '@/types/contracts';

interface DoctorReviewDialogProps {
  appointment: AppointmentDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DoctorReviewDialog({
  appointment,
  open,
  onOpenChange,
}: DoctorReviewDialogProps) {
  const reviewMutation = useSubmitAppointmentReviewMutation();
  const [rating, setRating] = React.useState(5);
  const [comment, setComment] = React.useState('');

  React.useEffect(() => {
    if (open) {
      setRating(5);
      setComment('');
    }
  }, [open, appointment?.id]);

  if (!appointment) return null;

  const docName = appointment.doctor?.user?.fullName
    ? `Dr. ${appointment.doctor.user.fullName.replace(/^Dr\.?\s*/i, '')}`
    : 'your clinician';

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!appointment) return;

    try {
      await reviewMutation.mutateAsync({
        appointmentId: appointment.id,
        rating,
        comment: comment.trim() || undefined,
      });
      toast.success('Thank you! Your rating has been recorded.');
      onOpenChange(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to submit review.'));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rate Your Consultation</DialogTitle>
          <DialogDescription>
            Share feedback for {docName} ({appointment.appointmentCode}).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel>Overall Rating</FieldLabel>
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((value) => {
                  const active = value <= rating;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRating(value)}
                      aria-label={`${value} star${value > 1 ? 's' : ''}`}
                      className="cursor-pointer rounded-md p-1.5 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Star
                        className={cn(
                          'size-7 transition-colors',
                          active
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-muted-foreground/40 hover:text-amber-300'
                        )}
                      />
                    </button>
                  );
                })}
                <span className="text-muted-foreground ml-2 text-sm font-semibold tabular-nums">
                  {rating} / 5
                </span>
              </div>
            </Field>

            <Field>
              <FieldLabel htmlFor="review-comment">Consultation Feedback (Optional)</FieldLabel>
              <Textarea
                id="review-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="How was communication, clarity of treatment plan, and timeliness?"
                maxLength={1000}
              />
            </Field>
          </FieldGroup>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={reviewMutation.isPending}>
              {reviewMutation.isPending ? (
                <>
                  <Spinner />
                  Submitting...
                </>
              ) : (
                'Submit Review'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
