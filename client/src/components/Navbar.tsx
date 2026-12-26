import type { ComponentType } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Building2,
  CalendarClock,
  ChevronDown,
  Clock,
  FileText,
  Home,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Moon,
  PhoneCall,
  Receipt,
  Search,
  ShieldCheck,
  Stethoscope,
  Sun,
  UserCheck,
  UserCircle2,
  Wallet,
} from 'lucide-react';
import { motion, useScroll, useSpring } from 'framer-motion';
import { toast } from 'sonner';
import { CommandJumpDialog } from '@/components/CommandJumpDialog';
import { NotificationsCenterMenu } from '@/components/NotificationsCenterMenu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { UserAvatar } from '@/components/UserAvatar';
import { useLogoutMutation } from '@/hooks/usePulseHealthQueries';
import { prefetchDestination } from '@/lib/prefetch';
import { COMMON_TIMEZONES, cn, getBrowserTimezone } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import type { UserRole } from '@/types/contracts';

interface NavItemConfig {
  label: string;
  mobileLabel?: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
}

const ROLE_PORTAL_META: Record<UserRole, { label: string; path: string; badgeLabel: string }> = {
  patient: { label: 'Patient Portal', path: '/patient', badgeLabel: 'Patient' },
  doctor: { label: 'Doctor Station', path: '/doctor', badgeLabel: 'Clinician' },
  admin: { label: 'Admin Center', path: '/admin', badgeLabel: 'Admin' },
};

const ROLE_NAV_ITEMS: Record<'guest' | UserRole, NavItemConfig[]> = {
  guest: [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Find Doctors', mobileLabel: 'Doctors', to: '/doctors', icon: Search },
    { label: 'About', to: '/about', icon: Building2 },
    { label: 'Contact', to: '/contact', icon: PhoneCall },
  ],
  patient: [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Find Doctors', mobileLabel: 'Doctors', to: '/doctors', icon: Search },
    { label: 'Appointments', to: '/patient', icon: CalendarClock },
    { label: 'EHR & Rx', to: '/patient?tab=records', icon: FileText },
    { label: 'Payments', to: '/patient?tab=payments', icon: Receipt },
  ],
  doctor: [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Consultation Queue', mobileLabel: 'Queue', to: '/doctor', icon: Stethoscope },
    { label: 'Earnings', to: '/doctor?tab=earnings', icon: Wallet },
    { label: 'Shift Schedule', mobileLabel: 'Schedule', to: '/doctor?tab=schedule', icon: Clock },
    { label: 'Profile', to: '/profile', icon: UserCircle2 },
  ],
  admin: [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Verification', to: '/admin', icon: ShieldCheck },
    { label: 'Audit Logs', to: '/admin?tab=audit', icon: LayoutDashboard },
    { label: 'PulsePay Ledger', mobileLabel: 'Ledger', to: '/admin?tab=payments', icon: Receipt },
    { label: 'Profile', to: '/profile', icon: UserCircle2 },
  ],
};

function isNavItemActive(pathname: string, search: string, to: string): boolean {
  if (to === '/') {
    return pathname === '/';
  }
  const [targetPath, targetQuery] = to.split('?');
  if (pathname !== targetPath) return false;
  const currentTab = new URLSearchParams(search).get('tab');
  if (targetQuery) {
    const targetTab = new URLSearchParams(targetQuery).get('tab');
    return currentTab === targetTab;
  }
  return !currentTab;
}

export function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const displayTimezone = useUiStore((s) => s.displayTimezone);
  const setDisplayTimezone = useUiStore((s) => s.setDisplayTimezone);
  const logoutMutation = useLogoutMutation();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  const browserTz = getBrowserTimezone();
  const hasBrowserTz = COMMON_TIMEZONES.some((tz) => tz.value === browserTz);
  const hasSelectedTz =
    hasBrowserTz || COMMON_TIMEZONES.some((tz) => tz.value === displayTimezone);

  const portalInfo = user ? ROLE_PORTAL_META[user.role] : null;
  const navItems = ROLE_NAV_ITEMS[user?.role ?? 'guest'];

  async function handleLogout() {
    try {
      await logoutMutation.mutateAsync();
      toast.success('Signed out securely');
      navigate('/');
    } catch {
      toast.success('Session closed');
      navigate('/');
    }
  }

  return (
    <header className="glass-header sticky top-0 z-40 border-b">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 lg:gap-5">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-lg shadow-xs">
              <Activity className="size-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="text-base leading-none font-bold tracking-tight">PulseHealth</span>
              <span className="text-muted-foreground hidden text-[11px] font-medium xs:block sm:block">
                Clinical Network
              </span>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 md:flex lg:gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isNavItemActive(location.pathname, location.search, item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onMouseEnter={() => prefetchDestination(item.to, queryClient)}
                  onFocus={() => prefetchDestination(item.to, queryClient)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors xl:px-2.5 xl:text-sm',
                    active
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <Icon className="size-3.5 shrink-0 xl:size-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <CommandJumpDialog />
          <div className="hidden items-center sm:flex">
            <Select value={displayTimezone} onValueChange={setDisplayTimezone}>
              <SelectTrigger
                aria-label="Display timezone"
                className="h-8 w-[142px] bg-background/80 text-xs xl:w-[172px]"
              >
                <div className="flex items-center gap-1.5 truncate">
                  <Clock className="text-primary size-3.5 shrink-0" />
                  <SelectValue placeholder="Timezone" />
                </div>
              </SelectTrigger>
              <SelectContent align="end">
                <SelectGroup>
                  <SelectLabel>Display Timezone</SelectLabel>
                  {!hasBrowserTz && (
                    <SelectItem value={browserTz}>{browserTz} (Local)</SelectItem>
                  )}
                  {!hasSelectedTz && displayTimezone !== browserTz && (
                    <SelectItem value={displayTimezone}>{displayTimezone}</SelectItem>
                  )}
                  {COMMON_TIMEZONES.map((tz) => (
                    <SelectItem key={tz.value} value={tz.value}>
                      {tz.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="size-8 bg-background/80"
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>

          {user && <NotificationsCenterMenu />}

          {user && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => navigate('/profile')}
                  aria-label="Open profile and password settings"
                  className="size-8 bg-background/80"
                >
                  <UserCircle2 className="text-primary size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Profile &amp; Password Settings</TooltipContent>
            </Tooltip>
          )}

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 gap-2 bg-background/80 px-2 pr-2 sm:pr-2.5"
                >
                  <UserAvatar
                    name={user.fullName}
                    avatarUrl={user.avatarUrl}
                    className="size-6"
                    fallbackClassName="text-[10px]"
                  />
                  <span className="hidden max-w-[110px] truncate text-xs font-semibold sm:inline">
                    {user.firstName}
                  </span>
                  <Badge variant="secondary" className="hidden px-1.5 py-0 text-[10px] lg:inline-flex">
                    {portalInfo?.badgeLabel}
                  </Badge>
                  <ChevronDown className="text-muted-foreground size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="flex flex-col gap-1">
                  <span className="text-foreground truncate text-sm font-semibold">
                    {user.fullName}
                  </span>
                  <span className="text-muted-foreground truncate text-xs font-normal">
                    {user.email}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  {navItems
                    .filter((item) => item.to !== '/profile')
                    .map((item) => {
                      const Icon = item.icon;
                      return (
                        <DropdownMenuItem
                          key={item.to}
                          onSelect={() => navigate(item.to)}
                        >
                          <Icon className="size-4" />
                          {item.label}
                        </DropdownMenuItem>
                      );
                    })}
                  {portalInfo && !navItems.some((item) => item.to === portalInfo.path) && (
                    <DropdownMenuItem onSelect={() => navigate(portalInfo.path)}>
                      <UserCheck className="size-4" />
                      Open {portalInfo.label}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onSelect={() => navigate('/profile')}>
                    <UserCircle2 className="size-4" />
                    My Profile &amp; Details
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => navigate('/profile?tab=security')}>
                    <KeyRound className="size-4" />
                    Password &amp; Security
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={handleLogout}
                    disabled={logoutMutation.isPending}
                  >
                    <LogOut className="size-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button asChild size="sm">
              <Link to="/auth">Sign in</Link>
            </Button>
          )}
        </div>
      </div>

      {/* Scroll-linked reading depth indicator */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress, transformOrigin: 'left' }}
        className="from-primary via-cyan-500 to-emerald-500 h-[2px] w-full bg-gradient-to-r opacity-75"
      />

      {/* Responsive mobile navigation bar */}
      <div className="flex items-center justify-between gap-2 border-t px-3 py-1.5 md:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const active = isNavItemActive(location.pathname, location.search, item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap',
                  active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
                )}
              >
                {item.mobileLabel ?? item.label}
              </Link>
            );
          })}
          {user && !navItems.some((item) => item.to === '/profile') && (
            <Link
              to="/profile"
              className={cn(
                'shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap',
                location.pathname === '/profile'
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground'
              )}
            >
              Profile
            </Link>
          )}
        </div>

        <Select value={displayTimezone} onValueChange={setDisplayTimezone}>
          <SelectTrigger aria-label="Mobile display timezone" className="h-7 w-[124px] shrink-0 text-[11px]">
            <SelectValue placeholder="Timezone" />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectGroup>
              <SelectLabel>Timezone</SelectLabel>
              {!hasBrowserTz && <SelectItem value={browserTz}>{browserTz}</SelectItem>}
              {COMMON_TIMEZONES.map((tz) => (
                <SelectItem key={tz.value} value={tz.value}>
                  {tz.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
    </header>
  );
}
