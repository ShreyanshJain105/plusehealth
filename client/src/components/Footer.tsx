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

  return (
    <footer className="bg-card/60 mt-12 border-t">
      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-center">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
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
            Enterprise-grade clinical appointment engine with zero race-condition slot locking,
            HIPAA-aligned RBAC audit trails, and SHA-256 signed vector Rx PDFs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            HttpOnly JWT Rotation
          </span>
          <span className="text-muted-foreground flex items-center gap-1.5">
            <Lock className="text-primary size-3.5" />
            Atomic Slot Protection
          </span>
          <div className="flex items-center gap-3">
            <Link to="/" className="text-muted-foreground hover:text-foreground font-medium">
              Specialists
            </Link>
            {user ? (
              <Link
                to="/profile"
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 font-medium"
              >
                <UserCircle2 className="size-3.5" />
                My Profile
              </Link>
            ) : (
              <Link to="/auth" className="text-muted-foreground hover:text-foreground font-medium">
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
