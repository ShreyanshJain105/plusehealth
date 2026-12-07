import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  useForgotPasswordMutation,
  useLoginMutation,
  useResetPasswordMutation,
  useSignupMutation,
} from '@/hooks/usePulseHealthQueries';
import { getApiErrorMessage } from '@/lib/api';
import { COMMON_TIMEZONES, getBrowserTimezone } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import type { UserRole } from '@/types/contracts';

interface DemoCredential {
  role: UserRole;
  title: string;
  subtitle: string;
  email: string;
  password: string;
  badgeVariant: 'info' | 'success' | 'warning';
}

const DEMO_ACCOUNTS: DemoCredential[] = [
  {
    role: 'patient',
    title: 'Patient Account',
    subtitle: 'Book appointments, manage EHR & download signed Rx PDFs',
    email: 'patient1@pulsehealth.io',
    password: 'Patient@1234',
    badgeVariant: 'info',
  },
  {
    role: 'doctor',
    title: 'Attending Physician',
    subtitle: 'Approve queue visits, inspect patient EHR & issue digital Rx',
    email: 'dr.elena@pulsehealth.io',
    password: 'Doctor@1234',
    badgeVariant: 'success',
  },
  {
    role: 'admin',
    title: 'Platform Admin',
    subtitle: 'Verify clinician credentials & review HIPAA audit trail',
    email: 'admin@pulsehealth.io',
    password: 'Admin@1234',
    badgeVariant: 'warning',
  },
];

function getDefaultPortalPath(role: UserRole): string {
  if (role === 'doctor') return '/doctor';
  if (role === 'admin') return '/admin';
  return '/patient';
}

export function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentUser = useAuthStore((s) => s.user);
  const fromPath = (location.state as { from?: string } | null)?.from;

  const loginMutation = useLoginMutation();
  const signupMutation = useSignupMutation();
  const forgotMutation = useForgotPasswordMutation();
  const resetMutation = useResetPasswordMutation();

  const [activeTab, setActiveTab] = React.useState<'signin' | 'signup' | 'reset'>('signin');
  const [demoLoadingRole, setDemoLoadingRole] = React.useState<UserRole | null>(null);

  // Sign In state
  const [loginEmail, setLoginEmail] = React.useState('');
  const [loginPassword, setLoginPassword] = React.useState('');

  // Sign Up state
  const [signupRole, setSignupRole] = React.useState<'patient' | 'doctor'>('patient');
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [signupEmail, setSignupEmail] = React.useState('');
  const [signupPassword, setSignupPassword] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [timezone, setTimezone] = React.useState(() => getBrowserTimezone());

  // Patient signup details
  const [dateOfBirth, setDateOfBirth] = React.useState('1992-05-15');
  const [gender, setGender] = React.useState<
    'male' | 'female' | 'non-binary' | 'prefer-not-to-say'
  >('prefer-not-to-say');
  const [bloodGroup, setBloodGroup] = React.useState<
    'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown'
  >('Unknown');
  const [allergiesRaw, setAllergiesRaw] = React.useState('');

  // Doctor signup details
  const [specialty, setSpecialty] = React.useState('Internal Medicine');
  const [licenseNumber, setLicenseNumber] = React.useState('');
  const [yearsOfExperience, setYearsOfExperience] = React.useState('6');
  const [consultationFee, setConsultationFee] = React.useState('999');
  const [clinicAddress, setClinicAddress] = React.useState('');
  const [qualificationsRaw, setQualificationsRaw] = React.useState('MD, Board Certified');
  const [languagesRaw, setLanguagesRaw] = React.useState('English');
  const [bio, setBio] = React.useState('');

  // Reset Password state
  const [forgotEmail, setForgotEmail] = React.useState('');
  const [resetTokenPreview, setResetTokenPreview] = React.useState<string | null>(null);
  const [resetToken, setResetToken] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');

  const browserTz = getBrowserTimezone();
  const hasBrowserTz = COMMON_TIMEZONES.some((tz) => tz.value === browserTz);

  React.useEffect(() => {
    if (currentUser) {
      navigate(getDefaultPortalPath(currentUser.role), { replace: true });
    }
  }, [currentUser, navigate]);

  async function executeLogin(email: string, password: string, demoRole?: UserRole) {
    if (demoRole) setDemoLoadingRole(demoRole);
    try {
      const session = await loginMutation.mutateAsync({ email, password });
      toast.success(`Welcome back, ${session.user.firstName}`);
      const target =
        fromPath && fromPath !== '/auth'
          ? fromPath
          : getDefaultPortalPath(session.user.role);
      navigate(target, { replace: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Invalid credentials.'));
    } finally {
      setDemoLoadingRole(null);
    }
  }

  async function handleSignInSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await executeLogin(loginEmail.trim(), loginPassword);
  }

  async function handleSignUpSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (signupPassword.length < 8) {
      toast.error('Password must be at least 8 characters long.');
      return;
    }

    if (signupRole === 'doctor') {
      if (!specialty.trim() || !licenseNumber.trim() || !clinicAddress.trim()) {
        toast.error('Specialty, medical license number, and clinic address are required.');
        return;
      }
    }

    try {
      const session = await signupMutation.mutateAsync({
        email: signupEmail.trim(),
        password: signupPassword,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        role: signupRole,
        phone: phone.trim() || undefined,
        timezone,
        ...(signupRole === 'doctor'
          ? {
              doctorDetails: {
                specialty: specialty.trim(),
                licenseNumber: licenseNumber.trim(),
                qualifications: qualificationsRaw
                  .split(',')
                  .map((q) => q.trim())
                  .filter(Boolean),
                yearsOfExperience: Math.max(0, Number(yearsOfExperience) || 0),
                consultationFee: Math.max(0, Number(consultationFee) || 100),
                clinicAddress: clinicAddress.trim(),
                languages: languagesRaw
                  .split(',')
                  .map((l) => l.trim())
                  .filter(Boolean),
                bio: bio.trim() || undefined,
              },
            }
          : {
              patientDetails: {
                dateOfBirth,
                gender,
                bloodGroup,
                allergies: allergiesRaw
                  .split(',')
                  .map((a) => a.trim())
                  .filter(Boolean),
              },
            }),
      });

      toast.success(
        signupRole === 'doctor'
          ? 'Clinician account created — pending admin credential verification.'
          : 'Patient account created successfully'
      );
      navigate(getDefaultPortalPath(session.user.role), { replace: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to create account.'));
    }
  }

  async function handleForgotSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const result = await forgotMutation.mutateAsync({ email: forgotEmail.trim() });
      if (result.resetTokenPreview) {
        setResetTokenPreview(result.resetTokenPreview);
        setResetToken(result.resetTokenPreview);
      }
      toast.success('If an account matches this email, reset instructions have been generated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to process password reset request.'));
    }
  }

  async function handleResetConfirmSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    try {
      await resetMutation.mutateAsync({
        token: resetToken.trim(),
        newPassword,
      });
      toast.success('Password updated. You can now sign in.');
      setResetToken('');
      setNewPassword('');
      setResetTokenPreview(null);
      setActiveTab('signin');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to reset password.'));
    }
  }

  return (
    <div className="clinical-grid-bg mx-auto flex min-h-[calc(100vh-4rem)] max-w-6xl items-center px-4 py-8 sm:px-6">
      <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Clinical Identity & Quick Demo Panel */}
        <div className="flex flex-col justify-between gap-6 lg:col-span-5">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2.5">
              <div className="bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-xl">
                <Activity className="size-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-lg font-bold tracking-tight">PulseHealth Clinical ID</span>
                <span className="text-muted-foreground text-xs">
                  HttpOnly rotating sessions & HIPAA audit logging
                </span>
              </div>
            </div>

            <p className="text-muted-foreground text-sm leading-relaxed">
              Access your dedicated clinical workspace across patient consultations, physician
              encounter queues, digital prescription signing, and credential governance.
            </p>
          </div>

          <Card className="bg-card/95">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="text-primary size-4" />
                Quick Demo Accounts
              </CardTitle>
              <CardDescription>
                One-click sign in across all three seeded clinical roles for instant verification.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5">
              {DEMO_ACCOUNTS.map((demo) => {
                const isPending = demoLoadingRole === demo.role;
                return (
                  <div
                    key={demo.role}
                    className="bg-muted/35 flex flex-col gap-2 rounded-lg border p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold">{demo.title}</span>
                          <Badge variant={demo.badgeVariant} className="capitalize">
                            {demo.role}
                          </Badge>
                        </div>
                        <span className="text-muted-foreground text-xs">{demo.subtitle}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <code className="text-muted-foreground font-mono text-[11px]">
                        {demo.email} / {demo.password}
                      </code>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => {
                            setActiveTab('signin');
                            setLoginEmail(demo.email);
                            setLoginPassword(demo.password);
                          }}
                        >
                          Fill
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          disabled={loginMutation.isPending}
                          onClick={() => executeLogin(demo.email, demo.password, demo.role)}
                        >
                          {isPending ? (
                            <>
                              <Spinner className="size-3.5" />
                              Signing in
                            </>
                          ) : (
                            'One-click login'
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Right Authentication Card */}
        <Card className="shadow-md lg:col-span-7">
          <CardHeader>
            <CardTitle>Portal Authentication</CardTitle>
            <CardDescription>
              Sign in, register a patient or clinician profile, or reset your password.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'signin' | 'signup' | 'reset')}
            >
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="signin">
                  <LogIn className="size-3.5" />
                  Sign In
                </TabsTrigger>
                <TabsTrigger value="signup">
                  <UserPlus className="size-3.5" />
                  Create Account
                </TabsTrigger>
                <TabsTrigger value="reset">
                  <KeyRound className="size-3.5" />
                  Reset Password
                </TabsTrigger>
              </TabsList>

              {/* SIGN IN TAB */}
              <TabsContent value="signin" className="pt-3">
                <form onSubmit={handleSignInSubmit} className="flex flex-col gap-4">
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="signin-email">Email Address</FieldLabel>
                      <div className="relative">
                        <Mail className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                        <Input
                          id="signin-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="you@pulsehealth.io"
                          className="pl-9"
                        />
                      </div>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="signin-password">Password</FieldLabel>
                      <div className="relative">
                        <Lock className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                        <Input
                          id="signin-password"
                          type="password"
                          required
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="pl-9"
                        />
                      </div>
                    </Field>
                  </FieldGroup>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={loginMutation.isPending}
                  >
                    {loginMutation.isPending && !demoLoadingRole ? (
                      <>
                        <Spinner />
                        Authenticating...
                      </>
                    ) : (
                      <>
                        <LogIn className="size-4" />
                        Sign in to PulseHealth
                      </>
                    )}
                  </Button>
                </form>
              </TabsContent>

              {/* SIGN UP TAB */}
              <TabsContent value="signup" className="pt-3">
                <form onSubmit={handleSignUpSubmit} className="flex flex-col gap-4">
                  <FieldGroup>
                    <Field>
                      <FieldLabel>Account Role</FieldLabel>
                      <ToggleGroup
                        type="single"
                        value={signupRole}
                        onValueChange={(v) => {
                          if (v === 'patient' || v === 'doctor') {
                            setSignupRole(v);
                          }
                        }}
                        className="w-full"
                      >
                        <ToggleGroupItem value="patient" className="flex-1">
                          <UserCheck className="size-4" />
                          Patient
                        </ToggleGroupItem>
                        <ToggleGroupItem value="doctor" className="flex-1">
                          <Stethoscope className="size-4" />
                          Clinician / Doctor
                        </ToggleGroupItem>
                      </ToggleGroup>
                    </Field>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="signup-first-name">First Name</FieldLabel>
                        <Input
                          id="signup-first-name"
                          required
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="Maya"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="signup-last-name">Last Name</FieldLabel>
                        <Input
                          id="signup-last-name"
                          required
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="Lin"
                        />
                      </Field>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="signup-email">Email Address</FieldLabel>
                        <Input
                          id="signup-email"
                          type="email"
                          required
                          value={signupEmail}
                          onChange={(e) => setSignupEmail(e.target.value)}
                          placeholder="maya.lin@example.com"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="signup-password">Password</FieldLabel>
                        <Input
                          id="signup-password"
                          type="password"
                          required
                          minLength={8}
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          placeholder="Minimum 8 characters"
                        />
                      </Field>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="signup-phone">Phone (Optional)</FieldLabel>
                        <Input
                          id="signup-phone"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+1-555-0192"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="signup-timezone">Preferred Timezone</FieldLabel>
                        <Select value={timezone} onValueChange={setTimezone}>
                          <SelectTrigger id="signup-timezone">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {!hasBrowserTz && (
                                <SelectItem value={browserTz}>{browserTz} (Local)</SelectItem>
                              )}
                              {COMMON_TIMEZONES.map((tz) => (
                                <SelectItem key={tz.value} value={tz.value}>
                                  {tz.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>

                    <Separator />

                    {signupRole === 'patient' ? (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field>
                          <FieldLabel htmlFor="signup-dob">Date of Birth</FieldLabel>
                          <Input
                            id="signup-dob"
                            type="date"
                            value={dateOfBirth}
                            onChange={(e) => setDateOfBirth(e.target.value)}
                          />
                        </Field>
                        <Field>
                          <FieldLabel htmlFor="signup-gender">Gender</FieldLabel>
                          <Select
                            value={gender}
                            onValueChange={(v) => setGender(v as typeof gender)}
                          >
                            <SelectTrigger id="signup-gender">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="female">Female</SelectItem>
                                <SelectItem value="male">Male</SelectItem>
                                <SelectItem value="non-binary">Non-binary</SelectItem>
                                <SelectItem value="prefer-not-to-say">Prefer not to say</SelectItem>
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </Field>
                        <Field>
                          <FieldLabel htmlFor="signup-blood">Blood Group</FieldLabel>
                          <Select
                            value={bloodGroup}
                            onValueChange={(v) => setBloodGroup(v as typeof bloodGroup)}
                          >
                            <SelectTrigger id="signup-blood">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                {(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'] as const).map(
                                  (bg) => (
                                    <SelectItem key={bg} value={bg}>
                                      {bg}
                                    </SelectItem>
                                  )
                                )}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </Field>
                        <Field>
                          <FieldLabel htmlFor="signup-allergies">Known Allergies</FieldLabel>
                          <Input
                            id="signup-allergies"
                            value={allergiesRaw}
                            onChange={(e) => setAllergiesRaw(e.target.value)}
                            placeholder="e.g., Penicillin, Sulfa"
                          />
                        </Field>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor="doc-specialty">Medical Specialty</FieldLabel>
                            <Input
                              id="doc-specialty"
                              required
                              value={specialty}
                              onChange={(e) => setSpecialty(e.target.value)}
                              placeholder="Cardiology, Neurology..."
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="doc-license">License Number</FieldLabel>
                            <Input
                              id="doc-license"
                              required
                              value={licenseNumber}
                              onChange={(e) => setLicenseNumber(e.target.value)}
                              placeholder="MD-NY-88412"
                              className="font-mono"
                            />
                          </Field>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor="doc-exp">Years of Experience</FieldLabel>
                            <Input
                              id="doc-exp"
                              type="number"
                              min={0}
                              max={75}
                              required
                              value={yearsOfExperience}
                              onChange={(e) => setYearsOfExperience(e.target.value)}
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="doc-fee">Consultation Fee (INR ₹)</FieldLabel>
                            <Input
                              id="doc-fee"
                              type="number"
                              min={100}
                              required
                              value={consultationFee}
                              onChange={(e) => setConsultationFee(e.target.value)}
                            />
                          </Field>
                        </div>

                        <Field>
                          <FieldLabel htmlFor="doc-address">Clinic Address</FieldLabel>
                          <Input
                            id="doc-address"
                            required
                            value={clinicAddress}
                            onChange={(e) => setClinicAddress(e.target.value)}
                            placeholder="Suite 400, 120 Medical Plaza, New York, NY"
                          />
                        </Field>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor="doc-quals">Qualifications</FieldLabel>
                            <Input
                              id="doc-quals"
                              value={qualificationsRaw}
                              onChange={(e) => setQualificationsRaw(e.target.value)}
                              placeholder="MD, FACC"
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="doc-langs">Languages</FieldLabel>
                            <Input
                              id="doc-langs"
                              value={languagesRaw}
                              onChange={(e) => setLanguagesRaw(e.target.value)}
                              placeholder="English, Spanish"
                            />
                          </Field>
                        </div>

                        <Field>
                          <FieldLabel htmlFor="doc-bio">Clinical Biography</FieldLabel>
                          <Textarea
                            id="doc-bio"
                            value={bio}
                            onChange={(e) => setBio(e.target.value)}
                            placeholder="Brief background on clinical focus and board certifications..."
                          />
                        </Field>
                      </div>
                    )}
                  </FieldGroup>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={signupMutation.isPending}
                  >
                    {signupMutation.isPending ? (
                      <>
                        <Spinner />
                        Creating account...
                      </>
                    ) : (
                      <>
                        <UserPlus className="size-4" />
                        Create {signupRole === 'doctor' ? 'Clinician' : 'Patient'} Account
                      </>
                    )}
                  </Button>
                </form>
              </TabsContent>

              {/* RESET PASSWORD TAB */}
              <TabsContent value="reset" className="pt-3">
                <div className="flex flex-col gap-5">
                  <form onSubmit={handleForgotSubmit} className="flex flex-col gap-3">
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="forgot-email">Account Email</FieldLabel>
                        <Input
                          id="forgot-email"
                          type="email"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="Enter your registered email"
                        />
                        <FieldDescription>
                          Generates a single-use SHA-256 hashed recovery token (15 minute expiry).
                        </FieldDescription>
                      </Field>
                    </FieldGroup>
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={forgotMutation.isPending}
                      className="w-fit"
                    >
                      {forgotMutation.isPending ? (
                        <>
                          <Spinner />
                          Requesting token...
                        </>
                      ) : (
                        'Request reset token'
                      )}
                    </Button>
                  </form>

                  {resetTokenPreview && (
                    <Alert className="border-cyan-500/30 bg-cyan-500/10 text-cyan-800 dark:text-cyan-300 [&>svg]:text-current">
                      <KeyRound className="size-4" />
                      <AlertTitle>Development Reset Token Preview</AlertTitle>
                      <AlertDescription className="flex flex-col gap-2">
                        <code className="font-mono text-xs break-all">{resetTokenPreview}</code>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="w-fit"
                          onClick={() => setResetToken(resetTokenPreview)}
                        >
                          Use token below
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}

                  <Separator />

                  <form onSubmit={handleResetConfirmSubmit} className="flex flex-col gap-4">
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="reset-token">Reset Token</FieldLabel>
                        <Input
                          id="reset-token"
                          required
                          value={resetToken}
                          onChange={(e) => setResetToken(e.target.value)}
                          placeholder="Paste recovery token"
                          className="font-mono"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="reset-new-pw">New Password</FieldLabel>
                        <Input
                          id="reset-new-pw"
                          type="password"
                          required
                          minLength={8}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Minimum 8 characters"
                        />
                      </Field>
                    </FieldGroup>

                    <Button
                      type="submit"
                      disabled={resetMutation.isPending}
                      className="w-full"
                    >
                      {resetMutation.isPending ? (
                        <>
                          <Spinner />
                          Updating password...
                        </>
                      ) : (
                        'Confirm password reset'
                      )}
                    </Button>
                  </form>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
