import type { QueryClient } from '@tanstack/react-query';
import { fetchDoctorsDirectory, pulseKeys } from '@/hooks/usePulseHealthQueries';

const routePrefetchMap: Array<{ prefix: string; load: () => Promise<unknown> }> = [
  { prefix: '/doctors', load: () => import('@/pages/FindDoctorsPage') },
  { prefix: '/patient', load: () => import('@/pages/PatientPortalPage') },
  { prefix: '/doctor', load: () => import('@/pages/DoctorStationPage') },
  { prefix: '/admin', load: () => import('@/pages/AdminCenterPage') },
  { prefix: '/profile', load: () => import('@/pages/ProfilePage') },
  { prefix: '/auth', load: () => import('@/pages/AuthPage') },
  { prefix: '/about', load: () => import('@/pages/CompanyInfoPage') },
  { prefix: '/privacy', load: () => import('@/pages/CompanyInfoPage') },
  { prefix: '/terms', load: () => import('@/pages/CompanyInfoPage') },
  { prefix: '/security', load: () => import('@/pages/CompanyInfoPage') },
  { prefix: '/contact', load: () => import('@/pages/CompanyInfoPage') },
];

const warmedRoutes = new Set<string>();

/**
 * Warms lazy route JS chunks (and public directory data for Guests/Patients)
 * on pointer hover/focus so route transitions happen without skeleton delay.
 */
export function prefetchDestination(to: string, queryClient?: QueryClient): void {
  const path = to.split('?')[0];
  const entry =
    path === '/'
      ? { prefix: '/', load: () => import('@/pages/LandingDiscoveryPage') }
      : routePrefetchMap.find((r) => path === r.prefix || path.startsWith(`${r.prefix}/`));

  if (entry && !warmedRoutes.has(entry.prefix)) {
    warmedRoutes.add(entry.prefix);
    void entry.load().catch(() => {
      warmedRoutes.delete(entry.prefix);
    });
  }

  if (path === '/doctors' && queryClient) {
    const defaultFilters = { sortBy: 'rating' as const, verifiedOnly: 'true' as const };
    void queryClient.prefetchQuery({
      queryKey: pulseKeys.doctors(defaultFilters),
      queryFn: () => fetchDoctorsDirectory(defaultFilters),
      staleTime: 60_000,
    });
  }
}
