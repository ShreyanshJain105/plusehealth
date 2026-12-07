import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, Lock, ShieldCheck, UserCircle2 } from 'lucide-react';
import { getHealthzUrl } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';

interface HealthSummary {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  database?: { connected: boolean };
  cache?: { mode: string; connected: boolean };
}

export function Footer() {
  const user = useAuthStore((s) => s.user);
  const isDoctor = user?.role === 'doctor';
  const isAdmin = user?.role === 'admin';

  const healthQuery = useQuery<HealthSummary | null>({
    queryKey: ['system-health'],
    queryFn: async () => {
      const response = await fetch(getHealthzUrl());
      const payload = (await response.json().catch(() => null)) as {
        data?: HealthSummary;
      } | null;
      return payload?.data ?? null;
    },
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: 1,
  });

  const health = healthQuery.data;
  const isHealthy = health?.status === 'ok';
  const isDegraded = health?.status === 'degraded' || healthQuery.isError;

  const platformLinks = isDoctor
    ? [
        { label: 'Home Overview', to: '/' },
        { label: 'Consultation Queue', to: '/doctor' },
        { label: 'Earnings & 12% Ledger', to: '/doctor?tab=earnings' },
        { label: 'Shift Schedule', to: '/doctor?tab=schedule' },
        { label: 'Practice Profile', to: '/profile' },
      ]
    : isAdmin
      ? [
          { label: 'Home Overview', to: '/' },
          { label: 'Clinician Verification', to: '/admin' },
          { label: 'HIPAA Audit Trail', to: '/admin?tab=audit' },
          { label: 'PulsePay Ledger', to: '/admin?tab=payments' },
          { label: 'Account Profile', to: '/profile' },
        ]
      : [
          { label: 'Home Overview', to: '/' },
          { label: 'Find Verified Doctors', to: '/doctors' },
          { label: 'Patient Appointments', to: '/patient' },
          { label: 'EHR & Prescriptions', to: '/patient?tab=records' },
          { label: 'PulsePay Receipts', to: '/patient?tab=payments' },
        ];

  return (
    <footer className="glass-surface relative z-10 mt-14 border-t">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
          {/* Brand & Live Telemetry */}
          <div className="flex flex-col gap-3 lg:col-span-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
                <Activity className="size-4" />
              </div>
              <span className="text-sm font-bold tracking-tight">PulseHealth Care Platform</span>
              <span
                title={
                  health
                    ? `API ${health.status.toUpperCase()} · DB ${health.database?.connected ? 'Connected' : 'Offline'} · Cache ${health.cache?.mode ?? 'memory'}`
                    : 'Checking API health'
                }
                className="bg-background/80 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium"
              >
                <span
                  className={cn(
                    'size-2 rounded-full',
                    isHealthy
                      ? 'bg-emerald-500 motion-safe:animate-pulse'
                      : isDegraded
                        ? 'bg-amber-500'
                        : 'bg-muted-foreground/50'
                  )}
                />
                {isHealthy
                  ? 'Systems Operational'
                  : isDegraded
                    ? 'Degraded Mode'
                    : 'Checking Status'}
              </span>
            </div>

            <p className="text-muted-foreground max-w-md text-xs leading-relaxed">
              Enterprise-grade telehealth, atomic slot booking, self-hosted PulsePay INR payments,
              time-scoped consultation rooms, and SHA-256 signed digital prescriptions.
            </p>

            <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                HttpOnly JWT Rotation
              </span>
              <span className="flex items-center gap-1.5">
                <Lock className="text-primary size-3.5" />
                Atomic Slot Protection
              </span>
            </div>
          </div>

          {/* Role-Aware Platform Navigation */}
          <div className="flex flex-col gap-2.5 lg:col-span-3">
            <h3 className="text-xs font-bold tracking-wider uppercase text-foreground">
              Platform Workspace
            </h3>
            <ul className="flex flex-col gap-2 text-xs">
              {platformLinks.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company Pages */}
          <div className="flex flex-col gap-2.5 lg:col-span-2">
            <h3 className="text-xs font-bold tracking-wider uppercase text-foreground">
              Company
            </h3>
            <ul className="flex flex-col gap-2 text-xs">
              <li>
                <Link to="/about" className="text-muted-foreground hover:text-foreground transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/security" className="text-muted-foreground hover:text-foreground transition-colors">
                  Security &amp; Trust
                </Link>
              </li>
              <li>
                <Link to="/contact" className="text-muted-foreground hover:text-foreground transition-colors">
                  Contact Support
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal & Access */}
          <div className="flex flex-col gap-2.5 lg:col-span-3">
            <h3 className="text-xs font-bold tracking-wider uppercase text-foreground">
              Legal &amp; Governance
            </h3>
            <ul className="flex flex-col gap-2 text-xs">
              <li>
                <Link to="/privacy" className="text-muted-foreground hover:text-foreground transition-colors">
                  Privacy Policy (PHI)
                </Link>
              </li>
              <li>
                <Link to="/terms" className="text-muted-foreground hover:text-foreground transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link to="/terms#refunds" className="text-muted-foreground hover:text-foreground transition-colors">
                  Cancellation &amp; INR Refund Policy
                </Link>
              </li>
              {user ? (
                <li>
                  <Link
                    to="/profile"
                    className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 font-medium transition-colors"
                  >
                    <UserCircle2 className="size-3.5" />
                    Manage My Account
                  </Link>
                </li>
              ) : (
                <li>
                  <Link to="/auth" className="text-primary font-semibold hover:underline">
                    Sign In / Create Account
                  </Link>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Bottom Attribution Bar */}
        <div className="mt-8 flex flex-col justify-between gap-3 border-t pt-6 text-xs sm:flex-row sm:items-center">
          <span className="text-muted-foreground">
            &copy; {new Date().getFullYear()} PulseHealth Care Platform. All rights reserved.
          </span>
          <span className="bg-background/90 inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 font-semibold text-foreground shadow-2xs">
            <ShieldCheck className="text-primary size-3.5 shrink-0" />
            Developed and tested by Shreyansh Jain, Associate QA
          </span>
        </div>
      </div>
    </footer>
  );
}
