import * as React from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  Globe2,
  HelpCircle,
  IndianRupee,
  Lock,
  ShieldCheck,
  Sparkles,
  Timer,
  Video,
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
import { cn } from '@/lib/utils';

const ACCREDITATION_BADGES = [
  { icon: ShieldCheck, label: 'NMC / State License Governed' },
  { icon: IndianRupee, label: 'NPCI UPI QR · Luhn Card PulsePay' },
  { icon: Lock, label: 'WiredTiger Zero-Race Locks' },
  { icon: Video, label: 'Time-Scoped Auto-Expiring Meet' },
  { icon: FileCheck2, label: 'SHA-256 Verified Vector Rx PDFs' },
  { icon: Globe2, label: '6 Indian Clinical Metro Hubs' },
];

const CONSULTATION_MODES = [
  {
    key: 'video',
    badge: 'Most Popular · Remote Care',
    icon: Video,
    title: 'HD Video Teleconsultation',
    subtitle: 'Join securely from home across any timezone with zero external app setup.',
    highlights: [
      'Instant Jitsi HD room (or clinician Zoom / Google Meet link)',
      'Unlocks 10 minutes prior to slot and auto-purges upon completion',
      'Live patient allergy & EHR summary visible alongside the call',
      'Signed SHA-256 digital prescription delivered as downloadable PDF',
    ],
    sla: 'Booking Window Auto-Scoped',
    accentClass: 'border-primary/30 from-primary/8',
  },
  {
    key: 'clinic',
    badge: 'Priority Outpatient',
    icon: Building2,
    title: 'In-Clinic Priority Consultation',
    subtitle: 'Confirmed outpatient timeslot across Mumbai, Bengaluru, Delhi NCR & Hyderabad.',
    highlights: [
      '5-minute exclusive slot hold eliminates double-booked clinic rooms',
      'Pre-paid INR checkout via PulsePay QR / Card skips front-desk queues',
      'Digital clinical vitals & prescriptions synced directly to Patient EHR',
      'One-click rescheduling or full automatic INR refund on cancellation',
    ],
    sla: 'Exact Clinic Calendar Lock',
    accentClass: 'border-emerald-500/30 from-emerald-500/8',
  },
];

const OUTCOME_METRICS = [
  { value: '< 60s', label: 'Slot Reservation to Confirmed Paid Visit' },
  { value: '0%', label: 'Concurrent Double-Booking Failures' },
  { value: '88%', label: 'Direct Net Payout Credited to Clinicians' },
  { value: '100%', label: 'Expired Call Links Auto-Removed' },
];

const ENTERPRISE_FAQS = [
  {
    q: 'How does PulseHealth prevent two patients from booking the same slot simultaneously?',
    a: 'Every booking begins with a 5-minute atomic hold backed by cache-level distributed locks and a partial unique MongoDB index on (doctorId, date, timeSlot). Only one confirmation succeeds while competing requests cleanly receive a conflict notification.',
  },
  {
    q: 'When are video consultation links generated and removed?',
    a: 'Once INR checkout via PulsePay succeeds for a video consultation, an identical meeting URL is provisioned to both Patient and Attending Doctor portals strictly for that slot window. Our 30-second background scheduler and completion/cancellation hooks automatically purge links once the visit ends.',
  },
  {
    q: 'What payment methods does PulsePay support and how do refunds work?',
    a: 'PulsePay is built first-party with zero external gateway dependencies, supporting Dynamic UPI QR, UPI ID (VPA), Luhn-validated Debit/Credit Cards, Indian NetBanking, and Digital Wallets. Cancelling an upcoming paid appointment triggers an instant INR refund ledger record and receipt update.',
  },
  {
    q: 'How is clinician revenue calculated and displayed in the Doctor Portal?',
    a: 'Doctors see live bookings and settlement analytics across Today, Last 7 Days, This Month, and All Time. Each paid consultation transparently logs Gross INR, the 12% PulseHealth infrastructure fee, and 88% Net Payout with CSV exports.',
  },
];

export function EnterpriseCredentialTickerBand() {
  return (
    <section
      aria-label="Platform compliance and infrastructure highlights"
      className="border-b bg-card/55 backdrop-blur-xs"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-4 py-3 sm:px-6">
        {ACCREDITATION_BADGES.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="text-muted-foreground flex items-center gap-2 text-xs font-medium"
            >
              <Icon className="text-primary size-3.5 shrink-0" />
              <span>{item.label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function MncConsultationCompareSection({
  allowDoctorNavigation,
}: {
  allowDoctorNavigation: boolean;
}) {
  return (
    <section className="cv-auto mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 pt-10 sm:px-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <Badge variant="outline" className="mb-2 gap-1.5">
            <Sparkles className="text-primary size-3.5" />
            Flexible Care Delivery
          </Badge>
          <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
            Video Telehealth or Priority In-Clinic — Built to One Clinical Standard
          </h2>
          <p className="text-muted-foreground text-sm">
            Compare consultation formats backed by atomic scheduling, PulsePay INR protection, and
            verifiable digital records.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {CONSULTATION_MODES.map((mode) => {
          const Icon = mode.icon;
          return (
            <Spatial3DCard key={mode.key} maxTiltDeg={4} glareOpacity={0.11}>
              <Card
                className={cn(
                  'glass-surface h-full bg-gradient-to-br via-card to-card shadow-md',
                  mode.accentClass
                )}
              >
                <CardHeader className="border-b pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="bg-primary/12 text-primary flex size-9 items-center justify-center rounded-lg">
                        <Icon className="size-4" />
                      </div>
                      <CardTitle className="text-base font-bold">{mode.title}</CardTitle>
                    </div>
                    <Badge variant="secondary" className="text-[11px]">
                      {mode.badge}
                    </Badge>
                  </div>
                  <CardDescription className="pt-1">{mode.subtitle}</CardDescription>
                </CardHeader>

                <CardContent className="flex flex-col justify-between gap-4 pt-4">
                  <ul className="flex flex-col gap-2.5 text-xs">
                    {mode.highlights.map((pt) => (
                      <li key={pt} className="text-muted-foreground flex items-start gap-2">
                        <CheckCircle2 className="text-primary mt-0.5 size-3.5 shrink-0" />
                        <span className="leading-relaxed">{pt}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                      <Timer className="text-primary size-3.5" />
                      {mode.sla}
                    </span>
                    {allowDoctorNavigation && (
                      <Button asChild size="sm" variant="outline">
                        <Link to="/doctors">
                          Book {mode.key === 'video' ? 'Video' : 'Clinic'} Visit
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </Spatial3DCard>
          );
        })}
      </div>
    </section>
  );
}

export function MncOutcomesAndFaqSection() {
  const [openIndex, setOpenIndex] = React.useState<number | null>(0);
  const shouldReduceMotion = useReducedMotion();

  return (
    <section className="cv-auto mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-10 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Enterprise Reliability Metrics Card */}
        <div className="lg:col-span-5">
          <Spatial3DCard maxTiltDeg={4} glareOpacity={0.1}>
            <Card className="glass-surface h-full border-primary/20 bg-gradient-to-br from-primary/6 via-card to-card shadow-md">
              <CardHeader>
                <Badge variant="success" className="mb-1 w-fit gap-1.5">
                  <Award className="size-3.5" />
                  Verified Production Benchmarks
                </Badge>
                <CardTitle className="text-xl font-extrabold">
                  Built Like an MNC Healthcare Platform
                </CardTitle>
                <CardDescription>
                  Engineered with deterministic database invariants, automatic call lifecycle
                  hygiene, and transparent INR settlements.
                </CardDescription>
              </CardHeader>

              <CardContent className="grid grid-cols-2 gap-3">
                {OUTCOME_METRICS.map((item) => (
                  <div
                    key={item.label}
                    className="bg-background/85 flex flex-col gap-1 rounded-xl border p-3.5 shadow-2xs"
                  >
                    <span className="font-display text-primary tabular-nums text-2xl font-extrabold">
                      {item.value}
                    </span>
                    <span className="text-muted-foreground text-[11px] leading-snug">
                      {item.label}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </Spatial3DCard>
        </div>

        {/* Interactive Enterprise FAQ Accordion */}
        <div className="lg:col-span-7">
          <Card className="glass-surface h-full border-primary/15 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="text-primary size-4" />
                <CardTitle className="text-lg font-bold">
                  Platform Architecture &amp; Care FAQs
                </CardTitle>
              </div>
              <CardDescription>
                Quick answers on scheduling integrity, PulsePay INR settlement, and data privacy.
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col gap-2.5">
              {ENTERPRISE_FAQS.map((faq, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div
                    key={faq.q}
                    className="bg-background/85 overflow-hidden rounded-xl border transition-colors hover:border-primary/35"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-bold sm:text-sm"
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        className={cn(
                          'text-muted-foreground size-4 shrink-0 transition-transform duration-200',
                          isOpen && 'rotate-180 text-primary'
                        )}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={shouldReduceMotion ? undefined : { height: 0, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className="overflow-hidden"
                        >
                          <div className="text-muted-foreground border-t px-4 py-3 text-xs leading-relaxed">
                            {faq.a}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
