import * as React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Home, ShieldAlert, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { AmbientClinicalBackdrop } from '@/components/AmbientClinicalBackdrop';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/sonner';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import type { UserRole } from '@/types/contracts';

const LandingDiscoveryPage = React.lazy(() =>
  import('@/pages/LandingDiscoveryPage').then((m) => ({ default: m.LandingDiscoveryPage }))
);
const FindDoctorsPage = React.lazy(() =>
  import('@/pages/FindDoctorsPage').then((m) => ({ default: m.FindDoctorsPage }))
);
const CompanyInfoPage = React.lazy(() =>
  import('@/pages/CompanyInfoPage').then((m) => ({ default: m.CompanyInfoPage }))
);
const AuthPage = React.lazy(() =>
  import('@/pages/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const PatientPortalPage = React.lazy(() =>
  import('@/pages/PatientPortalPage').then((m) => ({ default: m.PatientPortalPage }))
);
const DoctorStationPage = React.lazy(() =>
  import('@/pages/DoctorStationPage').then((m) => ({ default: m.DoctorStationPage }))
);
const AdminCenterPage = React.lazy(() =>
  import('@/pages/AdminCenterPage').then((m) => ({ default: m.AdminCenterPage }))
);
const ProfilePage = React.lazy(() =>
  import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);

function RouteSkeletonFallback() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:px-6">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      staleTime: 45_000,
      gcTime: 10 * 60_000,
    },
  },
});

function getHomePathForRole(role: UserRole): string {
  if (role === 'doctor') return '/doctor';
  if (role === 'admin') return '/admin';
  return '/patient';
}

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);

  if (isBootstrapping) {
    return <RouteSkeletonFallback />;
  }

  if (!user) {
    return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  }

  if (!allowedRoles.includes(user.role)) {
    const ownPortal = getHomePathForRole(user.role);
    return (
      <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-md items-center px-4 py-12">
        <Card className="w-full">
          <CardHeader>
            <div className="bg-amber-500/12 text-amber-600 dark:text-amber-400 mb-2 flex size-11 items-center justify-center rounded-full">
              <ShieldAlert className="size-5" />
            </div>
            <CardTitle>Role access restricted</CardTitle>
            <CardDescription>
              You are signed in as <span className="font-semibold capitalize">{user.role}</span> (
              {user.email}). This workspace requires{' '}
              <span className="font-semibold capitalize">{allowedRoles.join(' / ')}</span> access.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs">
            Return to your assigned clinical portal or sign out to switch accounts.
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to={ownPortal}>Go to my portal</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">
                <Home className="size-4" />
                Home Overview
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}

function NotFoundFallback() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-md items-center px-4 py-12">
      <Card className="w-full text-center">
        <CardHeader>
          <CardTitle className="text-2xl">Page not found</CardTitle>
          <CardDescription>
            The clinical route you requested does not exist or has moved.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-center">
          <Button asChild>
            <Link to="/">
              <Home className="size-4" />
              Back to Home Overview
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

export function App() {
  const syncThemeClass = useUiStore((s) => s.syncThemeClass);
  const bootstrapSession = useAuthStore((s) => s.bootstrapSession);
  const [isOnline, setIsOnline] = React.useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  React.useEffect(() => {
    syncThemeClass();
    void bootstrapSession();
  }, [syncThemeClass, bootstrapSession]);

  React.useEffect(() => {
    function handleOffline() {
      setIsOnline(false);
    }
    function handleOnline() {
      setIsOnline(true);
      toast.success('Connection restored — clinical data synced');
    }
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <div className="bg-background text-foreground relative flex min-h-screen flex-col">
            <AmbientClinicalBackdrop />
            <Navbar />
            {!isOnline && (
              <div
                role="status"
                aria-live="polite"
                className="relative z-10 flex items-center justify-center gap-2 border-b bg-amber-500/15 px-4 py-2 text-xs font-medium text-amber-800 dark:text-amber-300"
              >
                <WifiOff className="size-3.5 shrink-0" />
                You appear to be offline. Live slot locks and PulsePay checkout require an active connection.
              </div>
            )}
            <main className="relative z-10 flex-1">
              <React.Suspense fallback={<RouteSkeletonFallback />}>
                <Routes>
                  <Route path="/" element={<LandingDiscoveryPage />} />
                  <Route path="/doctors" element={<FindDoctorsPage />} />
                  <Route path="/about" element={<CompanyInfoPage section="about" />} />
                  <Route path="/privacy" element={<CompanyInfoPage section="privacy" />} />
                  <Route path="/terms" element={<CompanyInfoPage section="terms" />} />
                  <Route path="/security" element={<CompanyInfoPage section="security" />} />
                  <Route path="/contact" element={<CompanyInfoPage section="contact" />} />
                  <Route path="/auth" element={<AuthPage />} />
                  <Route
                    path="/patient"
                    element={
                      <ProtectedRoute allowedRoles={['patient']}>
                        <PatientPortalPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/doctor"
                    element={
                      <ProtectedRoute allowedRoles={['doctor']}>
                        <DoctorStationPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute allowedRoles={['admin']}>
                        <AdminCenterPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute allowedRoles={['patient', 'doctor', 'admin']}>
                        <ProfilePage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<NotFoundFallback />} />
                </Routes>
              </React.Suspense>
            </main>
            <Footer />
          </div>
          <Toaster position="bottom-right" />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
