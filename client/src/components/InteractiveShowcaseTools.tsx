import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  IndianRupee,
  Lock,
  Pill,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Timer,
  Video,
  Wallet,
} from 'lucide-react';
import { Spatial3DCard } from '@/components/Spatial3DCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCurrency } from '@/lib/utils';

interface SymptomGuide {
  id: string;
  label: string;
  keywords: string[];
  specialty: string;
  feeBand: string;
  sessionWindow: string;
  prepChecklist: string[];
}

const SYMPTOM_GUIDES: SymptomGuide[] = [
  {
    id: 'cardio',
    label: 'Chest Tightness / BP',
    keywords: ['heart', 'bp', 'blood pressure', 'palpitation', 'cholesterol', 'chest'],
    specialty: 'Cardiology',
    feeBand: '₹1,299 – ₹1,699',
    sessionWindow: '20–30 min Video / Clinic',
    prepChecklist: [
      'Keep last 3 resting BP readings handy',
      'Upload latest lipid profile or ECG summary if available',
    ],
  },
  {
    id: 'neuro',
    label: 'Migraine / Nerve Pain',
    keywords: ['migraine', 'headache', 'nerve', 'dizziness', 'tingling', 'neuro'],
    specialty: 'Neurology',
    feeBand: '₹1,499 – ₹1,899',
    sessionWindow: '25–30 min Video / Clinic',
    prepChecklist: [
      'Note headache frequency, triggers & sleep hours',
      'List current preventive medications and dosages',
    ],
  },
  {
    id: 'gyn',
    label: 'PCOS / Prenatal Care',
    keywords: ['pcos', 'prenatal', 'women', 'cycle', 'pregnancy', 'hormone'],
    specialty: 'Gynecology',
    feeBand: '₹999 – ₹1,399',
    sessionWindow: '20–30 min Video / Clinic',
    prepChecklist: [
      'Keep recent thyroid/pelvic ultrasound reports ready',
      'Track last 3 cycle dates for accurate evaluation',
    ],
  },
  {
    id: 'derm',
    label: 'Acne / Skin Protocol',
    keywords: ['acne', 'skin', 'rash', 'hair', 'eczema', 'pigment'],
    specialty: 'Dermatology',
    feeBand: '₹799 – ₹1,199',
    sessionWindow: '15–20 min Video / Clinic',
    prepChecklist: [
      'Join video consultation in natural daylight lighting',
      'Have list of active topical serums or cleansers ready',
    ],
  },
  {
    id: 'ortho',
    label: 'Knee / Sports Rehab',
    keywords: ['knee', 'back', 'joint', 'shoulder', 'sports', 'sprain', 'bone'],
    specialty: 'Orthopedics',
    feeBand: '₹1,199 – ₹1,499',
    sessionWindow: '20–25 min Video / Clinic',
    prepChecklist: [
      'Keep X-ray or MRI report notes accessible',
      'Note movements that worsen discomfort or stiffness',
    ],
  },
  {
    id: 'gastro',
    label: 'Acidity / Gut Health',
    keywords: ['acid', 'stomach', 'liver', 'reflux', 'bloating', 'gut'],
    specialty: 'Gastroenterology',
    feeBand: '₹1,199 – ₹1,599',
    sessionWindow: '20–25 min Video / Clinic',
    prepChecklist: [
      'List recurring dietary triggers and meal timing',
      'Upload any recent LFT or abdominal ultrasound summary',
    ],
  },
];

const PAYMENT_RAILS = [
  { id: 'upi_qr', label: 'Dynamic UPI QR', settlement: 'Instant Zero-MDR Verification' },
  { id: 'upi_id', label: 'UPI ID / Intent', settlement: 'Instant VPA Confirmation' },
  { id: 'card', label: 'Debit / Credit Card', settlement: 'Luhn + 3DS Mock Auth' },
  { id: 'netbanking', label: 'NetBanking', settlement: 'Bank Gateway Ledger Sync' },
  { id: 'wallet', label: 'Digital Wallet', settlement: 'One-Tap Wallet Settlement' },
];

const SLOT_DEMO_TIMES: Record<string, string> = {
  'Asia/Kolkata': '10:30 AM – 11:00 AM IST',
  'America/New_York': '12:00 AM – 12:30 AM EST',
  'Europe/London': '05:00 AM – 05:30 AM GMT',
  'Asia/Singapore': '01:00 PM – 01:30 PM SGT',
};

const PLATFORM_FEE_RATE = 0.12;

export function InteractiveCarePlatformSuite({
  allowDoctorNavigation,
}: {
  allowDoctorNavigation: boolean;
}) {
  // Symptom Matcher state
  const [selectedGuideId, setSelectedGuideId] = React.useState('cardio');
  const [symptomQuery, setSymptomQuery] = React.useState('');

  // Architecture Sandbox state
  const [sandboxTz, setSandboxTz] = React.useState('Asia/Kolkata');
  const [holdSeconds, setHoldSeconds] = React.useState<number | null>(null);
  const [roomStage, setRoomStage] = React.useState<'paid' | 'active' | 'ended'>('active');
  const [allergyActive, setAllergyActive] = React.useState(true);
  const [selectedDrug, setSelectedDrug] = React.useState<'Amoxicillin 500mg' | 'Azithromycin 500mg'>(
    'Amoxicillin 500mg'
  );

  // PulsePay Settlement Simulator state
  const [feeInr, setFeeInr] = React.useState(1499);
  const [monthlyVisits, setMonthlyVisits] = React.useState(45);
  const [activeRailId, setActiveRailId] = React.useState('upi_qr');

  React.useEffect(() => {
    if (holdSeconds === null || holdSeconds <= 0) return;
    const id = window.setInterval(() => {
      setHoldSeconds((prev) => (prev && prev > 1 ? prev - 1 : null));
    }, 1000);
    return () => window.clearInterval(id);
  }, [holdSeconds]);

  const activeGuide = React.useMemo(() => {
    const q = symptomQuery.trim().toLowerCase();
    if (q) {
      const matched = SYMPTOM_GUIDES.find(
        (g) =>
          g.label.toLowerCase().includes(q) ||
          g.specialty.toLowerCase().includes(q) ||
          g.keywords.some((k) => k.includes(q) || q.includes(k))
      );
      if (matched) return matched;
    }
    return SYMPTOM_GUIDES.find((g) => g.id === selectedGuideId) ?? SYMPTOM_GUIDES[0];
  }, [selectedGuideId, symptomQuery]);

  const activeRail = PAYMENT_RAILS.find((r) => r.id === activeRailId) ?? PAYMENT_RAILS[0];
  const perVisitPlatformFee = Math.round(feeInr * PLATFORM_FEE_RATE);
  const perVisitNet = feeInr - perVisitPlatformFee;
  const monthlyGross = feeInr * monthlyVisits;
  const monthlyPlatformFee = Math.round(monthlyGross * PLATFORM_FEE_RATE);
  const monthlyNetPayout = monthlyGross - monthlyPlatformFee;
  const allergyConflict = allergyActive && selectedDrug === 'Amoxicillin 500mg';

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-10 sm:px-6">
      <div className="flex flex-col gap-2">
        <Badge variant="info" className="w-fit gap-1.5">
          <Sparkles className="size-3.5" />
          Interactive Clinical Intelligence &amp; 3D Sandbox
        </Badge>
        <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Experience PulseHealth Capabilities Live
        </h2>
        <p className="text-muted-foreground max-w-3xl text-sm">
          Explore smart department triage, simulate concurrency-safe slot holds &amp; video expiry,
          test allergy prescription guards, and calculate transparent INR fees in real time.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Interactive Smart Care Triage Matcher */}
        <div className="lg:col-span-6">
          <Spatial3DCard maxTiltDeg={4.5} glareOpacity={0.12}>
            <Card className="glass-surface h-full border-primary/20 shadow-md">
              <CardHeader className="border-b pb-4">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Stethoscope className="text-primary size-4" />
                    Smart Symptom &amp; Specialty Matcher
                  </CardTitle>
                  <Badge variant="outline" className="text-[10px]">
                    Instant Guide
                  </Badge>
                </div>
                <CardDescription>
                  Select a focus area or type a symptom to inspect recommended specialty &amp;
                  preparation checklist.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-col gap-4 pt-4">
                <div className="relative">
                  <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                  <Input
                    aria-label="Filter symptom or clinical focus"
                    value={symptomQuery}
                    onChange={(e) => setSymptomQuery(e.target.value)}
                    placeholder="Try typing migraine, pcos, acne, knee, heart..."
                    className="pl-9"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {SYMPTOM_GUIDES.map((guide) => {
                    const isSelected = activeGuide.id === guide.id;
                    return (
                      <Button
                        key={guide.id}
                        type="button"
                        size="sm"
                        variant={isSelected ? 'default' : 'outline'}
                        onClick={() => {
                          setSymptomQuery('');
                          setSelectedGuideId(guide.id);
                        }}
                        className="h-7 rounded-full px-3 text-xs"
                      >
                        {guide.label}
                      </Button>
                    );
                  })}
                </div>

                <div className="bg-muted/45 flex flex-col gap-3 rounded-xl border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-muted-foreground text-[11px] font-medium uppercase tracking-wider">
                        Recommended Department
                      </span>
                      <div className="text-primary text-lg font-extrabold tracking-tight">
                        {activeGuide.specialty}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 text-right">
                      <Badge variant="success" className="tabular-nums">
                        {activeGuide.feeBand}
                      </Badge>
                      <span className="text-muted-foreground text-[11px]">
                        {activeGuide.sessionWindow}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 border-t pt-2.5 text-xs">
                    <span className="font-semibold text-foreground">
                      Pre-Consultation Prep Checklist:
                    </span>
                    {activeGuide.prepChecklist.map((tip) => (
                      <div key={tip} className="text-muted-foreground flex items-start gap-2">
                        <CheckCircle2 className="text-primary mt-0.5 size-3.5 shrink-0" />
                        <span>{tip}</span>
                      </div>
                    ))}
                  </div>

                  {allowDoctorNavigation && (
                    <Button asChild size="sm" className="mt-1 w-full">
                      <Link to={`/doctors?specialty=${encodeURIComponent(activeGuide.specialty)}`}>
                        Explore Verified {activeGuide.specialty} Doctors
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </Spatial3DCard>
        </div>

        {/* Interactive Clinical Engine Simulator Tabs */}
        <div className="lg:col-span-6">
          <Spatial3DCard maxTiltDeg={4.5} glareOpacity={0.12}>
            <Card className="glass-surface h-full border-primary/20 shadow-md">
              <CardHeader className="border-b pb-4">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Activity className="text-primary size-4" />
                    Live Safety &amp; Telehealth Sandbox
                  </CardTitle>
                  <Badge variant="info" className="text-[10px]">
                    Interactive Preview
                  </Badge>
                </div>
                <CardDescription>
                  Test atomic slot locks, video call auto-cleanup, and allergy prescription checks.
                </CardDescription>
              </CardHeader>

              <CardContent className="pt-4">
                <Tabs defaultValue="slot" className="w-full">
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="slot" className="text-xs">
                      Atomic Hold
                    </TabsTrigger>
                    <TabsTrigger value="video" className="text-xs">
                      Video Auto-Purge
                    </TabsTrigger>
                    <TabsTrigger value="rx" className="text-xs">
                      Allergy Guard
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="slot" className="mt-4 flex flex-col gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {Object.keys(SLOT_DEMO_TIMES).map((tz) => (
                        <Button
                          key={tz}
                          type="button"
                          size="sm"
                          variant={sandboxTz === tz ? 'default' : 'outline'}
                          onClick={() => setSandboxTz(tz)}
                          className="h-7 px-2.5 text-[11px]"
                        >
                          {tz.split('/')[1].replace('_', ' ')}
                        </Button>
                      ))}
                    </div>

                    <div className="bg-muted/45 flex flex-col gap-2.5 rounded-xl border p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold">
                          <Clock className="text-primary size-3.5" />
                          Slot Normalized ({sandboxTz})
                        </span>
                        <Badge variant={holdSeconds ? 'warning' : 'outline'} className="tabular-nums">
                          {holdSeconds
                            ? `Locked ${Math.floor(holdSeconds / 60)}:${String(holdSeconds % 60).padStart(2, '0')}`
                            : 'Available'}
                        </Badge>
                      </div>
                      <div className="font-mono text-sm font-bold text-foreground">
                        {SLOT_DEMO_TIMES[sandboxTz]}
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {holdSeconds
                          ? 'Atomic lock active: competing checkouts receive HTTP 409 Conflict until payment finalizes or timer expires.'
                          : 'Click below to test how PulseHealth reserves the slot exclusively during INR checkout.'}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant={holdSeconds ? 'outline' : 'default'}
                        onClick={() => setHoldSeconds(holdSeconds ? null : 300)}
                      >
                        <Lock className="size-3.5" />
                        {holdSeconds ? 'Release Test Lock' : 'Simulate 5-Minute Slot Hold'}
                      </Button>
                    </div>
                  </TabsContent>

                  <TabsContent value="video" className="mt-4 flex flex-col gap-3">
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { key: 'paid' as const, label: '1. Paid Booking' },
                        { key: 'active' as const, label: '2. In Session' },
                        { key: 'ended' as const, label: '3. Completed' },
                      ].map((stage) => (
                        <Button
                          key={stage.key}
                          type="button"
                          size="sm"
                          variant={roomStage === stage.key ? 'default' : 'outline'}
                          onClick={() => setRoomStage(stage.key)}
                          className="h-8 text-[11px]"
                        >
                          {stage.label}
                        </Button>
                      ))}
                    </div>

                    <div className="bg-muted/45 flex flex-col gap-2.5 rounded-xl border p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold">
                          <Video className="text-primary size-3.5" />
                          Time-Scoped Consultation Room
                        </span>
                        <Badge
                          variant={roomStage === 'ended' ? 'secondary' : 'success'}
                          className="gap-1"
                        >
                          <Timer className="size-3" />
                          {roomStage === 'paid'
                            ? 'Link Provisioned'
                            : roomStage === 'active'
                              ? 'Room Live'
                              : 'Auto-Removed'}
                        </Badge>
                      </div>

                      {roomStage === 'ended' ? (
                        <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                          Consultation finished or booking time elapsed. Meeting URLs have been{' '}
                          <span className="font-semibold text-foreground">
                            automatically purged
                          </span>{' '}
                          from both Patient &amp; Doctor portals.
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1.5 rounded-lg border bg-background/80 p-3 font-mono text-xs">
                          <span className="text-emerald-600 dark:text-emerald-400">
                            https://meet.jit.si/PulseHealth-SlotWindow-Live
                          </span>
                          <span className="font-sans text-[11px] text-muted-foreground">
                            Identical room shared in Patient &amp; Attending Doctor views only
                            during scheduled booking hours.
                          </span>
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="rx" className="mt-4 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Simulated Patient Allergy:</span>
                      <Button
                        type="button"
                        size="sm"
                        variant={allergyActive ? 'destructive' : 'outline'}
                        onClick={() => setAllergyActive((v) => !v)}
                        className="h-7 px-2.5 text-xs"
                      >
                        {allergyActive ? 'Allergy: Penicillin (Active)' : 'No Allergies Recorded'}
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {(['Amoxicillin 500mg', 'Azithromycin 500mg'] as const).map((drug) => (
                        <Button
                          key={drug}
                          type="button"
                          size="sm"
                          variant={selectedDrug === drug ? 'default' : 'outline'}
                          onClick={() => setSelectedDrug(drug)}
                          className="h-8 text-xs"
                        >
                          <Pill className="size-3.5" />
                          {drug}
                        </Button>
                      ))}
                    </div>

                    <div
                      className={`rounded-xl border p-3.5 text-xs ${
                        allergyConflict
                          ? 'border-destructive/50 bg-destructive/10 text-destructive'
                          : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {allergyConflict ? (
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                          <div>
                            <div className="font-bold">Allergy Safety Guard Triggered</div>
                            <div className="mt-0.5 opacity-90">
                              Amoxicillin cross-reacts with recorded Penicillin allergy. Digital Rx
                              signature blocked until clinician selects a safe alternative.
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start gap-2">
                          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                          <div>
                            <div className="font-bold">Safe for SHA-256 Digital Signature</div>
                            <div className="mt-0.5 opacity-90">
                              No conflicting allergy alerts found for {selectedDrug}. Vector PDF
                              Rx clears verification cleanly.
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </Spatial3DCard>
        </div>
      </div>

      {/* Interactive PulsePay INR Fee & 12% Commission Settlement Calculator */}
      <Spatial3DCard maxTiltDeg={2.5} glareOpacity={0.09}>
        <Card className="glass-surface overflow-hidden border-primary/20 shadow-md">
          <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
            <div className="flex flex-col justify-between gap-4 lg:col-span-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success" className="gap-1.5">
                    <IndianRupee className="size-3" />
                    PulsePay Interactive Economics
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">
                    88% Clinician / 12% Platform Fee
                  </Badge>
                </div>
                <h3 className="font-display pt-2 text-xl font-extrabold tracking-tight">
                  Transparent INR Pricing &amp; Doctor Settlement Calculator
                </h3>
                <p className="text-muted-foreground pt-1 text-xs leading-relaxed">
                  Adjust per-consultation fee and monthly booking volume to preview exact PulsePay
                  checkout charges and doctor payouts after the 12% governance fee.
                </p>
              </div>

              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Consultation Fee (INR)</span>
                    <span className="text-primary tabular-nums text-sm font-extrabold">
                      {formatCurrency(feeInr)}
                    </span>
                  </div>
                  <input
                    aria-label="Consultation fee in INR"
                    type="range"
                    min={500}
                    max={3000}
                    step={100}
                    value={feeInr}
                    onChange={(e) => setFeeInr(Number(e.target.value))}
                    className="accent-primary h-2 w-full cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Monthly Completed Bookings</span>
                    <span className="text-primary tabular-nums text-sm font-extrabold">
                      {monthlyVisits} consultations
                    </span>
                  </div>
                  <input
                    aria-label="Monthly completed bookings"
                    type="range"
                    min={10}
                    max={150}
                    step={5}
                    value={monthlyVisits}
                    onChange={(e) => setMonthlyVisits(Number(e.target.value))}
                    className="accent-primary h-2 w-full cursor-pointer"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PAYMENT_RAILS.map((rail) => (
                    <Button
                      key={rail.id}
                      type="button"
                      size="sm"
                      variant={activeRailId === rail.id ? 'default' : 'outline'}
                      onClick={() => setActiveRailId(rail.id)}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      {rail.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-6">
              <div className="bg-muted/45 flex flex-col justify-between rounded-xl border p-4">
                <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                  <QrCode className="text-primary size-3.5" />
                  Patient Pays ({activeRail.label})
                </span>
                <div className="tabular-nums py-1 text-2xl font-extrabold text-foreground">
                  {formatCurrency(feeInr)}
                </div>
                <span className="text-muted-foreground text-[11px]">{activeRail.settlement}</span>
              </div>

              <div className="bg-muted/45 flex flex-col justify-between rounded-xl border p-4">
                <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                  <CalendarCheck className="text-primary size-3.5" />
                  Per-Visit Settlement Split
                </span>
                <div className="tabular-nums py-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(perVisitNet)} net
                </div>
                <span className="text-muted-foreground text-[11px]">
                  After −{formatCurrency(perVisitPlatformFee)} (12% platform fee)
                </span>
              </div>

              <div className="bg-muted/45 flex flex-col justify-between rounded-xl border p-4">
                <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                  <ShieldCheck className="text-primary size-3.5" />
                  Monthly Gross Volume
                </span>
                <div className="tabular-nums py-1 text-xl font-bold text-foreground">
                  {formatCurrency(monthlyGross)}
                </div>
                <span className="text-muted-foreground text-[11px]">
                  Platform fee deducted: −{formatCurrency(monthlyPlatformFee)}
                </span>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <Wallet className="size-3.5" />
                  Doctor Monthly Net Payout (88%)
                </span>
                <div className="tabular-nums py-1 text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(monthlyNetPayout)}
                </div>
                <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                  Exportable ledger CSV &amp; digital settlement PDF
                </span>
              </div>
            </div>
          </div>
        </Card>
      </Spatial3DCard>
    </section>
  );
}
