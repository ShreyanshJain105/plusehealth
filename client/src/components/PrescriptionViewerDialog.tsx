import * as React from 'react';
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  Pill,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getPrescriptionPdfUrl } from '@/lib/api';
import { formatFullDateTimeInTimezone } from '@/lib/date';
import { formatDateLong } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import type { PrescriptionDTO } from '@/types/contracts';

interface PrescriptionViewerDialogProps {
  prescription: PrescriptionDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PrescriptionViewerDialog({
  prescription,
  open,
  onOpenChange,
}: PrescriptionViewerDialogProps) {
  const displayTimezone = useUiStore((s) => s.displayTimezone);
  const [copiedHash, setCopiedHash] = React.useState(false);

  if (!prescription) return null;

  const inlinePdfUrl = getPrescriptionPdfUrl(prescription.id, true);
  const downloadPdfUrl = getPrescriptionPdfUrl(prescription.id, false);
  const shortHash = `${prescription.verificationHash.slice(0, 12)}...${prescription.verificationHash.slice(-8)}`;

  async function handleCopyHash() {
    if (!prescription) return;
    try {
      await navigator.clipboard.writeText(prescription.verificationHash);
      setCopiedHash(true);
      toast.success('SHA-256 verification hash copied');
      window.setTimeout(() => setCopiedHash(false), 2000);
    } catch {
      toast.error('Unable to copy hash to clipboard');
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2">
              <FileText className="text-primary size-5" />
              Digital Prescription {prescription.prescriptionNumber}
            </DialogTitle>
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="success" className="font-mono text-[11px]">
                  <ShieldCheck className="size-3" />
                  SHA-256: {shortHash}
                </Badge>
              </TooltipTrigger>
              <TooltipContent className="max-w-sm break-all font-mono text-[11px]">
                {prescription.verificationHash}
              </TooltipContent>
            </Tooltip>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={handleCopyHash}
            >
              {copiedHash ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copiedHash ? 'Copied' : 'Copy hash'}
            </Button>
          </div>
          <DialogDescription>
            Issued {formatFullDateTimeInTimezone(prescription.issuedAt, displayTimezone)}
            {prescription.doctor
              ? ` by ${prescription.doctor.fullName} (${prescription.doctor.specialty}, License ${prescription.doctor.licenseNumber})`
              : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5">
          {/* Patient & Diagnosis Banner */}
          <div className="bg-muted/40 grid grid-cols-1 gap-3 rounded-xl border p-4 sm:grid-cols-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-muted-foreground text-xs font-medium">Patient</span>
              <span className="text-sm font-semibold">
                {prescription.patient?.fullName ?? 'Verified Patient'}
              </span>
              {prescription.patient?.bloodGroup && (
                <span className="text-muted-foreground text-xs">
                  Blood Group: {prescription.patient.bloodGroup}
                  {prescription.patient.dateOfBirth
                    ? ` | DOB: ${prescription.patient.dateOfBirth}`
                    : ''}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-0.5 sm:col-span-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground text-xs font-medium">Diagnosis</span>
                {prescription.icd10Code && (
                  <Badge variant="outline" className="font-mono text-[11px]">
                    ICD-10: {prescription.icd10Code}
                  </Badge>
                )}
                {prescription.allergyAcknowledged && (
                  <Badge variant="info">Allergies reviewed</Badge>
                )}
              </div>
              <span className="text-sm font-semibold">{prescription.diagnosis}</span>
              {prescription.clinicalSummary && (
                <p className="text-muted-foreground text-xs leading-relaxed">
                  {prescription.clinicalSummary}
                </p>
              )}
            </div>
          </div>

          {/* Recorded Vitals */}
          {prescription.vitals &&
            (prescription.vitals.bloodPressure ||
              prescription.vitals.heartRateBpm ||
              prescription.vitals.temperatureC ||
              prescription.vitals.spo2Percent ||
              prescription.vitals.weightKg) && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground text-xs font-semibold">Vitals:</span>
                {prescription.vitals.bloodPressure && (
                  <Badge variant="secondary" className="tabular-nums">
                    BP {prescription.vitals.bloodPressure}
                  </Badge>
                )}
                {prescription.vitals.heartRateBpm && (
                  <Badge variant="secondary" className="tabular-nums">
                    HR {prescription.vitals.heartRateBpm} bpm
                  </Badge>
                )}
                {prescription.vitals.temperatureC && (
                  <Badge variant="secondary" className="tabular-nums">
                    Temp {prescription.vitals.temperatureC}°C
                  </Badge>
                )}
                {prescription.vitals.spo2Percent && (
                  <Badge variant="secondary" className="tabular-nums">
                    SpO2 {prescription.vitals.spo2Percent}%
                  </Badge>
                )}
                {prescription.vitals.weightKg && (
                  <Badge variant="secondary" className="tabular-nums">
                    Weight {prescription.vitals.weightKg} kg
                  </Badge>
                )}
              </div>
            )}

          {/* Medication Schedule */}
          <div className="flex flex-col gap-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Pill className="text-primary size-4" />
              Prescribed Medications ({prescription.medications.length})
            </h3>

            <div className="grid grid-cols-1 gap-2.5">
              {prescription.medications.map((med, idx) => (
                <div
                  key={`${med.drugName}-${idx}`}
                  className="bg-card flex flex-col gap-2 rounded-lg border p-3.5 shadow-2xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">
                          {med.drugName} {med.strength}
                        </span>
                        <Badge variant="secondary" className="capitalize">
                          {med.form} — {med.route}
                        </Badge>
                        {med.genericName && (
                          <span className="text-muted-foreground text-xs">
                            ({med.genericName})
                          </span>
                        )}
                      </div>
                      <span className="text-muted-foreground text-xs">{med.instructions}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="font-mono">
                        {med.frequency}
                      </Badge>
                      <Badge variant="info" className="tabular-nums">
                        {med.durationDays}d ({med.totalQuantity} total)
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-muted-foreground flex items-center gap-1 text-xs">
                      <Clock className="size-3" />
                      Schedule ({med.dosesPerDay}/day):
                    </span>
                    {med.doseTimes.map((time, tIdx) => (
                      <Badge
                        key={`${time}-${tIdx}`}
                        variant="outline"
                        className="bg-accent/50 font-mono text-[11px] tabular-nums"
                      >
                        {time}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Labs & Follow-Up */}
          {(prescription.labTestsRecommended.length > 0 || prescription.followUpDate) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              {prescription.labTestsRecommended.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <FlaskConical className="text-primary size-4" />
                  <span className="text-xs font-semibold">Recommended Labs:</span>
                  {prescription.labTestsRecommended.map((lab) => (
                    <Badge key={lab} variant="secondary">
                      {lab}
                    </Badge>
                  ))}
                </div>
              )}
              {prescription.followUpDate && (
                <div className="text-xs">
                  <span className="text-muted-foreground">Follow-up: </span>
                  <span className="font-semibold">
                    {formatDateLong(prescription.followUpDate, displayTimezone)}
                  </span>
                </div>
              )}
            </div>
          )}

          <Separator />

          {/* Embedded PDF Document Preview */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Official Signed Rx PDF Preview</span>
              <a
                href={inlinePdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
              >
                Open in new tab
                <ExternalLink className="size-3" />
              </a>
            </div>
            <iframe
              title={`Prescription ${prescription.prescriptionNumber} PDF`}
              src={inlinePdfUrl}
              className="bg-muted h-[320px] w-full rounded-lg border sm:h-[460px]"
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button asChild>
            <a
              href={downloadPdfUrl}
              download={`Prescription-${prescription.prescriptionNumber}.pdf`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Download className="size-4" />
              Download PDF
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
