import * as React from 'react';
import {
  AlertCircle,
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useDoctorSlotsQuery } from '@/hooks/usePulseHealthQueries';
import { buildUpcomingDays, getTodayDateStr } from '@/lib/date';
import { cn, formatUtcInTimezone } from '@/lib/utils';
import type { TimeSlotDTO } from '@/types/contracts';

interface SlotSchedulePickerProps {
  doctorId: string;
  doctorTimezone: string;
  displayTimezone: string;
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  selectedSlotTime?: string;
  holdPendingSlotTime?: string;
  onSelectSlot: (slot: TimeSlotDTO) => void;
}

export function SlotSchedulePicker({
  doctorId,
  doctorTimezone,
  displayTimezone,
  selectedDate,
  onSelectDate,
  selectedSlotTime,
  holdPendingSlotTime,
  onSelectSlot,
}: SlotSchedulePickerProps) {
  const days = buildUpcomingDays(getTodayDateStr(doctorTimezone), 14);
  const slotsQuery = useDoctorSlotsQuery(doctorId, selectedDate);
  const schedule = slotsQuery.data;
  const dateStripRef = React.useRef<HTMLDivElement>(null);

  function scrollDateStrip(direction: 'left' | 'right') {
    const el = dateStripRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'left' ? -220 : 220,
      behavior: 'smooth',
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">Select consultation date</span>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-[11px] sm:text-xs">
              Clinic: <span className="font-mono font-medium">{doctorTimezone}</span>
            </span>
            <div className="hidden items-center gap-1 sm:flex">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Scroll dates left"
                onClick={() => scrollDateStrip('left')}
                className="size-6 rounded-full"
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Scroll dates right"
                onClick={() => scrollDateStrip('right')}
                className="size-6 rounded-full"
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        </div>

        <div
          ref={dateStripRef}
          role="listbox"
          aria-label="14-day schedule selector"
          className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1.5"
        >
          {days.map((day) => {
            const isSelected = day.dateStr === selectedDate;
            return (
              <button
                key={day.dateStr}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => onSelectDate(day.dateStr)}
                className={cn(
                  'flex min-h-[64px] min-w-[64px] shrink-0 snap-start cursor-pointer flex-col items-center justify-center rounded-xl border px-2.5 py-2 text-center transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-w-[68px]',
                  isSelected
                    ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                    : 'bg-card hover:border-primary/50 hover:bg-accent/50'
                )}
              >
                <span
                  className={cn(
                    'text-[11px] font-medium',
                    isSelected ? 'text-primary-foreground/85' : 'text-muted-foreground'
                  )}
                >
                  {day.isToday ? 'Today' : day.weekdayShort}
                </span>
                <span className="tabular-nums text-base leading-tight font-bold sm:text-lg">
                  {day.dayNum}
                </span>
                <span
                  className={cn(
                    'text-[10px]',
                    isSelected ? 'text-primary-foreground/85' : 'text-muted-foreground'
                  )}
                >
                  {day.monthShort}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Available time slots</span>
            {schedule?.summary.fastFilling && (
              <Badge variant="warning">
                <Flame className="size-3" />
                Fast filling ({schedule.summary.availableCount} left)
              </Badge>
            )}
          </div>
          <span className="text-muted-foreground flex items-center gap-1 text-[11px] sm:text-xs">
            <Clock className="size-3.5 shrink-0" />
            In <span className="font-medium text-foreground">{displayTimezone}</span>
          </span>
        </div>

        {slotsQuery.isLoading ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Array.from({ length: 8 }).map((_, idx) => (
              <Skeleton key={idx} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : slotsQuery.isError ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>Unable to load schedule</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>Could not fetch real-time slot availability for this date.</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => slotsQuery.refetch()}
              >
                <RefreshCw className="size-3.5" />
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : !schedule || schedule.slots.length === 0 ? (
          <Empty className="py-7">
            <EmptyHeader>
              <EmptyMedia>
                <CalendarX2 />
              </EmptyMedia>
              <EmptyTitle>No clinic hours on this date</EmptyTitle>
              <EmptyDescription>
                This clinician is off-shift or has blocked this date. Choose another day from the
                14-day calendar strip above.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {schedule.slots.map((slot) => {
                const isSelected = selectedSlotTime === slot.timeSlot;
                const isAcquiring = holdPendingSlotTime === slot.timeSlot;
                const isHeldBySelf = slot.status === 'held' && Boolean(slot.heldByCurrentUser);
                const isSelectable =
                  slot.status === 'available' ||
                  slot.status === 'fast-filling' ||
                  isHeldBySelf;

                const userLocalTime = formatUtcInTimezone(slot.isoStartUtc, displayTimezone);

                return (
                  <button
                    key={slot.timeSlot}
                    type="button"
                    disabled={!isSelectable || Boolean(holdPendingSlotTime)}
                    onClick={() => onSelectSlot(slot)}
                    aria-pressed={isSelected}
                    className={cn(
                      'relative flex min-h-[54px] flex-col items-start justify-center gap-0.5 rounded-xl border px-3 py-2 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isSelected &&
                        'border-primary bg-primary/12 ring-2 ring-primary/40 shadow-xs',
                      !isSelected &&
                        slot.status === 'available' &&
                        'border-emerald-500/30 bg-emerald-500/5 hover:border-primary hover:bg-primary/8 cursor-pointer',
                      !isSelected &&
                        slot.status === 'fast-filling' &&
                        'border-amber-500/40 bg-amber-500/8 hover:border-amber-500 hover:bg-amber-500/15 cursor-pointer',
                      !isSelected &&
                        isHeldBySelf &&
                        'border-cyan-500/40 bg-cyan-500/10 hover:border-primary cursor-pointer',
                      !isSelectable &&
                        'bg-muted/50 text-muted-foreground cursor-not-allowed opacity-60'
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="tabular-nums text-sm font-semibold">{userLocalTime}</span>
                      {isAcquiring ? (
                        <Spinner className="text-primary size-3.5" />
                      ) : slot.status === 'fast-filling' ? (
                        <Flame className="size-3.5 text-amber-600 dark:text-amber-400" />
                      ) : slot.status === 'held' && !isHeldBySelf ? (
                        <Lock className="text-muted-foreground size-3" />
                      ) : null}
                    </div>
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-muted-foreground tabular-nums font-mono text-[10px]">
                        {slot.timeSlot} clinic
                      </span>
                      <span className="text-[10px] font-medium">
                        {isSelected
                          ? 'Selected'
                          : isHeldBySelf
                            ? 'Your hold'
                            : slot.status === 'fast-filling'
                              ? 'Fast'
                              : slot.status === 'available'
                                ? 'Open'
                                : slot.status === 'held'
                                  ? 'Held'
                                  : slot.status === 'booked'
                                    ? 'Booked'
                                    : 'Past'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-emerald-500" />
                Available
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-amber-500" />
                Fast-filling
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-cyan-500" />
                Your hold
              </span>
              <span className="flex items-center gap-1.5">
                <span className="bg-muted-foreground/40 size-2.5 rounded-full" />
                Booked / Past
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
