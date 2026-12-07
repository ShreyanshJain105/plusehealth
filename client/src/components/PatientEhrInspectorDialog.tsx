import * as React from 'react';
import {
  Activity,
  AlertTriangle,
  ClipboardList,
  FileText,
  HeartPulse,
  ShieldAlert,
} from 'lucide-react';
import { PrescriptionViewerDialog } from '@/components/PrescriptionViewerDialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { usePatientRecordsQuery } from '@/hooks/usePulseHealthQueries';
import { getApiErrorMessage } from '@/lib/api';
import { formatFullDateTimeInTimezone } from '@/lib/date';
import { useUiStore } from '@/stores/uiStore';
import type { PrescriptionDTO } from '@/types/contracts';

interface PatientEhrInspectorDialogProps {
  patientId: string | null;
  patientName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PatientEhrInspectorDialog({
  patientId,
  patientName,
  open,
  onOpenChange,
}: PatientEhrInspectorDialogProps) {
  const displayTimezone = useUiStore((s) => s.displayTimezone);
  const recordsQuery = usePatientRecordsQuery(open && patientId ? patientId : undefined);
  const [selectedRx, setSelectedRx] = React.useState<PrescriptionDTO | null>(null);

  const bundle = recordsQuery.data;
  const profile = bundle?.profile;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardList className="text-primary size-5" />
              Patient Electronic Health Record (EHR)
            </DialogTitle>
            <DialogDescription>
              {patientName || profile?.user?.fullName || 'Patient'} — longitudinal clinical timeline,
              allergies, vitals, and verified prescriptions.
            </DialogDescription>
          </DialogHeader>

          {recordsQuery.isLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-32 w-full rounded-xl" />
              <Skeleton className="h-32 w-full rounded-xl" />
            </div>
          ) : recordsQuery.isError ? (
            <Alert variant="destructive">
              <ShieldAlert className="size-4" />
              <AlertTitle>Unable to load patient EHR</AlertTitle>
              <AlertDescription>
                {getApiErrorMessage(recordsQuery.error, 'Access denied or record unavailable.')}
              </AlertDescription>
            </Alert>
          ) : (
            <div className="flex flex-col gap-5">
              {/* Patient Clinical Snapshot */}
              {profile && (
                <div className="bg-muted/35 flex flex-col gap-3 rounded-xl border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">DOB: {profile.dateOfBirth}</Badge>
                      <Badge variant="secondary" className="capitalize">
                        {profile.gender}
                      </Badge>
                      <Badge variant="info">Blood Group: {profile.bloodGroup}</Badge>
                    </div>
                  </div>

                  {profile.allergies.length > 0 && (
                    <Alert variant="destructive">
                      <AlertTriangle className="size-4" />
                      <AlertTitle>Recorded Allergies</AlertTitle>
                      <AlertDescription className="flex flex-wrap gap-1.5 pt-1">
                        {profile.allergies.map((a) => (
                          <Badge key={a} variant="destructive">
                            {a}
                          </Badge>
                        ))}
                      </AlertDescription>
                    </Alert>
                  )}

                  {profile.chronicConditions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-muted-foreground text-xs font-medium">
                        Chronic conditions:
                      </span>
                      {profile.chronicConditions.map((c) => (
                        <Badge key={c} variant="warning">
                          {c}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {profile.currentMedications.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-muted-foreground text-xs font-medium">
                        Current medications:
                      </span>
                      {profile.currentMedications.map((m) => (
                        <Badge key={m} variant="secondary">
                          {m}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {profile.latestVitals && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <HeartPulse className="text-primary size-4" />
                      <span className="text-xs font-semibold">Latest Vitals:</span>
                      {profile.latestVitals.bloodPressure && (
                        <Badge variant="outline" className="tabular-nums">
                          BP {profile.latestVitals.bloodPressure}
                        </Badge>
                      )}
                      {profile.latestVitals.heartRateBpm && (
                        <Badge variant="outline" className="tabular-nums">
                          HR {profile.latestVitals.heartRateBpm} bpm
                        </Badge>
                      )}
                      {profile.latestVitals.temperatureC && (
                        <Badge variant="outline" className="tabular-nums">
                          Temp {profile.latestVitals.temperatureC}°C
                        </Badge>
                      )}
                      {profile.latestVitals.spo2Percent && (
                        <Badge variant="outline" className="tabular-nums">
                          SpO2 {profile.latestVitals.spo2Percent}%
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Past Prescriptions */}
              {bundle && bundle.prescriptions.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                    <FileText className="text-primary size-4" />
                    Issued Prescriptions ({bundle.prescriptions.length})
                  </h3>
                  <div className="flex flex-col gap-2">
                    {bundle.prescriptions.map((rx) => (
                      <div
                        key={rx.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                      >
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold">
                              {rx.prescriptionNumber}
                            </span>
                            <span className="text-sm font-medium">{rx.diagnosis}</span>
                          </div>
                          <span className="text-muted-foreground text-xs">
                            {formatFullDateTimeInTimezone(rx.issuedAt, displayTimezone)} —{' '}
                            {rx.medications.length} medication(s)
                          </span>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedRx(rx)}
                        >
                          <FileText className="size-3.5" />
                          View Rx PDF
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Separator />

              {/* Chronological Medical Records */}
              <div className="flex flex-col gap-2.5">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Activity className="text-primary size-4" />
                  Clinical Timeline ({bundle?.records.length ?? 0})
                </h3>

                {!bundle || bundle.records.length === 0 ? (
                  <Empty className="py-6">
                    <EmptyHeader>
                      <EmptyMedia>
                        <ClipboardList />
                      </EmptyMedia>
                      <EmptyTitle>No historical records yet</EmptyTitle>
                      <EmptyDescription>
                        Consultation summaries and issued prescriptions will appear chronologically
                        here.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {bundle.records.map((rec) => (
                      <div key={rec.id} className="bg-card flex flex-col gap-1.5 rounded-lg border p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="capitalize">
                              {rec.recordType.replace(/_/g, ' ')}
                            </Badge>
                            <span className="text-sm font-semibold">{rec.title}</span>
                          </div>
                          <span className="text-muted-foreground text-xs">
                            {formatFullDateTimeInTimezone(rec.recordedAt, displayTimezone)}
                          </span>
                        </div>
                        <p className="text-muted-foreground text-xs leading-relaxed">
                          {rec.summary}
                        </p>
                        {rec.doctorName && (
                          <span className="text-muted-foreground text-[11px]">
                            Clinician: {rec.doctorName}
                            {rec.doctorSpecialty ? ` (${rec.doctorSpecialty})` : ''}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Close EHR
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PrescriptionViewerDialog
        prescription={selectedRx}
        open={Boolean(selectedRx)}
        onOpenChange={(v) => {
          if (!v) setSelectedRx(null);
        }}
      />
    </>
  );
}
