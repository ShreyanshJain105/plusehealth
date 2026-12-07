import * as React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  Globe2,
  IndianRupee,
  Lock,
  Mail,
  MapPin,
  PhoneCall,
  Send,
  ShieldCheck,
  Stethoscope,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore } from '@/stores/authStore';

export type CompanySection = 'about' | 'privacy' | 'terms' | 'security' | 'contact';

const SECTION_LINKS: { key: CompanySection; label: string; to: string }[] = [
  { key: 'about', label: 'About Us', to: '/about' },
  { key: 'security', label: 'Security & Trust', to: '/security' },
  { key: 'privacy', label: 'Privacy Policy', to: '/privacy' },
  { key: 'terms', label: 'Terms & Refunds', to: '/terms' },
  { key: 'contact', label: 'Contact', to: '/contact' },
];

export function CompanyInfoPage({ section }: { section: CompanySection }) {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const allowDoctorNavigation = user?.role !== 'doctor' && user?.role !== 'admin';

  const [contactName, setContactName] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [contactTopic, setContactTopic] = React.useState('Patient Support');
  const [contactMessage, setContactMessage] = React.useState('');

  React.useEffect(() => {
    if (location.hash === '#refunds') {
      window.setTimeout(() => {
        document.getElementById('refunds')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [section, location.hash]);

  function handleInquirySubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) {
      toast.error('Please enter your name, email address, and inquiry details.');
      return;
    }
    toast.success(
      `Inquiry recorded (${contactTopic}). Our clinical support team will reach out to ${contactEmail.trim()}.`
    );
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Corporate Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-2">
          <div className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-lg">
            <Activity className="size-4" />
          </div>
          <span className="text-sm font-bold tracking-tight">PulseHealth Corporate &amp; Legal</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SECTION_LINKS.map((item) => (
            <Button
              key={item.key}
              asChild
              size="sm"
              variant={section === item.key ? 'default' : 'outline'}
              className="h-8 rounded-full px-3 text-xs"
            >
              <Link to={item.to}>{item.label}</Link>
            </Button>
          ))}
        </div>
      </div>

      {section === 'about' && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <Badge variant="info" className="w-fit gap-1.5">
              <Building2 className="size-3.5" />
              Company Overview
            </Badge>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              About PulseHealth Care Platform
            </h1>
            <p className="text-muted-foreground max-w-3xl text-sm leading-relaxed sm:text-base">
              PulseHealth is an Indian healthcare technology platform built to bring enterprise-grade
              reliability, pricing clarity in INR, atomic appointment scheduling, ephemeral video
              consultations, and cryptographically signed digital prescriptions to outpatient care.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Stethoscope className="text-primary size-4" />
                  Clinical Rigor
                </CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-xs leading-relaxed">
                Every clinician profile lists verified state medical registration credentials,
                hospital clinic addresses, spoke languages, and transparent INR fees before a slot is
                ever locked.
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <IndianRupee className="text-primary size-4" />
                  Self-Hosted PulsePay INR
                </CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-xs leading-relaxed">
                Built without third-party gateway dependencies: supports dynamic UPI QR, UPI ID,
                Luhn-validated Debit &amp; Credit Cards, NetBanking, and Wallets with instant PDF
                tax receipts and an automated 12% platform fee / 88% clinician settlement ledger.
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Video className="text-primary size-4" />
                  Time-Scoped Telehealth
                </CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-xs leading-relaxed">
                Paid video appointments automatically provision a shared Meet or Zoom room link to
                both Patient and Doctor portals strictly for the appointment slot and remove it once
                the session completes or expires.
              </CardContent>
            </Card>
          </div>

          <Card className="bg-muted/30">
            <CardHeader>
              <CardTitle className="text-base">Operating Hubs &amp; Quality Engineering</CardTitle>
              <CardDescription>
                Pan-India clinical coverage &amp; continuous engineering assurance
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span className="font-bold text-foreground">Verified Specialist Hubs</span>
                <span className="text-muted-foreground leading-relaxed">
                  Mumbai (Bandra West &amp; Breach Candy) · Bengaluru (Indiranagar) · New Delhi NCR
                  (Greater Kailash &amp; Vasant Kunj) · Hyderabad (Jubilee Hills) · Pune (Koregaon
                  Park) · Ahmedabad (C.G. Road).
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="font-bold text-foreground">Quality Engineering &amp; Release Standard</span>
                <span className="text-muted-foreground leading-relaxed">
                  Backed by integration concurrency verification, RBAC role-isolation tests,
                  zero-race booking validation, and end-to-end QA review. Developed and tested by
                  Shreyansh Jain, Associate QA.
                </span>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-3">
            {allowDoctorNavigation && (
              <Button asChild>
                <Link to="/doctors">
                  Find Verified Doctors
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to="/contact">Contact Corporate Team</Link>
            </Button>
          </div>
        </div>
      )}

      {section === 'security' && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <Badge variant="info" className="w-fit gap-1.5">
              <ShieldCheck className="size-3.5" />
              Security &amp; Trust Center
            </Badge>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Zero-Trust Architecture &amp; Clinical Data Controls
            </h1>
            <p className="text-muted-foreground max-w-3xl text-sm leading-relaxed sm:text-base">
              PulseHealth applies defense-in-depth protections across authentication sessions,
              atomic appointment locks, electronic health records, and payment settlement logs.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              {
                icon: Lock,
                title: 'HttpOnly Rotating JWT & Reuse Detection',
                detail:
                  'Access tokens stay short-lived inside HttpOnly cookies. Refresh token families rotate on every renewal and revoke immediately if replay or token reuse is detected.',
              },
              {
                icon: ShieldCheck,
                title: 'Strict Role-Based Access Isolation',
                detail:
                  'Patient booking endpoints, Doctor clinical queues & 88% earnings ledgers, and Admin verification/audit tools enforce server-side RBAC on every request.',
              },
              {
                icon: Video,
                title: 'Ephemeral Video Room Auto-Removal',
                detail:
                  'Meeting URLs exist exclusively during paid appointment windows. A 30-second background sweeper plus completion/cancellation hooks automatically purge expired links.',
              },
              {
                icon: FileText,
                title: 'Immutable Audit Trail & Allergy Guard',
                detail:
                  'Every sign-in, booking lock, prescription issuance, payment refund, and clinician verification records timestamped audit metadata. Prescriptions block conflicting allergies.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title}>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Icon className="text-primary size-4" />
                      {item.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-muted-foreground text-xs leading-relaxed">
                    {item.detail}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {section === 'privacy' && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Badge variant="outline" className="w-fit">
              Effective Date: December 2026
            </Badge>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Privacy Policy &amp; Protected Health Information (PHI)
            </h1>
            <p className="text-muted-foreground text-sm">
              How PulseHealth collects, protects, processes, and limits access to personal and
              clinical information.
            </p>
          </div>

          <Card>
            <CardContent className="flex flex-col gap-5 pt-6 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              <section className="flex flex-col gap-1.5">
                <h2 className="text-base font-bold text-foreground">
                  1. Clinical &amp; Account Data Collected
                </h2>
                <p>
                  We collect account identity details (name, email, phone, preferred timezone),
                  patient intake records (allergies, active medications, symptoms shared for
                  consultations), clinician licensing metadata, and structured INR payment receipts.
                </p>
              </section>
              <Separator />
              <section className="flex flex-col gap-1.5">
                <h2 className="text-base font-bold text-foreground">
                  2. Purpose &amp; Role-Scoped Access
                </h2>
                <p>
                  Patient health history is visible strictly to the authenticated patient and the
                  attending physician assigned to an active appointment. Platform administrators inspect
                  compliance metrics and clinician verification statuses without exposing private
                  notes unnecessarily.
                </p>
              </section>
              <Separator />
              <section className="flex flex-col gap-1.5">
                <h2 className="text-base font-bold text-foreground">
                  3. Ephemeral Video Consultation Links
                </h2>
                <p>
                  Generated consultation room links remain accessible only for the confirmed booking
                  window and are automatically removed once the visit concludes or passes expiry.
                </p>
              </section>
              <Separator />
              <section className="flex flex-col gap-1.5">
                <h2 className="text-base font-bold text-foreground">
                  4. Patient Privacy Inquiries
                </h2>
                <p>
                  You can review active sessions, update contact preferences from your Profile
                  settings, or contact our privacy desk via{' '}
                  <Link to="/contact" className="text-primary font-semibold underline">
                    Contact Support
                  </Link>
                  .
                </p>
              </section>
            </CardContent>
          </Card>
        </div>
      )}

      {section === 'terms' && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Badge variant="outline" className="w-fit">
              Terms &amp; INR Settlement Governance
            </Badge>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Terms of Service &amp; Refund Policy
            </h1>
            <p className="text-muted-foreground text-sm">
              Governing digital consultations, atomic slot reservations, PulsePay INR payments, and
              clinician fee settlements.
            </p>
          </div>

          <Card>
            <CardContent className="flex flex-col gap-5 pt-6 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              <section className="flex flex-col gap-1.5">
                <h2 className="text-base font-bold text-foreground">
                  1. Telehealth Scope &amp; Medical Emergencies
                </h2>
                <p>
                  PulseHealth facilitates scheduled non-emergency consultations with licensed
                  clinicians. For acute medical emergencies, contact emergency hospital services
                  immediately rather than booking an outpatient slot.
                </p>
              </section>
              <Separator />
              <section className="flex flex-col gap-1.5">
                <h2 className="text-base font-bold text-foreground">
                  2. Atomic 5-Minute Slot Reservations
                </h2>
                <p>
                  When a patient selects a clinical slot, PulseHealth enforces a 5-minute atomic
                  hold. Holds automatically release back to the clinic calendar if INR payment is
                  not finalized before timer expiration.
                </p>
              </section>
              <Separator />
              <section id="refunds" className="scroll-mt-24 flex flex-col gap-1.5">
                <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                  <CheckCircle2 className="text-primary size-4" />
                  3. Cancellations, Rescheduling &amp; INR Refund Policy
                </h2>
                <p>
                  Cancelling a paid upcoming booking automatically triggers a full INR refund entry
                  through the self-hosted PulsePay gateway ledger and immediately removes any active
                  video consultation URL. Rescheduling transfers the existing paid intent cleanly to
                  the new slot without charging twice.
                </p>
              </section>
              <Separator />
              <section className="flex flex-col gap-1.5">
                <h2 className="text-base font-bold text-foreground">
                  4. Clinician Commission Schedule (12% Platform Fee / 88% Net Payout)
                </h2>
                <p>
                  For each completed paid consultation, PulseHealth deducts a standardized 12%
                  platform &amp; infrastructure governance fee (covering video transport, payment
                  processing, PDF generation, and EHR hosting) and credits 88% net payout to the
                  attending physician ledger.
                </p>
              </section>
            </CardContent>
          </Card>
        </div>
      )}

      {section === 'contact' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-5">
            <Badge variant="info" className="w-fit gap-1.5">
              <PhoneCall className="size-3.5" />
              Enterprise &amp; Clinical Support
            </Badge>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Contact PulseHealth
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Reach our clinical operations desk for hospital partnerships, doctor credential
              verification assistance, billing questions, or security disclosures.
            </p>

            <Card className="bg-muted/35">
              <CardContent className="flex flex-col gap-3 pt-5 text-xs">
                <div className="flex items-start gap-2.5">
                  <Mail className="text-primary mt-0.5 size-4 shrink-0" />
                  <div>
                    <div className="font-bold text-foreground">Care &amp; Billing Desk</div>
                    <div className="text-muted-foreground">care@pulsehealth.io</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="text-primary mt-0.5 size-4 shrink-0" />
                  <div>
                    <div className="font-bold text-foreground">Security &amp; Governance</div>
                    <div className="text-muted-foreground">security@pulsehealth.io</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="text-primary mt-0.5 size-4 shrink-0" />
                  <div>
                    <div className="font-bold text-foreground">Clinical Operations HQ</div>
                    <div className="text-muted-foreground">
                      Indiranagar 100 Feet Rd, Bengaluru, Karnataka 560038
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Globe2 className="text-primary mt-0.5 size-4 shrink-0" />
                  <div>
                    <div className="font-bold text-foreground">Support Hours</div>
                    <div className="text-muted-foreground">
                      Mon - Sat, 08:00 AM - 09:00 PM IST (Asia/Kolkata)
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="shadow-sm lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-lg">Send a Support or Partnership Inquiry</CardTitle>
              <CardDescription>
                Fill out the form below to route your message to the right clinical desk.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleInquirySubmit} className="flex flex-col gap-4">
                <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="contact-name">Full Name</FieldLabel>
                    <Input
                      id="contact-name"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Your name"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="contact-email">Work or Personal Email</FieldLabel>
                    <Input
                      id="contact-email"
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="you@domain.com"
                    />
                  </Field>
                </FieldGroup>

                <Field>
                  <FieldLabel htmlFor="contact-topic">Department</FieldLabel>
                  <Input
                    id="contact-topic"
                    value={contactTopic}
                    onChange={(e) => setContactTopic(e.target.value)}
                    placeholder="Patient Support / Doctor Onboarding / PulsePay Billing"
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="contact-message">How can we assist?</FieldLabel>
                  <Textarea
                    id="contact-message"
                    required
                    rows={4}
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    placeholder="Share consultation reference, clinic details, or platform question..."
                  />
                </Field>

                <Button type="submit" className="w-full sm:w-fit">
                  <Send className="size-4" />
                  Submit Inquiry
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
