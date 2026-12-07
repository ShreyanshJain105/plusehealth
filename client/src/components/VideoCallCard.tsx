import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  RotateCcw,
  Video,
  VideoOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { pulseKeys, useUpdateMeetingLinkMutation } from '@/hooks/usePulseHealthQueries';
import { getApiErrorMessage } from '@/lib/api';
import { formatFullDateTimeInTimezone } from '@/lib/date';
import { cn, formatUtcInTimezone } from '@/lib/utils';
import type { AppointmentDTO } from '@/types/contracts';

const EARLY_CHECKIN_BUFFER_MS = 10 * 60 * 1000;

function formatDurationRemaining(diffMs: number): string {
  if (diffMs <= 0) return '0s';
  const totalSec = Math.ceil(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hrs}h`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

interface VideoCallCardProps {
  appointment: AppointmentDTO;
  viewerRole: 'patient' | 'doctor';
  displayTimezone: string;
}

export function VideoCallCard({ appointment, viewerRole, displayTimezone }: VideoCallCardProps) {
  const queryClient = useQueryClient();
  const updateLinkMutation = useUpdateMeetingLinkMutation();

  const [nowMs, setNowMs] = React.useState(() => Date.now());
  const [copied, setCopied] = React.useState(false);
  const [editingCustomLink, setEditingCustomLink] = React.useState(false);
  const [customUrlInput, setCustomUrlInput] = React.useState('');
  const didSyncExpiryRef = React.useRef(false);

  const videoCall = appointment.videoCall;
  const isBookedAndActiveStatus =
    appointment.status === 'pending' || appointment.status === 'confirmed';
  const hasJoinUrl = Boolean(videoCall?.joinUrl && isBookedAndActiveStatus);

  const activeFromMs = new Date(
    videoCall?.activeFrom ?? appointment.scheduledStartUtc
  ).getTime();
  const expiresAtMs = new Date(
    videoCall?.expiresAt ?? appointment.scheduledEndUtc
  ).getTime();

  const isExpiredByClock = nowMs >= expiresAtMs;

  React.useEffect(() => {
    didSyncExpiryRef.current = false;
  }, [appointment.id, videoCall?.joinUrl]);

  React.useEffect(() => {
    if (!hasJoinUrl) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasJoinUrl]);

  React.useEffect(() => {
    if (hasJoinUrl && isExpiredByClock && !didSyncExpiryRef.current) {
      didSyncExpiryRef.current = true;
      void queryClient.invalidateQueries({ queryKey: pulseKeys.appointmentsAll });
    }
  }, [hasJoinUrl, isExpiredByClock, queryClient]);

  if (appointment.visitType !== 'video') {
    return null;
  }

  // Removed / Completed / Cancelled / Window Elapsed -> never show join URL
  if (
    videoCall?.status === 'removed' ||
    appointment.status === 'completed' ||
    appointment.status === 'cancelled' ||
    (hasJoinUrl && isExpiredByClock)
  ) {
    return (
      <div className="bg-muted/45 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-xs">
        <div className="text-muted-foreground flex items-center gap-2">
          <VideoOff className="size-3.5 shrink-0" />
          <span>Video call link auto-removed — booking time window completed.</span>
        </div>
        {videoCall?.removedAt && (
          <span className="text-muted-foreground font-mono text-[11px]">
            Removed {formatFullDateTimeInTimezone(videoCall.removedAt, displayTimezone)}
          </span>
        )}
      </div>
    );
  }

  // Pending unpaid video visit -> prompt payment unlock
  if (!hasJoinUrl || !videoCall?.joinUrl) {
    if (!isBookedAndActiveStatus) return null;
    return (
      <div className="bg-muted/35 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs text-muted-foreground">
        <VideoOff className="size-3.5 shrink-0" />
        <span>
          Shared Meet/Zoom video link unlocks automatically once consultation payment succeeds.
        </span>
      </div>
    );
  }

  const isLiveWindow = nowMs >= activeFromMs - EARLY_CHECKIN_BUFFER_MS && !isExpiredByClock;
  const startLabel = formatFullDateTimeInTimezone(videoCall.activeFrom, displayTimezone);
  const endTimeOnly = formatUtcInTimezone(videoCall.expiresAt, displayTimezone, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  async function handleCopy() {
    if (!videoCall?.joinUrl) return;
    try {
      await navigator.clipboard.writeText(videoCall.joinUrl);
      setCopied(true);
      toast.success('Video consultation link copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Unable to copy link from browser.');
    }
  }

  async function handleSaveCustomLink(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = customUrlInput.trim();
    if (!/^https:\/\//i.test(trimmed)) {
      toast.error('Please enter a valid HTTPS Zoom, Google Meet, or video call URL.');
      return;
    }
    try {
      await updateLinkMutation.mutateAsync({
        appointmentId: appointment.id,
        meetingLink: trimmed,
      });
      setEditingCustomLink(false);
      setCustomUrlInput('');
      toast.success('Updated shared video call link for both clinician & patient');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to update video call link.'));
    }
  }

  async function handleRestoreAutoMeet() {
    try {
      await updateLinkMutation.mutateAsync({
        appointmentId: appointment.id,
        resetToAuto: true,
      });
      setEditingCustomLink(false);
      setCustomUrlInput('');
      toast.success('Restored auto-generated Instant Meet room');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to restore auto Meet link.'));
    }
  }

  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 rounded-xl border p-3.5 transition-colors',
        isLiveWindow
          ? 'border-emerald-500/45 bg-emerald-500/8'
          : 'border-primary/30 bg-primary/5'
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={cn(
              'flex size-7 items-center justify-center rounded-md',
              isLiveWindow ? 'bg-emerald-600 text-white' : 'bg-primary text-primary-foreground'
            )}
          >
            <Video className="size-3.5" />
          </div>
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold">{videoCall.providerLabel}</span>
              <Badge variant="outline" className="font-mono text-[10px]">
                {videoCall.roomCode}
              </Badge>
            </div>
            <span className="text-muted-foreground text-[11px]">
              Booking window only: {startLabel} – {endTimeOnly} (auto-removes at end)
            </span>
          </div>
        </div>

        <Badge variant={isLiveWindow ? 'success' : 'info'} className="tabular-nums text-[11px]">
          <Clock className="size-3" />
          {isLiveWindow
            ? `LIVE · Ends in ${formatDurationRemaining(expiresAtMs - nowMs)}`
            : `Starts in ${formatDurationRemaining(activeFromMs - nowMs)}`}
        </Badge>
      </div>

      <div className="bg-background/85 flex flex-col gap-2 rounded-lg border px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-muted-foreground truncate font-mono text-[11px]">
          {videoCall.joinUrl}
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs"
            onClick={() => void handleCopy()}
          >
            {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>

          <Button asChild size="sm" className="h-7 px-3 text-xs">
            <a href={videoCall.joinUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5" />
              Join Call
            </a>
          </Button>

          {viewerRole === 'doctor' && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => {
                setCustomUrlInput(videoCall.joinUrl ?? '');
                setEditingCustomLink((prev) => !prev);
              }}
            >
              <Link2 className="size-3.5" />
              Zoom / Meet
            </Button>
          )}
        </div>
      </div>

      {viewerRole === 'doctor' && editingCustomLink && (
        <form
          onSubmit={handleSaveCustomLink}
          className="bg-background/90 flex flex-col gap-2 rounded-lg border p-2.5 sm:flex-row sm:items-center"
        >
          <Input
            type="url"
            required
            value={customUrlInput}
            onChange={(e) => setCustomUrlInput(e.target.value)}
            placeholder="https://meet.google.com/xxx-xxxx-xxx or https://zoom.us/j/..."
            className="h-8 flex-1 text-xs font-mono"
          />
          <div className="flex items-center gap-1.5">
            <Button
              type="submit"
              size="sm"
              className="h-8 text-xs"
              disabled={updateLinkMutation.isPending}
            >
              {updateLinkMutation.isPending ? <Spinner className="size-3" /> : 'Update Link'}
            </Button>
            {videoCall.provider !== 'jitsi' && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                disabled={updateLinkMutation.isPending}
                onClick={() => void handleRestoreAutoMeet()}
              >
                <RotateCcw className="size-3" />
                Auto Meet
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
