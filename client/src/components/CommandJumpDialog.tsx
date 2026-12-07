import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CalendarClock,
  Clock,
  Command,
  FileText,
  Home,
  LayoutDashboard,
  Moon,
  PhoneCall,
  Receipt,
  Search,
  ShieldCheck,
  Stethoscope,
  Sun,
  UserCircle2,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import type { LucideIcon } from 'lucide-react';

interface CommandAction {
  id: string;
  label: string;
  subtitle: string;
  category: string;
  icon: LucideIcon;
  onSelect: () => void;
}

export function CommandJumpDialog() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');

  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const runAndClose = React.useCallback(
    (path: string) => {
      setOpen(false);
      setQuery('');
      navigate(path);
    },
    [navigate]
  );

  const actions = React.useMemo<CommandAction[]>(() => {
    const role = user?.role ?? 'guest';
    const items: CommandAction[] = [
      {
        id: 'home',
        label: 'Home Overview',
        subtitle: 'PulseHealth company showcase & role command',
        category: 'Workspace',
        icon: Home,
        onSelect: () => runAndClose('/'),
      },
    ];

    if (role === 'guest' || role === 'patient') {
      items.push({
        id: 'doctors',
        label: 'Find Verified Doctors',
        subtitle: 'Search board-certified clinicians & INR fees',
        category: 'Workspace',
        icon: Search,
        onSelect: () => runAndClose('/doctors'),
      });
    }

    if (role === 'patient') {
      items.push(
        {
          id: 'patient-visits',
          label: 'Appointments & Video Links',
          subtitle: 'Manage scheduled bookings & live call rooms',
          category: 'Patient Portal',
          icon: CalendarClock,
          onSelect: () => runAndClose('/patient'),
        },
        {
          id: 'patient-ehr',
          label: 'EHR & Signed Prescriptions',
          subtitle: 'View diagnoses, allergies & download Rx PDFs',
          category: 'Patient Portal',
          icon: FileText,
          onSelect: () => runAndClose('/patient?tab=records'),
        },
        {
          id: 'patient-payments',
          label: 'PulsePay Receipts',
          subtitle: 'Inspect INR invoices, UPI/Card transactions & refunds',
          category: 'Patient Portal',
          icon: Receipt,
          onSelect: () => runAndClose('/patient?tab=payments'),
        }
      );
    } else if (role === 'doctor') {
      items.push(
        {
          id: 'doctor-queue',
          label: 'Consultation Queue',
          subtitle: 'Approve visits, launch Meet links & issue digital Rx',
          category: 'Clinician Station',
          icon: Stethoscope,
          onSelect: () => runAndClose('/doctor'),
        },
        {
          id: 'doctor-earnings',
          label: 'Earnings & 12% Platform Ledger',
          subtitle: 'Inspect Today, 7-Day & Monthly 88% net payouts',
          category: 'Clinician Station',
          icon: Wallet,
          onSelect: () => runAndClose('/doctor?tab=earnings'),
        },
        {
          id: 'doctor-schedule',
          label: 'Shift Schedule & Break Windows',
          subtitle: 'Configure weekday availability & blocked leave days',
          category: 'Clinician Station',
          icon: Clock,
          onSelect: () => runAndClose('/doctor?tab=schedule'),
        }
      );
    } else if (role === 'admin') {
      items.push(
        {
          id: 'admin-verify',
          label: 'Clinician Verification',
          subtitle: 'Audit licenses & approve physician accounts',
          category: 'Admin Governance',
          icon: ShieldCheck,
          onSelect: () => runAndClose('/admin'),
        },
        {
          id: 'admin-audit',
          label: 'HIPAA Audit Trail',
          subtitle: 'Review session, lock, Rx & governance audit events',
          category: 'Admin Governance',
          icon: LayoutDashboard,
          onSelect: () => runAndClose('/admin?tab=audit'),
        },
        {
          id: 'admin-payments',
          label: 'PulsePay Gateway Ledger',
          subtitle: 'Track gross INR volume & 12% platform fee settlements',
          category: 'Admin Governance',
          icon: Receipt,
          onSelect: () => runAndClose('/admin?tab=payments'),
        }
      );
    }

    if (user) {
      items.push({
        id: 'profile',
        label: 'My Profile & Security',
        subtitle: 'Update clinical details, timezone & active sessions',
        category: 'Account',
        icon: UserCircle2,
        onSelect: () => runAndClose('/profile'),
      });
    } else {
      items.push({
        id: 'signin',
        label: 'Sign In / Create Account',
        subtitle: 'Access patient or clinician PulseHealth workspace',
        category: 'Account',
        icon: ShieldCheck,
        onSelect: () => runAndClose('/auth'),
      });
    }

    items.push(
      {
        id: 'about',
        label: 'About PulseHealth',
        subtitle: 'Company story, hubs & clinical engineering principles',
        category: 'Company',
        icon: Building2,
        onSelect: () => runAndClose('/about'),
      },
      {
        id: 'security',
        label: 'Security & Trust Center',
        subtitle: 'Zero-trust architecture, JWT rotation & PHI controls',
        category: 'Company',
        icon: ShieldCheck,
        onSelect: () => runAndClose('/security'),
      },
      {
        id: 'contact',
        label: 'Contact Support',
        subtitle: 'Reach clinical onboarding or billing assistance',
        category: 'Company',
        icon: PhoneCall,
        onSelect: () => runAndClose('/contact'),
      },
      {
        id: 'toggle-theme',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: 'Toggle adaptive clinical color palette',
        category: 'Preferences',
        icon: theme === 'dark' ? Sun : Moon,
        onSelect: () => {
          toggleTheme();
          setOpen(false);
        },
      }
    );

    return items;
  }, [user, theme, toggleTheme, runAndClose]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );
  }, [actions, query]);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label="Quick command palette (Ctrl+K)"
        className="hidden h-8 gap-1.5 px-2.5 text-xs text-muted-foreground lg:inline-flex"
      >
        <Command className="size-3.5" />
        <span>Quick Jump</span>
        <kbd className="bg-muted rounded border px-1 font-mono text-[10px]">Ctrl+K</kbd>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Command className="text-primary size-4" />
              Quick Clinical Command Palette
            </DialogTitle>
            <DialogDescription>
              Jump directly to role-authorized views, company docs, or theme preferences.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3">
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a destination, feature, or policy..."
                className="pl-9"
              />
            </div>

            <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <div className="text-muted-foreground py-6 text-center text-xs">
                  No matching commands for &ldquo;{query}&rdquo;.
                </div>
              ) : (
                filtered.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onSelect}
                      className="hover:bg-accent flex w-full items-center justify-between gap-3 rounded-lg border border-transparent p-2.5 text-left transition-colors hover:border-border"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-md">
                          <Icon className="size-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold">{item.label}</div>
                          <div className="text-muted-foreground truncate text-xs">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {item.category}
                      </Badge>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
