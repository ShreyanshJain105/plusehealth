import * as React from 'react';
import {
  AlertTriangle,
  Clock,
  FilePlus2,
  Pill,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import {
  useIssuePrescriptionMutation,
  type MedicationDraftItem,
} from '@/hooks/usePulseHealthQueries';
import { getApiErrorMessage } from '@/lib/api';
import { calculateMedicationSchedule, FREQUENCY_PRESETS } from '@/lib/utils';
import type {
  AppointmentDTO,
  MedicationFrequency,
  MedicationScheduleItem,
  PrescriptionDTO,
} from '@/types/contracts';

interface PrescriptionBuilderDialogProps {
  appointment: AppointmentDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onIssued?: (prescription: PrescriptionDTO) => void;
}

interface MedicationFormRow {
  localId: string;
  drugName: string;
  genericName: string;
  strength: string;
  form: MedicationScheduleItem['form'];
  route: MedicationScheduleItem['route'];
  frequency: MedicationFrequency;
  durationDays: number;
  instructions: string;
}

const MEDICATION_FORMS: Array<{ value: MedicationScheduleItem['form']; label: string }> = [
  { value: 'tablet', label: 'Tablet' },
  { value: 'capsule', label: 'Capsule' },
  { value: 'syrup', label: 'Syrup' },
  { value: 'inhaler', label: 'Inhaler' },
  { value: 'injection', label: 'Injection' },
  { value: 'drops', label: 'Drops' },
  { value: 'topical', label: 'Topical' },
];

const MEDICATION_ROUTES: Array<{ value: MedicationScheduleItem['route']; label: string }> = [
  { value: 'oral', label: 'Oral' },
  { value: 'topical', label: 'Topical' },
  { value: 'inhaled', label: 'Inhaled' },
  { value: 'subcutaneous', label: 'Subcutaneous' },
  { value: 'ophthalmic', label: 'Ophthalmic' },
  { value: 'otic', label: 'Otic' },
];

function createEmptyMedRow(): MedicationFormRow {
  return {
    localId: crypto.randomUUID(),
    drugName: '',
    genericName: '',
    strength: '',
    form: 'tablet',
    route: 'oral',
    frequency: 'BID',
    durationDays: 7,
    instructions: 'Take after meals with water',
  };
}

export function PrescriptionBuilderDialog({
  appointment,
  open,
  onOpenChange,
  onIssued,
}: PrescriptionBuilderDialogProps) {
  const issueMutation = useIssuePrescriptionMutation();

  const [allergyAcknowledged, setAllergyAcknowledged] = React.useState(false);
  const [diagnosis, setDiagnosis] = React.useState('');
  const [icd10Code, setIcd10Code] = React.useState('');
  const [clinicalSummary, setClinicalSummary] = React.useState('');

  const [bloodPressure, setBloodPressure] = React.useState('');
  const [heartRateBpm, setHeartRateBpm] = React.useState('');
  const [temperatureC, setTemperatureC] = React.useState('');
  const [spo2Percent, setSpo2Percent] = React.useState('');
  const [weightKg, setWeightKg] = React.useState('');

  const [medications, setMedications] = React.useState<MedicationFormRow[]>([
    createEmptyMedRow(),
  ]);
  const [labTestsRaw, setLabTestsRaw] = React.useState('');
  const [followUpDate, setFollowUpDate] = React.useState('');

  const allergies = appointment?.patientProfile?.allergies ?? [];
  const hasAllergies = allergies.length > 0;

  React.useEffect(() => {
    if (open && appointment) {
      const vitals = appointment.patientProfile?.latestVitals;
      setAllergyAcknowledged((appointment.patientProfile?.allergies?.length ?? 0) === 0);
      setDiagnosis('');
      setIcd10Code('');
      setClinicalSummary('');
      setBloodPressure(vitals?.bloodPressure ?? '');
      setHeartRateBpm(vitals?.heartRateBpm ? String(vitals.heartRateBpm) : '');
      setTemperatureC(vitals?.temperatureC ? String(vitals.temperatureC) : '');
      setSpo2Percent(vitals?.spo2Percent ? String(vitals.spo2Percent) : '');
      setWeightKg(vitals?.weightKg ? String(vitals.weightKg) : '');
      setMedications([createEmptyMedRow()]);
      setLabTestsRaw('');
      setFollowUpDate('');
    }
  }, [open, appointment]);

  if (!appointment) return null;

  function updateMedRow(localId: string, patch: Partial<MedicationFormRow>) {
    setMedications((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, ...patch } : row))
    );
  }

  function removeMedRow(localId: string) {
    setMedications((prev) => (prev.length > 1 ? prev.filter((r) => r.localId !== localId) : prev));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!appointment) return;

    if (hasAllergies && !allergyAcknowledged) {
      toast.error('Please acknowledge the patient allergy alert before issuing this Rx.');
      return;
    }

    if (diagnosis.trim().length < 2) {
      toast.error('Please enter a clinical diagnosis.');
      return;
    }

    const invalidMed = medications.find(
      (m) => !m.drugName.trim() || !m.strength.trim() || m.durationDays < 1
    );
    if (invalidMed) {
      toast.error('Every medication row requires drug name, strength, and duration (1+ days).');
      return;
    }

    const parsedVitals = {
      bloodPressure: bloodPressure.trim() || undefined,
      heartRateBpm: heartRateBpm ? Number(heartRateBpm) : undefined,
      temperatureC: temperatureC ? Number(temperatureC) : undefined,
      spo2Percent: spo2Percent ? Number(spo2Percent) : undefined,
      weightKg: weightKg ? Number(weightKg) : undefined,
    };
    const hasAnyVitals = Object.values(parsedVitals).some((v) => v !== undefined);

    const medPayload: MedicationDraftItem[] = medications.map((m) => {
      const calc = calculateMedicationSchedule(m.frequency, m.durationDays);
      return {
        drugName: m.drugName.trim(),
        genericName: m.genericName.trim() || undefined,
        strength: m.strength.trim(),
        form: m.form,
        route: m.route,
        frequency: m.frequency,
        durationDays: Math.max(1, Math.min(365, Math.floor(m.durationDays || 1))),
        dosesPerDay: calc.dosesPerDay,
        doseTimes: calc.doseTimes,
        totalQuantity: calc.totalQuantity,
        instructions: m.instructions.trim() || 'Take as directed',
      };
    });

    const labTestsRecommended = labTestsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      const rx = await issueMutation.mutateAsync({
        appointmentId: appointment.id,
        diagnosis: diagnosis.trim(),
        icd10Code: icd10Code.trim() || undefined,
        clinicalSummary: clinicalSummary.trim() || undefined,
        vitals: hasAnyVitals ? parsedVitals : undefined,
        medications: medPayload,
        labTestsRecommended,
        followUpDate: followUpDate || undefined,
        allergyAcknowledged: hasAllergies ? allergyAcknowledged : true,
      });

      toast.success(`Digital Prescription ${rx.prescriptionNumber} issued & signed`);
      onOpenChange(false);
      onIssued?.(rx);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to issue prescription.'));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FilePlus2 className="text-primary size-5" />
            Digital Prescription Pad
          </DialogTitle>
          <DialogDescription>
            Encounter {appointment.appointmentCode} — Patient{' '}
            <span className="text-foreground font-medium">
              {appointment.patient?.fullName ?? 'Patient'}
            </span>{' '}
            | Chief Complaint: {appointment.intake.chiefComplaint}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {hasAllergies ? (
            <Alert variant="destructive" className="border-destructive/40 bg-destructive/8">
              <AlertTriangle className="size-4" />
              <AlertTitle className="flex flex-wrap items-center gap-2">
                Recorded Patient Allergies — Review Required
                <div className="flex flex-wrap gap-1">
                  {allergies.map((allergy) => (
                    <Badge key={allergy} variant="destructive">
                      {allergy}
                    </Badge>
                  ))}
                </div>
              </AlertTitle>
              <AlertDescription className="mt-2 flex flex-col gap-3">
                <span>
                  Confirm prescribed medications and excipients do not trigger an allergic reaction.
                </span>
                <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-background/80 p-2.5 text-foreground">
                  <Checkbox
                    id="rx-allergy-ack"
                    checked={allergyAcknowledged}
                    onCheckedChange={(checked) => setAllergyAcknowledged(Boolean(checked))}
                  />
                  <Label htmlFor="rx-allergy-ack" className="cursor-pointer text-xs font-semibold">
                    I have reviewed all recorded allergies ({allergies.join(', ')}) and confirmed
                    medication safety.
                  </Label>
                </div>
              </AlertDescription>
            </Alert>
          ) : (
            <Alert variant="success">
              <ShieldCheck className="size-4" />
              <AlertTitle>No known drug allergies on patient profile</AlertTitle>
              <AlertDescription>
                Always verify new sensitivities verbally during consultation.
              </AlertDescription>
            </Alert>
          )}

          <FieldGroup>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor="rx-diagnosis">Primary Diagnosis</FieldLabel>
                <Input
                  id="rx-diagnosis"
                  required
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="e.g., Acute Viral Upper Respiratory Infection"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="rx-icd10">ICD-10 Code</FieldLabel>
                <Input
                  id="rx-icd10"
                  value={icd10Code}
                  onChange={(e) => setIcd10Code(e.target.value)}
                  placeholder="e.g., J06.9"
                  className="font-mono"
                />
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="rx-summary">Clinical Assessment & Advice</FieldLabel>
              <Textarea
                id="rx-summary"
                value={clinicalSummary}
                onChange={(e) => setClinicalSummary(e.target.value)}
                placeholder="Hydration guidance, red-flag warning signs, rest recommendations..."
              />
            </Field>
          </FieldGroup>

          <FieldSet>
            <FieldLegend>Consultation Vitals</FieldLegend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Field>
                <FieldLabel htmlFor="rx-bp" className="text-xs">
                  BP (mmHg)
                </FieldLabel>
                <Input
                  id="rx-bp"
                  value={bloodPressure}
                  onChange={(e) => setBloodPressure(e.target.value)}
                  placeholder="120/80"
                  className="tabular-nums"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="rx-hr" className="text-xs">
                  HR (bpm)
                </FieldLabel>
                <Input
                  id="rx-hr"
                  type="number"
                  min={20}
                  max={260}
                  value={heartRateBpm}
                  onChange={(e) => setHeartRateBpm(e.target.value)}
                  placeholder="72"
                  className="tabular-nums"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="rx-temp" className="text-xs">
                  Temp (°C)
                </FieldLabel>
                <Input
                  id="rx-temp"
                  type="number"
                  step="0.1"
                  min={30}
                  max={45}
                  value={temperatureC}
                  onChange={(e) => setTemperatureC(e.target.value)}
                  placeholder="36.8"
                  className="tabular-nums"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="rx-spo2" className="text-xs">
                  SpO2 (%)
                </FieldLabel>
                <Input
                  id="rx-spo2"
                  type="number"
                  min={50}
                  max={100}
                  value={spo2Percent}
                  onChange={(e) => setSpo2Percent(e.target.value)}
                  placeholder="98"
                  className="tabular-nums"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="rx-weight" className="text-xs">
                  Weight (kg)
                </FieldLabel>
                <Input
                  id="rx-weight"
                  type="number"
                  step="0.1"
                  min={1}
                  max={400}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="70"
                  className="tabular-nums"
                />
              </Field>
            </div>
          </FieldSet>

          <Separator />

          {/* Dynamic Medication Rows */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Pill className="text-primary size-4" />
                <span className="text-sm font-semibold">Medications & Dosage Calculator</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMedications((prev) => [...prev, createEmptyMedRow()])}
              >
                <Plus className="size-4" />
                Add Medication
              </Button>
            </div>

            <div className="flex flex-col gap-3">
              {medications.map((row, idx) => {
                const schedule = calculateMedicationSchedule(row.frequency, row.durationDays);
                const preset = FREQUENCY_PRESETS[row.frequency];

                return (
                  <div
                    key={row.localId}
                    className="bg-muted/25 flex flex-col gap-3 rounded-xl border p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        Medication #{idx + 1}
                      </span>
                      {medications.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeMedRow(row.localId)}
                          className="text-destructive hover:text-destructive h-7 px-2 text-xs"
                        >
                          <Trash2 className="size-3.5" />
                          Remove
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                      <Field className="sm:col-span-2">
                        <FieldLabel htmlFor={`med-name-${row.localId}`}>Drug Name</FieldLabel>
                        <Input
                          id={`med-name-${row.localId}`}
                          required
                          value={row.drugName}
                          onChange={(e) =>
                            updateMedRow(row.localId, { drugName: e.target.value })
                          }
                          placeholder="e.g., Amoxicillin / Clavulanate"
                        />
                      </Field>

                      <Field>
                        <FieldLabel htmlFor={`med-generic-${row.localId}`}>Generic</FieldLabel>
                        <Input
                          id={`med-generic-${row.localId}`}
                          value={row.genericName}
                          onChange={(e) =>
                            updateMedRow(row.localId, { genericName: e.target.value })
                          }
                          placeholder="Optional"
                        />
                      </Field>

                      <Field>
                        <FieldLabel htmlFor={`med-strength-${row.localId}`}>Strength</FieldLabel>
                        <Input
                          id={`med-strength-${row.localId}`}
                          required
                          value={row.strength}
                          onChange={(e) =>
                            updateMedRow(row.localId, { strength: e.target.value })
                          }
                          placeholder="e.g., 500mg"
                        />
                      </Field>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                      <Field>
                        <FieldLabel>Form</FieldLabel>
                        <Select
                          value={row.form}
                          onValueChange={(val) =>
                            updateMedRow(row.localId, {
                              form: val as MedicationScheduleItem['form'],
                            })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {MEDICATION_FORMS.map((f) => (
                                <SelectItem key={f.value} value={f.value}>
                                  {f.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>

                      <Field>
                        <FieldLabel>Route</FieldLabel>
                        <Select
                          value={row.route}
                          onValueChange={(val) =>
                            updateMedRow(row.localId, {
                              route: val as MedicationScheduleItem['route'],
                            })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {MEDICATION_ROUTES.map((r) => (
                                <SelectItem key={r.value} value={r.value}>
                                  {r.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>

                      <Field>
                        <FieldLabel>Frequency</FieldLabel>
                        <Select
                          value={row.frequency}
                          onValueChange={(val) =>
                            updateMedRow(row.localId, {
                              frequency: val as MedicationFrequency,
                            })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {(
                                Object.keys(FREQUENCY_PRESETS) as MedicationFrequency[]
                              ).map((freqKey) => (
                                <SelectItem key={freqKey} value={freqKey}>
                                  {FREQUENCY_PRESETS[freqKey].label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>

                      <Field>
                        <FieldLabel htmlFor={`med-days-${row.localId}`}>Duration (Days)</FieldLabel>
                        <Input
                          id={`med-days-${row.localId}`}
                          type="number"
                          min={1}
                          max={365}
                          required
                          value={row.durationDays}
                          onChange={(e) =>
                            updateMedRow(row.localId, {
                              durationDays: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="tabular-nums"
                        />
                      </Field>
                    </div>

                    <Field>
                      <FieldLabel htmlFor={`med-inst-${row.localId}`}>
                        Administration Instructions
                      </FieldLabel>
                      <Input
                        id={`med-inst-${row.localId}`}
                        value={row.instructions}
                        onChange={(e) =>
                          updateMedRow(row.localId, { instructions: e.target.value })
                        }
                        placeholder="e.g., Take 1 tablet after meals with a full glass of water"
                      />
                    </Field>

                    {/* Live Calculated Dose Timeline */}
                    <div className="bg-card flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Clock className="text-primary size-3.5" />
                        <span className="text-xs font-medium">
                          {preset.description} ({schedule.dosesPerDay}/day):
                        </span>
                        {schedule.doseTimes.map((time, tIdx) => (
                          <Badge
                            key={`${time}-${tIdx}`}
                            variant="info"
                            className="font-mono text-[11px] tabular-nums"
                          >
                            {time}
                          </Badge>
                        ))}
                      </div>
                      <Badge variant="success" className="tabular-nums">
                        Total Qty: {schedule.totalQuantity} units
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="rx-labs">Recommended Lab Tests</FieldLabel>
              <Input
                id="rx-labs"
                value={labTestsRaw}
                onChange={(e) => setLabTestsRaw(e.target.value)}
                placeholder="Comma-separated (e.g., CBC, HbA1c, Lipid Panel)"
              />
              <FieldDescription>Optional diagnostic panels for the patient.</FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="rx-followup">Follow-up Date</FieldLabel>
              <Input
                id="rx-followup"
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={issueMutation.isPending || (hasAllergies && !allergyAcknowledged)}
            >
              {issueMutation.isPending ? (
                <>
                  <Spinner />
                  Signing & generating PDF...
                </>
              ) : (
                <>
                  <ShieldCheck className="size-4" />
                  Issue Verified Digital Rx
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
