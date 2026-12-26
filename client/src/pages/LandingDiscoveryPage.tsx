import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  Globe2,
  Search,
  ShieldCheck,
  Stethoscope,
  Wallet,
} from 'lucide-react';
import {
  AdminHomeWorkspace,
  CompanyAboutOverviewBand,
  CompanyHowItWorksSection,
  DoctorHomeWorkspace,
  EnterpriseTrustSection,
  HeroProductPreviewCard,
  MncCapabilitiesGrid,
  SpecialtiesCoverageSection,
} from '@/components/HomeShowcaseSections';
import { InteractiveCarePlatformSuite } from '@/components/InteractiveShowcaseTools';
import {
  EnterpriseCredentialTickerBand,
  MncConsultationCompareSection,
  MncOutcomesAndFaqSection,
} from '@/components/MncProductSections';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  useAdminMetricsQuery,
  useDoctorAnalyticsQuery,
} from '@/hooks/usePulseHealthQueries';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';

export function LandingDiscoveryPage() {
  const user = useAuthStore((s) => s.user);
  const displayTimezone = useUiStore((s) => s.displayTimezone);

  const isDoctor = user?.role === 'doctor';
  const isAdmin = user?.role === 'admin';
  const isPatient = user?.role === 'patient';
  const allowDoctorNavigation = !isDoctor && !isAdmin;

  const doctorAnalyticsQuery = useDoctorAnalyticsQuery(isDoctor);
  const adminMetricsQuery = useAdminMetricsQuery(isAdmin);

  return (
    <div className="flex min-w-0 flex-col overflow-x-clip">
      {/* MNC Flagship Hero Section */}
      <section className="clinical-grid-bg relative overflow-hidden border-b bg-gradient-to-br from-primary/10 via-background/55 to-background/25">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-14">
          <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info" className="w-fit">
                <ShieldCheck className="size-3.5" />
                {isDoctor
                  ? 'Clinician Practice Station'
                  : isAdmin
                    ? 'Enterprise Governance Console'
                    : isPatient
                      ? 'Patient Care Workspace'
                      : 'PulseHealth Care Platform'}
              </Badge>
              <Badge variant="outline" className="w-fit">
                <Globe2 className="size-3.5" />
                Timezone: {displayTimezone}
              </Badge>
            </div>

            <div className="flex flex-col gap-3">
              <h1 className="text-3xl leading-[1.15] font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
                {isDoctor ? (
                  <>
                    Clinical Practice Command &amp;{' '}
                    <span className="text-primary">Telehealth Operations</span>
                  </>
                ) : isAdmin ? (
                  <>
                    Enterprise Healthcare Governance &amp;{' '}
                    <span className="text-primary">Telemetry Hub</span>
                  </>
                ) : isPatient ? (
                  <>
                    Your Connected{' '}
                    <span className="text-primary">Telehealth &amp; EHR Portal</span>
                  </>
                ) : (
                  <>
                    Enterprise Digital Healthcare,{' '}
                    <span className="text-primary">Engineered Around Trust</span>
                  </>
                )}
              </h1>

              <p className="text-muted-foreground max-w-2xl text-base leading-relaxed sm:text-lg">
                {isDoctor
                  ? 'Manage upcoming consultations, launch time-scoped video rooms, issue SHA-256 digital prescriptions, and track 88% net INR settlements across Today, 7 Days, and This Month.'
                  : isAdmin
                    ? 'Verify clinician credentials, inspect HIPAA-aligned audit logs, and monitor PulsePay INR gateway settlements and 12% platform fee revenue.'
                    : 'PulseHealth connects patients and accredited physicians across India with atomic slot locking, first-party PulsePay INR checkout, auto-expiring video consultations, and signed EHR PDFs.'}
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              {isDoctor ? (
                <>
                  <Button asChild size="lg" className="w-full sm:w-auto">
                    <Link to="/doctor">
                      <Stethoscope className="size-4" />
                      Open Consultation Queue
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                    <Link to="/doctor?tab=earnings">
                      <Wallet className="size-4" />
                      Earnings &amp; Analytics
                    </Link>
                  </Button>
                </>
              ) : isAdmin ? (
                <>
                  <Button asChild size="lg" className="w-full sm:w-auto">
                    <Link to="/admin">
                      <ShieldCheck className="size-4" />
                      Open Admin Center
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                    <Link to="/admin?tab=payments">PulsePay Ledger</Link>
                  </Button>
                </>
              ) : isPatient ? (
                <>
                  <Button asChild size="lg" className="w-full sm:w-auto">
                    <Link to="/patient">
                      <CalendarCheck className="size-4" />
                      Open My Care Portal
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                    <Link to="/doctors">
                      <Search className="size-4" />
                      Find Doctors
                    </Link>
                  </Button>
                </>
              ) : (
                <>
                  <Button asChild size="lg" className="w-full sm:w-auto">
                    <Link to="/doctors">
                      <Search className="size-4" />
                      Find Verified Doctors
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                    <Link to="/about">
                      <Building2 className="size-4" />
                      How PulseHealth Works
                    </Link>
                  </Button>
                </>
              )}
            </div>

            <div className="text-muted-foreground flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs font-medium">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" />
                {isDoctor
                  ? '88% Net Payout Settlement'
                  : isAdmin
                    ? 'Full RBAC & Audit Telemetry'
                    : 'HIPAA-Aligned Clinical Security'}
              </span>
              <span>Zero Double-Booking Races</span>
              <span>Self-Hosted PulsePay INR</span>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-5">
            <HeroProductPreviewCard
              user={user}
              doctorAnalytics={doctorAnalyticsQuery.data}
              adminMetrics={adminMetricsQuery.data}
            />
          </div>
        </div>
      </section>

      {/* Enterprise Trust Strip */}
      <EnterpriseCredentialTickerBand />

      {/* Role-Specific Command Workspace or Enterprise Capabilities */}
      <MncCapabilitiesGrid />

      {isDoctor ? (
        <>
          <DoctorHomeWorkspace
            analytics={doctorAnalyticsQuery.data}
            isLoadingAnalytics={doctorAnalyticsQuery.isLoading}
          />
          <CompanyAboutOverviewBand />
          <InteractiveCarePlatformSuite allowDoctorNavigation={false} />
          <MncConsultationCompareSection allowDoctorNavigation={false} />
          <MncOutcomesAndFaqSection />
          <EnterpriseTrustSection allowDoctorNavigation={false} />
        </>
      ) : isAdmin ? (
        <>
          <AdminHomeWorkspace />
          <CompanyAboutOverviewBand />
          <InteractiveCarePlatformSuite allowDoctorNavigation={false} />
          <MncOutcomesAndFaqSection />
          <EnterpriseTrustSection allowDoctorNavigation={false} />
        </>
      ) : (
        <>
          <CompanyAboutOverviewBand />
          <MncConsultationCompareSection allowDoctorNavigation={allowDoctorNavigation} />
          <InteractiveCarePlatformSuite allowDoctorNavigation={allowDoctorNavigation} />
          <CompanyHowItWorksSection isLoggedInPatient={isPatient} showPatientActions={isPatient} />
          <SpecialtiesCoverageSection allowDoctorNavigation={allowDoctorNavigation} />
          <MncOutcomesAndFaqSection />
          <EnterpriseTrustSection allowDoctorNavigation={allowDoctorNavigation} />
        </>
      )}
    </div>
  );
}
