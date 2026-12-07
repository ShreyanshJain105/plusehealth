import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileCheck2,
  Globe2,
  HeartPulse,
  IndianRupee,
  Lock,
  Pill,
  Receipt,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { DoctorExecutiveSummary } from '@/components/DoctorEarningsPanel';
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
import { formatCurrency } from '@/lib/utils';
import type {
  AdminMetricsDTO,
  DoctorAnalyticsDTO,
  UserDTO,
} from '@/types/contracts';

const CAPABILITY_PILLARS = [
  {
    icon: Lock,
    title: 'Zero Race-Condition Slots',
    description:
      'Distributed 5-minute slot holds and MongoDB WiredTiger unique locks eliminate double-bookings across concurrent sessions.',
    badge: 'Atomic Lock Engine',
  },
  {
    icon: Video,
    title: 'Time-Scoped Video Rooms',
    description:
      'Shared Meet or Zoom rooms activate upon paid booking and auto-remove the moment the appointment window completes.',
    badge: 'Auto-Expiry Guard',
  },
  {
    icon: IndianRupee,
    title: 'Self-Hosted PulsePay INR',
    description:
      'First-party UPI QR, UPI ID, Luhn Cards, NetBanking & Wallet gateway with instant PDF receipts and cancellation refunds.',
    badge: '100% First-Party',
  },
  {
    icon: FileCheck2,
    title: 'Signed EHR & 12% Analytics',
    description:
      'Allergy-checked SHA-256 vector Rx PDFs paired with real-time clinician Today, 7-Day & Monthly 88% net payout ledgers.',
    badge: 'HIPAA-Aligned',
  },
];

const PLATFORM_PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Atomic 5-Min Slot Lock',
    detail: 'Timezone-aware clinic availability reserved exclusively while you review checkout.',
  },
  {
    step: '02',
    title: 'PulsePay INR Checkout',
    detail: 'Pay cleanly via Dynamic UPI QR, UPI ID, Debit/Credit Card, NetBanking, or Wallet.',
  },
  {
    step: '03',
    title: 'Booking-Window Video Link',
    detail: 'Live Meet/Zoom URL shared to Patient & Doctor portals and purged automatically at end.',
  },
  {
    step: '04',
    title: 'Signed Rx PDF & Auto-Settlement',
    detail: 'Doctor issues allergy-checked Rx PDF; 12% platform fee & 88% net payout settle live.',
  },
];

const PATIENT_WORKFLOW_STEPS = [
  {
    step: '1',
    title: 'Browse Verified Specialists',
    description:
      'Search accredited clinicians on the dedicated Doctors Directory by specialty, INR fee, languages, and verified ratings.',
  },
  {
    step: '2',
    title: 'Lock Slot with Zero Race Conditions',
    description:
      'Pick video or clinic mode and secure an exclusive 5-minute hold before anyone else can claim that window.',
  },
  {
    step: '3',
    title: 'Pay in INR & Join Scoped Video Room',
    description:
      'Checkout via PulsePay UPI QR, Card, NetBanking, or Wallet. Your shared consultation room unlocks strictly for your slot.',
  },
  {
    step: '4',
    title: 'Access Signed EHR & Digital Rx PDF',
    description:
      'Download SHA-256 verified digital prescriptions and payment invoices from your longitudinal Patient Portal.',
  },
];

const DOCTOR_WORKFLOW_STEPS = [
  {
    step: '1',
    title: 'NMC / State License Verification',
    description:
      'Register clinical credentials, hospital clinic hub, and qualifications audited by Platform Admin Governance.',
  },
  {
    step: '2',
    title: 'Configure Weekday Shifts & INR Fees',
    description:
      'Set practice working hours, lunch breaks, slot lengths, buffer intervals, and personal consultation fees in INR.',
  },
  {
    step: '3',
    title: 'Run Queue, EHR Inspection & Rx Signing',
    description:
      'Review patient intake summaries, verified allergy conflicts, launch video rooms (or override Zoom/Meet links), and sign PDFs.',
  },
  {
    step: '4',
    title: 'Track Today / 7d / Month 88% Payouts',
    description:
      'Inspect transparent gross fee, 12% PulseHealth platform deduction, 88% net settlement, and export CSV/receipts.',
  },
];

const CLINICAL_DEPARTMENTS = [
  {
    name: 'Cardiology',
    focus: 'Preventive heart care, lipid clinics & arrhythmia screening',
  },
  {
    name: 'Neurology',
    focus: 'Migraine therapeutics, peripheral neuropathy & rehab plans',
  },
  {
    name: 'Dermatology',
    focus: 'Clinical skin imaging, acne regimens & autoimmune care',
  },
  {
    name: 'Gynecology',
    focus: 'Prenatal guidance, PCOS metabolic therapy & preventive screening',
  },
  {
    name: 'Orthopedics',
    focus: 'Non-surgical sports rehab, arthroscopy & ergonomics',
  },
  {
    name: 'Psychiatry',
    focus: 'Evidence-based psychopharmacology & behavioral wellness',
  },
  {
    name: 'Gastroenterology',
    focus: 'Acid reflux, fatty liver protocols & microbiome restoration',
  },
  {
    name: 'Internal Medicine',
    focus: 'Longitudinal metabolic wellness, thyroid & chronic prevention',
  },
];

function LiveBiometricWaveBar() {
  return (
    <div className="bg-muted/45 flex items-center justify-between gap-3 rounded-lg border px-3 py-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        <HeartPulse className="size-3.5 text-rose-500" />
        <span>Telemetry Sync</span>
      </div>
      <svg
        aria-hidden="true"
        viewBox="0 0 180 28"
        className="h-5 w-36 overflow-visible text-primary"
      >
        <path
          d="M0 14 H36 L44 14 L50 5 L56 23 L62 11 L68 16 L76 14 H116 L124 14 L130 6 L136 22 L142 12 L148 14 H180"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-ecg-flow opacity-90"
        />
      </svg>
    </div>
  );
}

export function HeroProductPreviewCard({
  user,
  doctorAnalytics,
  adminMetrics,
}: {
  user: UserDTO | null;
  doctorAnalytics?: DoctorAnalyticsDTO;
  adminMetrics?: AdminMetricsDTO;
}) {
  if (user?.role === 'doctor') {
    const currency = doctorAnalytics?.currency ?? 'INR';
    return (
      <Spatial3DCard maxTiltDeg={7} glareOpacity={0.16}>
        <Card className="glass-surface border-primary/30 shadow-xl">
          <CardHeader className="border-b pb-3">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="success" className="gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500 motion-safe:animate-pulse" />
                Clinician Command Live
              </Badge>
              <span className="text-muted-foreground font-mono text-[11px]">
                88% Payout Share
              </span>
            </div>
            <CardTitle className="pt-1 text-base">Practice Snapshot</CardTitle>
            <CardDescription>
              Live bookings &amp; INR net settlements after 12% PulseHealth fee
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 pt-4">
            <LiveBiometricWaveBar />
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-muted/40 rounded-lg border p-3">
                <span className="text-muted-foreground text-[11px]">Today Bookings</span>
                <div className="tabular-nums text-xl font-extrabold">
                  {doctorAnalytics?.today.totalBookings ?? 0}
                </div>
              </div>
              <div className="bg-muted/40 rounded-lg border p-3">
                <span className="text-muted-foreground text-[11px]">Last 7 Days</span>
                <div className="tabular-nums text-xl font-extrabold">
                  {doctorAnalytics?.last7Days.totalBookings ?? 0}
                </div>
              </div>
              <div className="bg-muted/40 rounded-lg border p-3">
                <span className="text-muted-foreground text-[11px]">This Month Gross</span>
                <div className="tabular-nums text-lg font-bold">
                  {formatCurrency(doctorAnalytics?.thisMonth.grossEarnings ?? 0, currency)}
                </div>
              </div>
              <div className="border-emerald-500/30 bg-emerald-500/10 rounded-lg border p-3">
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  Net Payout (Month)
                </span>
                <div className="tabular-nums text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(doctorAnalytics?.thisMonth.netEarnings ?? 0, currency)}
                </div>
              </div>
            </div>

            <Button asChild className="w-full">
              <Link to="/doctor">
                <Stethoscope className="size-4" />
                Open Consultation Queue
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </Spatial3DCard>
    );
  }

  if (user?.role === 'admin') {
    return (
      <Spatial3DCard maxTiltDeg={7} glareOpacity={0.16}>
        <Card className="glass-surface border-primary/30 shadow-xl">
          <CardHeader className="border-b pb-3">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="info" className="gap-1.5">
                <ShieldCheck className="size-3.5" />
                Admin Governance Active
              </Badge>
              <span className="text-muted-foreground font-mono text-[11px]">RBAC Protected</span>
            </div>
            <CardTitle className="pt-1 text-base">Platform Telemetry</CardTitle>
            <CardDescription>Real-time clinical operations &amp; compliance overview</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 pt-4">
            <LiveBiometricWaveBar />
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-muted/40 rounded-lg border p-3">
                <span className="text-muted-foreground text-[11px]">Verified Doctors</span>
                <div className="tabular-nums text-xl font-extrabold">
                  {adminMetrics?.verifiedDoctors ?? 0}
                </div>
              </div>
              <div className="bg-muted/40 rounded-lg border p-3">
                <span className="text-muted-foreground text-[11px]">Pending Review</span>
                <div className="tabular-nums text-xl font-extrabold text-amber-600 dark:text-amber-400">
                  {adminMetrics?.pendingDoctors ?? 0}
                </div>
              </div>
              <div className="bg-muted/40 rounded-lg border p-3">
                <span className="text-muted-foreground text-[11px]">Signed Rx Issued</span>
                <div className="tabular-nums text-xl font-extrabold">
                  {adminMetrics?.totalPrescriptions ?? 0}
                </div>
              </div>
              <div className="bg-muted/40 rounded-lg border p-3">
                <span className="text-muted-foreground text-[11px]">Projected Revenue</span>
                <div className="tabular-nums text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(adminMetrics?.revenueProjected ?? 0)}
                </div>
              </div>
            </div>

            <Button asChild className="w-full">
              <Link to="/admin">
                <ShieldCheck className="size-4" />
                Open Admin Command Center
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </Spatial3DCard>
    );
  }

  return (
    <div className="relative">
      <Spatial3DCard maxTiltDeg={8} glareOpacity={0.18}>
        <Card className="glass-surface min-w-0 border-primary/30 shadow-2xl">
          <CardHeader className="border-b pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="success" className="gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500 motion-safe:animate-pulse" />
                PulseHealth Care OS 3D
              </Badge>
              <Badge variant="outline" className="font-mono text-[10px]">
                INR ₹ Infrastructure
              </Badge>
            </div>
            <CardTitle className="pt-1 text-base">Enterprise Telehealth &amp; EHR Engine</CardTitle>
            <CardDescription>
              Built in India for instant specialist care, digital payments &amp; signed
              prescriptions
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-3 pt-4">
            <LiveBiometricWaveBar />

            <div className="flex flex-col gap-2">
              {PLATFORM_PIPELINE_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="bg-muted/40 flex items-start gap-2.5 rounded-lg border p-2.5 transition-colors hover:border-primary/35"
                >
                  <span className="bg-primary text-primary-foreground mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold shadow-xs">
                    {item.step}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-foreground">{item.title}</div>
                    <div className="text-muted-foreground text-[11px] leading-snug">
                      {item.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] sm:gap-2">
              <div className="bg-muted/35 min-w-0 rounded-lg border px-1.5 py-2">
                <div className="truncate font-bold text-foreground">5-Min Hold</div>
                <div className="text-muted-foreground truncate">Zero Races</div>
              </div>
              <div className="bg-muted/35 min-w-0 rounded-lg border px-1.5 py-2">
                <div className="truncate font-bold text-foreground">UPI QR / Card</div>
                <div className="text-muted-foreground truncate">PulsePay INR</div>
              </div>
              <div className="bg-muted/35 min-w-0 rounded-lg border px-1.5 py-2">
                <div className="truncate font-bold text-foreground">Auto-Expire</div>
                <div className="text-muted-foreground truncate">Meet Rooms</div>
              </div>
            </div>

            <Button asChild className="w-full shadow-sm">
              <Link to="/doctors">
                Explore Verified Doctors
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </Spatial3DCard>
    </div>
  );
}

export function MncCapabilitiesGrid() {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 pt-8 sm:px-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CAPABILITY_PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <Spatial3DCard key={item.title} maxTiltDeg={6} glareOpacity={0.14}>
              <Card className="glass-surface h-full border-primary/15 transition-all hover:border-primary/35 hover:shadow-lg">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="bg-primary/12 text-primary flex size-9 items-center justify-center rounded-lg shadow-2xs">
                      <Icon className="size-4" />
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {item.badge}
                    </Badge>
                  </div>
                  <CardTitle className="pt-2 text-sm font-bold">{item.title}</CardTitle>
                </CardHeader>
                <CardContent className="text-muted-foreground text-xs leading-relaxed">
                  {item.description}
                </CardContent>
              </Card>
            </Spatial3DCard>
          );
        })}
      </div>
    </section>
  );
}

export function CompanyAboutOverviewBand() {
  const companyMetrics = [
    { label: 'Medical Departments', value: '10+ Specialties', note: 'Across 6 Indian clinical hubs' },
    { label: 'Concurrency Safety', value: 'Zero Double-Locks', note: 'Atomic 5-minute WiredTiger holds' },
    { label: 'First-Party Gateway', value: '5 Payment Rails', note: 'UPI QR, ID, Cards, NetBanking, Wallet' },
    { label: 'Clinician Settlement', value: '88% Net Payout', note: 'Transparent 12% platform fee ledger' },
  ];

  return (
    <section id="about-company" className="mx-auto w-full max-w-7xl px-4 pt-10 sm:px-6">
      <Spatial3DCard maxTiltDeg={2} glareOpacity={0.08}>
        <Card className="glass-surface overflow-hidden border-primary/20 bg-gradient-to-br from-primary/6 via-card/90 to-card/90 shadow-md">
          <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12 lg:p-8">
            <div className="flex flex-col justify-between gap-4 lg:col-span-6">
              <div className="flex flex-col gap-3">
                <Badge variant="info" className="w-fit gap-1.5">
                  <Building2 className="size-3.5" />
                  About PulseHealth Care Technologies
                </Badge>
                <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Unified Digital Healthcare Infrastructure for India&apos;s Leading Clinics
                </h2>
                <p className="text-muted-foreground text-sm leading-relaxed">
                  PulseHealth bridges specialist discovery, deterministic appointment locking,
                  self-hosted INR settlement via PulsePay, ephemeral video consultation rooms, and
                  cryptographically verifiable electronic health records inside one HIPAA-aligned
                  workspace.
                </p>
                <p className="text-muted-foreground text-sm leading-relaxed">
                  Operating across Bengaluru, Mumbai, New Delhi NCR, Hyderabad, Pune, and
                  Ahmedabad, every clinician profile undergoes medical license governance before
                  consultations go live.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button asChild size="sm">
                  <Link to="/about">
                    Read Company Story
                    <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link to="/security">Security &amp; Compliance</Link>
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-6">
              {companyMetrics.map((metric) => (
                <div
                  key={metric.label}
                  className="bg-background/85 flex flex-col justify-between gap-2 rounded-xl border p-4 shadow-xs transition-transform hover:-translate-y-0.5"
                >
                  <span className="text-muted-foreground text-xs font-medium">{metric.label}</span>
                  <span className="text-primary text-lg font-extrabold tracking-tight">
                    {metric.value}
                  </span>
                  <span className="text-muted-foreground text-[11px] leading-snug">
                    {metric.note}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </Spatial3DCard>
    </section>
  );
}

export function CompanyHowItWorksSection({
  isLoggedInPatient,
  showPatientActions = true,
}: {
  isLoggedInPatient: boolean;
  showPatientActions?: boolean;
}) {
  return (
    <section
      id="how-it-works"
      className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-10 sm:px-6"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <Badge variant="outline" className="mb-2 gap-1.5">
            <Sparkles className="text-primary size-3.5" />
            Platform Workflow Architecture
          </Badge>
          <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
            How PulseHealth Operates End to End
          </h2>
          <p className="text-muted-foreground text-sm">
            Designed around distinct operational workflows for patients booking care and doctors
            running digital practice stations.
          </p>
        </div>

        {isLoggedInPatient && showPatientActions && (
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/patient">
                <CalendarCheck className="size-3.5" />
                My Visits
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/patient?tab=records">
                <Pill className="size-3.5" />
                EHR &amp; Prescriptions
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/patient?tab=payments">
                <Receipt className="size-3.5" />
                PulsePay Receipts
              </Link>
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Spatial3DCard maxTiltDeg={4} glareOpacity={0.1}>
          <Card className="glass-surface h-full border-primary/20 bg-gradient-to-br from-primary/5 via-card to-card">
            <CardHeader className="border-b pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <HeartPulse className="text-primary size-4" />
                  Patient Care Journey
                </CardTitle>
                <Badge variant="info">For Patients</Badge>
              </div>
              <CardDescription>
                Seamless slot reservation, INR checkout, video consultations, and portable EHR PDFs
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 pt-4">
              {PATIENT_WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="bg-background/85 flex items-start gap-3 rounded-xl border p-3"
                >
                  <span className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                    {item.step}
                  </span>
                  <div className="flex flex-col gap-0.5 text-xs">
                    <span className="font-bold text-foreground">{item.title}</span>
                    <span className="text-muted-foreground leading-relaxed">
                      {item.description}
                    </span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </Spatial3DCard>

        <Spatial3DCard maxTiltDeg={4} glareOpacity={0.1}>
          <Card className="glass-surface h-full border-emerald-500/20 bg-gradient-to-br from-emerald-500/5 via-card to-card">
            <CardHeader className="border-b pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Stethoscope className="size-4 text-emerald-600 dark:text-emerald-400" />
                  Physician Practice Workflow
                </CardTitle>
                <Badge variant="success">For Attending Doctors</Badge>
              </div>
              <CardDescription>
                Queue triage, allergy conflict prevention, time-scoped links, and 88% net
                settlement
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 pt-4">
              {DOCTOR_WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="bg-background/85 flex items-start gap-3 rounded-xl border p-3"
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                    {item.step}
                  </span>
                  <div className="flex flex-col gap-0.5 text-xs">
                    <span className="font-bold text-foreground">{item.title}</span>
                    <span className="text-muted-foreground leading-relaxed">
                      {item.description}
                    </span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </Spatial3DCard>
      </div>
    </section>
  );
}

export function SpecialtiesCoverageSection({
  allowDoctorNavigation,
}: {
  allowDoctorNavigation: boolean;
}) {
  return (
    <section className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 pt-10 sm:px-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
            Accredited Clinical Departments
          </h2>
          <p className="text-muted-foreground text-sm">
            Multi-specialty telehealth and outpatient departments standardized across our clinical
            network.
          </p>
        </div>

        {allowDoctorNavigation && (
          <Button asChild variant="outline" size="sm">
            <Link to="/doctors">
              Browse Full Specialist Directory
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {CLINICAL_DEPARTMENTS.map((dept) => {
          const cardInner = (
            <Spatial3DCard maxTiltDeg={6} glareOpacity={0.14}>
              <Card className="glass-surface h-full transition-colors hover:border-primary/40 hover:shadow-md">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm font-bold">{dept.name}</CardTitle>
                    <CheckCircle2 className="text-primary size-4 shrink-0" />
                  </div>
                </CardHeader>
                <CardContent className="text-muted-foreground text-xs leading-relaxed">
                  {dept.focus}
                </CardContent>
              </Card>
            </Spatial3DCard>
          );

          if (allowDoctorNavigation) {
            return (
              <Link
                key={dept.name}
                to={`/doctors?specialty=${encodeURIComponent(dept.name)}`}
                className="block h-full focus:outline-none"
              >
                {cardInner}
              </Link>
            );
          }

          return (
            <div key={dept.name} className="h-full">
              {cardInner}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function EnterpriseTrustSection({
  allowDoctorNavigation,
}: {
  allowDoctorNavigation: boolean;
}) {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
      <Spatial3DCard maxTiltDeg={2.5} glareOpacity={0.08}>
        <Card className="glass-surface border-primary/20 bg-gradient-to-r from-primary/10 via-card/90 to-emerald-500/8 shadow-md">
          <CardContent className="flex flex-col justify-between gap-6 p-6 lg:flex-row lg:items-center lg:p-8">
            <div className="flex max-w-2xl flex-col gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <ShieldCheck className="size-4" />
                SECURITY, PRIVACY &amp; CLINICAL COMPLIANCE
              </div>
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                Built for Zero-Trust Medical Workloads
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Rotating HttpOnly session tokens, allergy-blocking prescription sign-off,
                HMAC-verified INR ledger entries, and automated teardown of expired video links keep
                patient data protected at every clinical touchpoint.
              </p>
              <div className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-1 pt-1 text-xs">
                <span className="flex items-center gap-1.5">
                  <Globe2 className="text-primary size-3.5" />
                  Timezone-Normalized Schedules
                </span>
                <span className="flex items-center gap-1.5">
                  <Lock className="text-primary size-3.5" />
                  Strict RBAC Portal Isolation
                </span>
                <span className="flex items-center gap-1.5">
                  <Video className="text-primary size-3.5" />
                  Auto-Purged Meeting URLs
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap gap-3">
              {allowDoctorNavigation && (
                <Button asChild size="lg">
                  <Link to="/doctors">
                    Find a Specialist
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              )}
              <Button asChild size="lg" variant="outline">
                <Link to="/contact">Contact Enterprise Team</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </Spatial3DCard>
    </section>
  );
}

export function DoctorHomeWorkspace({
  analytics,
  isLoadingAnalytics,
}: {
  analytics?: DoctorAnalyticsDTO;
  isLoadingAnalytics: boolean;
}) {
  const doctorTiles = [
    {
      title: 'Consultation Queue & Approvals',
      description:
        'Inspect patient intake complaints, allergy alerts, EHR timelines, and approve or complete visits.',
      to: '/doctor',
      icon: Stethoscope,
      cta: 'Open Queue',
    },
    {
      title: 'Earnings & 12% Platform Ledger',
      description:
        'Track Today, Last 7 Days & Month collections, platform fee deductions, 7-day charts, and CSV exports.',
      to: '/doctor?tab=earnings',
      icon: Wallet,
      cta: 'View Earnings',
    },
    {
      title: 'Shift Hours & Slot Settings',
      description:
        'Adjust weekday consultation hours, break windows, slot duration, buffers, and blocked leave dates.',
      to: '/doctor?tab=schedule',
      icon: Clock,
      cta: 'Manage Shifts',
    },
    {
      title: 'Practice Details & Security',
      description:
        'Update clinical biography, INR consultation fee, profile badge icon, password, and active device sessions.',
      to: '/profile',
      icon: Activity,
      cta: 'Edit Profile',
    },
  ];

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6">
      <DoctorExecutiveSummary analytics={analytics} isLoading={isLoadingAnalytics} />

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight">Clinician Workspace Modules</h2>
          <Badge variant="outline">Doctor Role Navigation</Badge>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {doctorTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <Spatial3DCard key={tile.title} maxTiltDeg={5} glareOpacity={0.12}>
                <Card className="glass-surface flex h-full flex-col justify-between transition-shadow hover:shadow-md">
                  <CardHeader className="pb-2">
                    <div className="bg-primary/10 text-primary mb-2 flex size-9 items-center justify-center rounded-lg">
                      <Icon className="size-4" />
                    </div>
                    <CardTitle className="text-sm font-bold">{tile.title}</CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      {tile.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-2">
                    <Button asChild variant="outline" size="sm" className="w-full">
                      <Link to={tile.to}>
                        {tile.cta}
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              </Spatial3DCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function AdminHomeWorkspace() {
  const adminTiles = [
    {
      title: 'Clinician Credential Verification',
      description:
        'Review state medical licenses, qualifications, and approve or reject applications.',
      to: '/admin',
      icon: Users,
      cta: 'Review Doctors',
    },
    {
      title: 'Security & HIPAA Audit Explorer',
      description:
        'Inspect immutable authentication, token-reuse, booking lock, and clinical Rx audit logs.',
      to: '/admin?tab=audit',
      icon: ShieldCheck,
      cta: 'View Audit Trail',
    },
    {
      title: 'PulsePay Gateway & 12% Commission',
      description:
        'Audit UPI QR, card, netbanking, wallet settlements, refunds, and platform fee totals.',
      to: '/admin?tab=payments',
      icon: Receipt,
      cta: 'Open Ledger',
    },
  ];

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold tracking-tight">Platform Governance Workspaces</h2>
        <Badge variant="outline">Admin Role Navigation</Badge>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {adminTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Spatial3DCard key={tile.title} maxTiltDeg={5} glareOpacity={0.12}>
              <Card className="glass-surface flex h-full flex-col justify-between transition-shadow hover:shadow-md">
                <CardHeader>
                  <div className="bg-primary/10 text-primary mb-2 flex size-9 items-center justify-center rounded-lg">
                    <Icon className="size-4" />
                  </div>
                  <CardTitle className="text-base">{tile.title}</CardTitle>
                  <CardDescription className="text-xs leading-relaxed">
                    {tile.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button asChild className="w-full">
                    <Link to={tile.to}>
                      {tile.cta}
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </Spatial3DCard>
          );
        })}
      </div>
    </section>
  );
}
