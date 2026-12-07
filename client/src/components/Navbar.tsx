import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  Clock,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Moon,
  Search,
  ShieldCheck,
  Stethoscope,
  Sun,
  UserCheck,
  UserCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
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
import { COMMON_TIMEZONES, cn, getBrowserTimezone } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import type { UserRole } from '@/types/contracts';

const ROLE_PORTAL_META: Record<UserRole, { label: string; path: string; badgeLabel: string }> = {
  patient: { label: 'Patient Portal', path: '/patient', badgeLabel: 'Patient' },
  doctor: { label: 'Doctor Station', path: '/doctor', badgeLabel: 'Clinician' },
  admin: { label: 'Admin Center', path: '/admin', badgeLabel: 'Admin' },
};

export function Navbar() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const displayTimezone = useUiStore((s) => s.displayTimezone);
  const setDisplayTimezone = useUiStore((s) => s.setDisplayTimezone);
  const logoutMutation = useLogoutMutation();

  const browserTz = getBrowserTimezone();
  const hasBrowserTz = COMMON_TIMEZONES.some((tz) => tz.value === browserTz);
  const hasSelectedTz =
    hasBrowserTz || COMMON_TIMEZONES.some((tz) => tz.value === displayTimezone);

  const portalInfo = user ? ROLE_PORTAL_META[user.role] : null;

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
        <div className="flex min-w-0 items-center gap-4 lg:gap-6">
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

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )
              }
            >
              <Search className="size-4" />
              Find Doctors
            </NavLink>

            {portalInfo && (
              <NavLink
                to={portalInfo.path}
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )
                }
              >
                {user?.role === 'doctor' ? (
                  <Stethoscope className="size-4" />
                ) : user?.role === 'admin' ? (
                  <ShieldCheck className="size-4" />
                ) : (
                  <LayoutDashboard className="size-4" />
                )}
                {portalInfo.label}
              </NavLink>
            )}

            {user && (
              <NavLink
                to="/profile"
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )
                }
              >
                <UserCircle2 className="size-4" />
                Profile
              </NavLink>
            )}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="hidden items-center sm:flex">
            <Select value={displayTimezone} onValueChange={setDisplayTimezone}>
              <SelectTrigger
                aria-label="Display timezone"
                className="h-8 w-[168px] bg-background/80 text-xs lg:w-[190px]"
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
                  <DropdownMenuItem onSelect={() => navigate('/')}>
                    <Search className="size-4" />
                    Find Doctors
                  </DropdownMenuItem>
                  {portalInfo && (
                    <DropdownMenuItem onSelect={() => navigate(portalInfo.path)}>
                      <UserCheck className="size-4" />
                      {portalInfo.label}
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

      {/* Responsive mobile navigation bar */}
      <div className="flex items-center justify-between gap-2 border-t px-3 py-1.5 md:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                'shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap',
                isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
              )
            }
          >
            Doctors
          </NavLink>
          {portalInfo && (
            <NavLink
              to={portalInfo.path}
              className={({ isActive }) =>
                cn(
                  'shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap',
                  isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
                )
              }
            >
              {portalInfo.label}
            </NavLink>
          )}
          {user && (
            <NavLink
              to="/profile"
              className={({ isActive }) =>
                cn(
                  'shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap',
                  isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
                )
              }
            >
              Profile
            </NavLink>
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
